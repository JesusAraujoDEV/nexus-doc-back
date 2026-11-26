/**
 * Configuración inicial (una sola vez) para guardar adjuntos en Google Drive.
 * Corre en la PC del administrador, obtiene el refresh token con scope drive.file,
 * crea la carpeta "NexusDoc - Adjuntos" e imprime las 4 variables para Dokploy.
 *
 * Uso:
 *   node scripts/google-drive-setup.js <CLIENT_ID> <CLIENT_SECRET>
 *   GOOGLE_DRIVE_CLIENT_ID=... GOOGLE_DRIVE_CLIENT_SECRET=... node scripts/google-drive-setup.js
 */
const crypto = require('crypto');
const http = require('http');

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const FILES_URL = 'https://www.googleapis.com/drive/v3/files?fields=id,name';
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const FOLDER_MIME = 'application/vnd.google-apps.folder';
const FOLDER_NAME = 'NexusDoc - Adjuntos';

function readCredentials(argv) {
  const args = argv.slice(2).filter((arg) => !arg.startsWith('--'));
  const clientId = args[0] || process.env.GOOGLE_DRIVE_CLIENT_ID || '';
  const clientSecret = args[1] || process.env.GOOGLE_DRIVE_CLIENT_SECRET || '';
  if (!clientId || !clientSecret) {
    console.error('Faltan CLIENT_ID y CLIENT_SECRET.');
    console.error('Uso: node scripts/google-drive-setup.js <CLIENT_ID> <CLIENT_SECRET>');
    console.error('O definí GOOGLE_DRIVE_CLIENT_ID y GOOGLE_DRIVE_CLIENT_SECRET en el entorno.');
    process.exit(1);
  }
  return { clientId: clientId.trim(), clientSecret: clientSecret.trim() };
}

function buildConsentUrl(clientId, redirectUri, state) {
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: DRIVE_SCOPE,
    access_type: 'offline',
    prompt: 'consent',
    state,
  });
  return `${AUTH_URL}?${params.toString()}`;
}

function htmlPage(title, message) {
  return '<!doctype html><html lang="es"><meta charset="utf-8">'
    + `<title>${title}</title>`
    + '<body style="font-family:system-ui,sans-serif;max-width:520px;margin:48px auto;padding:0 16px;">'
    + `<h2>${title}</h2><p>${message}</p></body></html>`;
}

function handleCallback(req, res, expectedState, finish) {
  const parsed = new URL(req.url, 'http://localhost');
  if (parsed.pathname !== '/') {
    res.writeHead(404).end();
    return;
  }
  const error = parsed.searchParams.get('error');
  const state = parsed.searchParams.get('state');
  const code = parsed.searchParams.get('code');

  if (error || !code || state !== expectedState) {
    res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(htmlPage('Autorización cancelada', 'No se pudo completar el permiso. Revisá la terminal.'));
    finish(new Error(error ? `Google devolvió error: ${error}` : 'Callback inválido o estado no coincide'));
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(htmlPage('Listo', 'Permiso concedido. Ya podés cerrar esta pestaña y volver a la terminal.'));
  finish(null, code);
}

function waitForAuthCode(port, expectedState) {
  let server;
  const codePromise = new Promise((resolve, reject) => {
    const finish = (err, code) => {
      server.close();
      if (err) return reject(err);
      return resolve(code);
    };
    server = http.createServer((req, res) => handleCallback(req, res, expectedState, finish));
    server.on('error', reject);
  });
  const readyPromise = new Promise((resolve) => {
    server.listen(port, () => resolve(`http://localhost:${server.address().port}`));
  });
  return { codePromise, readyPromise };
}

async function exchangeCode(creds, code, redirectUri) {
  const body = new URLSearchParams({
    code,
    client_id: creds.clientId,
    client_secret: creds.clientSecret,
    redirect_uri: redirectUri,
    grant_type: 'authorization_code',
  });
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(`Error al intercambiar código (${res.status}): ${data.error_description || data.error || 'desconocido'}`);
  }
  if (!data.refresh_token) {
    throw new Error(
      'Google no devolvió refresh_token. Revocá el acceso previo de la app en '
      + 'https://myaccount.google.com/permissions y volvé a ejecutar este script.'
    );
  }
  return data;
}

async function createAttachmentsFolder(accessToken) {
  const res = await fetch(FILES_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json; charset=UTF-8',
    },
    body: JSON.stringify({ name: FOLDER_NAME, mimeType: FOLDER_MIME }),
  });
  const data = await res.json();
  if (!res.ok || !data.id) {
    throw new Error(`No se pudo crear la carpeta "${FOLDER_NAME}" (${res.status})`);
  }
  return data;
}

function printResult(creds, refreshToken, folder) {
  console.log(`\nCarpeta creada en Drive: "${folder.name}"`);
  console.log(`Enlace para compartirla como lectora: https://drive.google.com/drive/folders/${folder.id}`);
  console.log('\nCopiá estas 4 variables en Dokploy (o en tu .env local):\n');
  console.log(`GOOGLE_DRIVE_CLIENT_ID=${creds.clientId}`);
  console.log(`GOOGLE_DRIVE_CLIENT_SECRET=${creds.clientSecret}`);
  console.log(`GOOGLE_DRIVE_REFRESH_TOKEN=${refreshToken}`);
  console.log(`GOOGLE_DRIVE_FOLDER_ID=${folder.id}\n`);
}

async function main() {
  const creds = readCredentials(process.argv);
  const port = Number(process.env.GOOGLE_DRIVE_SETUP_PORT) || 0;
  const state = crypto.randomBytes(16).toString('hex');

  const { codePromise, readyPromise } = waitForAuthCode(port, state);
  const redirectUri = await readyPromise;

  const consentUrl = buildConsentUrl(creds.clientId, redirectUri, state);
  console.log('\n1. Abrí esta URL en tu navegador e iniciá sesión con la cuenta de Google que guardará los adjuntos:\n');
  console.log(consentUrl);
  console.log(`\n2. Esperando respuesta en ${redirectUri} ...\n`);

  const code = await codePromise;
  console.log('Código recibido. Obteniendo tokens...');
  const tokens = await exchangeCode(creds, code, redirectUri);

  console.log(`Creando carpeta "${FOLDER_NAME}" en Google Drive...`);
  const folder = await createAttachmentsFolder(tokens.access_token);
  printResult(creds, tokens.refresh_token, folder);
}

main().catch((err) => {
  console.error(`\nError: ${err.message}`);
  process.exit(1);
});
