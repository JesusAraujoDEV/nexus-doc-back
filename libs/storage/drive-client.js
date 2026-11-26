const crypto = require('crypto');
const { Readable } = require('stream');
const boom = require('@hapi/boom');
const { config } = require('../../config/config');

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const UPLOAD_URL = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id';
const FILES_URL = 'https://www.googleapis.com/drive/v3/files';
const TOKEN_MARGIN_MS = 60 * 1000;
const DEFAULT_EXPIRES_IN_SEC = 3600;
const NOT_CONFIGURED_MSG = 'El almacenamiento de adjuntos no está configurado';

let tokenCache = null;

function clearTokenCache() {
  tokenCache = null;
}

function getDriveConfig() {
  const drive = config.googleDrive || {};
  const { clientId, clientSecret, refreshToken, folderId } = drive;
  if (!clientId || !clientSecret || !refreshToken || !folderId) {
    throw boom.serverUnavailable(NOT_CONFIGURED_MSG);
  }
  return { clientId, clientSecret, refreshToken, folderId };
}

async function safeFetch(url, options, networkMessage) {
  try {
    return await fetch(url, options);
  } catch {
    throw boom.badGateway(networkMessage);
  }
}

async function parseJsonSafe(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

async function drainBody(response) {
  if (typeof response.text === 'function') {
    await response.text().catch(() => {});
  }
}

function mapTokenError(status, payload) {
  const code = payload && payload.error;
  if (code === 'invalid_grant' || code === 'invalid_client' || status === 400 || status === 401) {
    return boom.serverUnavailable('Las credenciales de Google Drive son inválidas o expiraron');
  }
  if (status === 429 || status >= 500) {
    return boom.serverUnavailable('Google no está disponible temporalmente para autenticar el almacenamiento');
  }
  return boom.badGateway('No se pudo obtener autorización de Google Drive');
}

function mapDriveError(status) {
  if (status === 404) return boom.notFound('Archivo no encontrado en el almacenamiento');
  if (status === 401 || status === 403) {
    return boom.badGateway('Sin permisos en Google Drive para acceder a los adjuntos');
  }
  if (status === 429 || status >= 500) {
    return boom.serverUnavailable('Google Drive no está disponible temporalmente');
  }
  return boom.badGateway('Error al comunicarse con Google Drive');
}

async function requestAccessToken(creds) {
  const body = new URLSearchParams({
    client_id: creds.clientId,
    client_secret: creds.clientSecret,
    refresh_token: creds.refreshToken,
    grant_type: 'refresh_token',
  });
  const res = await safeFetch(
    TOKEN_URL,
    { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body },
    'No se pudo conectar con Google para autenticar el almacenamiento'
  );
  const data = await parseJsonSafe(res);
  if (!res.ok) throw mapTokenError(res.status, data);
  if (!data || !data.access_token) {
    throw boom.badGateway('Google no devolvió un token de acceso válido');
  }
  const rawExpires = Number(data.expires_in);
  const expiresIn = Number.isFinite(rawExpires) && rawExpires > 0 ? rawExpires : DEFAULT_EXPIRES_IN_SEC;
  const ttlMs = Math.max(0, expiresIn * 1000 - TOKEN_MARGIN_MS);
  tokenCache = {
    accessToken: data.access_token,
    expiresAt: Date.now() + ttlMs,
    fingerprint: `${creds.clientId}:${creds.refreshToken}`,
  };
  return tokenCache.accessToken;
}

async function getAccessToken(creds) {
  const fingerprint = `${creds.clientId}:${creds.refreshToken}`;
  if (tokenCache && tokenCache.fingerprint === fingerprint && Date.now() < tokenCache.expiresAt) {
    return tokenCache.accessToken;
  }
  return requestAccessToken(creds);
}

async function fetchWithAuth(creds, url, options) {
  const token = await getAccessToken(creds);
  const headers = { ...options.headers, Authorization: `Bearer ${token}` };
  const first = await safeFetch(url, { ...options, headers }, 'No se pudo conectar con Google Drive');
  if (first.status !== 401) return first;

  await drainBody(first);
  clearTokenCache();
  const freshToken = await getAccessToken(creds);
  const retryHeaders = { ...options.headers, Authorization: `Bearer ${freshToken}` };
  return safeFetch(url, { ...options, headers: retryHeaders }, 'No se pudo conectar con Google Drive');
}

function buildMultipartBody(name, folderId, body, contentType) {
  const boundary = `nexusdoc_${crypto.randomUUID()}`;
  const metadata = JSON.stringify({ name, parents: [folderId] });
  const head = Buffer.from(
    `--${boundary}\r\n`
    + 'Content-Type: application/json; charset=UTF-8\r\n\r\n'
    + `${metadata}\r\n`
    + `--${boundary}\r\n`
    + `Content-Type: ${contentType}\r\n\r\n`,
    'utf8'
  );
  const payload = Buffer.isBuffer(body) ? body : Buffer.from(body);
  const tail = Buffer.from(`\r\n--${boundary}--\r\n`, 'utf8');
  return {
    boundary,
    body: Buffer.concat([head, payload, tail]),
  };
}

function toNodeStream(body) {
  if (!body) throw boom.badGateway('Google Drive devolvió una respuesta vacía');
  if (typeof body.getReader === 'function') return Readable.fromWeb(body);
  if (typeof body.pipe === 'function') return body;
  throw boom.badGateway('Google Drive devolvió un formato de descarga no soportado');
}

/** Sube un archivo a la carpeta configurada en Drive y devuelve su id. */
async function putObject(name, body, contentType) {
  const creds = getDriveConfig();
  const multipart = buildMultipartBody(name, creds.folderId, body, contentType);
  const res = await fetchWithAuth(creds, UPLOAD_URL, {
    method: 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${multipart.boundary}` },
    body: multipart.body,
  });
  const data = await parseJsonSafe(res);
  if (!res.ok) throw mapDriveError(res.status);
  if (!data || !data.id) {
    throw boom.badGateway('Google Drive no devolvió el identificador del archivo');
  }
  return data.id;
}

/** Descarga un archivo de Drive como stream de Node para reenviarlo al cliente. */
async function getObjectStream(fileId) {
  const creds = getDriveConfig();
  if (!fileId) throw boom.badRequest('Identificador de archivo inválido');
  const url = `${FILES_URL}/${encodeURIComponent(fileId)}?alt=media`;
  const res = await fetchWithAuth(creds, url, { method: 'GET', headers: {} });
  if (!res.ok) {
    await drainBody(res);
    throw mapDriveError(res.status);
  }
  return toNodeStream(res.body);
}

module.exports = { putObject, getObjectStream, clearTokenCache };
