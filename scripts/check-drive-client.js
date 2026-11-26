/**
 * Verifica libs/storage/drive-client.js sin red ni base de datos, simulando fetch:
 * - Error 503 cuando falta configuración
 * - Refresco y reutilización del access token (y re-refresco al vencer / ante 401)
 * - Armado del cuerpo multipart/related (metadatos + bytes binarios intactos)
 * - Retorno del fileId en putObject y descarga como stream de Node en getObjectStream
 * - Traducción de errores de Google sin filtrar secretos ni tokens
 *
 * Uso: node scripts/check-drive-client.js
 */
const assert = require('assert/strict');
const { Readable } = require('stream');
const { config } = require('../config/config');
const { putObject, getObjectStream, clearTokenCache } = require('../libs/storage/drive-client');

const TEST_CREDS = {
  clientId: 'client-id-prueba',
  clientSecret: 'super-secret-no-filtrar',
  refreshToken: 'refresh-token-no-filtrar',
  folderId: 'folder-id-nexusdoc',
};

function setDriveConfig(values) {
  config.googleDrive = { ...values };
  clearTokenCache();
}

function jsonResponse(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  };
}

function streamResponse(status, buffer) {
  const webStream = Readable.toWeb(Readable.from([buffer]));
  return {
    ok: status >= 200 && status < 300,
    status,
    body: webStream,
    text: async () => buffer.toString('utf8'),
  };
}

function parseMultipart(contentType, bodyBuffer) {
  const match = /^multipart\/related;\s*boundary=(.+)$/.exec(contentType || '');
  assert.ok(match, `Content-Type inválido: ${contentType}`);
  const boundary = match[1];
  const delim = Buffer.from(`--${boundary}\r\n`, 'utf8');
  const endDelim = Buffer.from(`\r\n--${boundary}--\r\n`, 'utf8');

  assert.ok(bodyBuffer.subarray(0, delim.length).equals(delim), 'Falta boundary inicial');
  assert.ok(bodyBuffer.subarray(bodyBuffer.length - endDelim.length).equals(endDelim), 'Falta boundary final');

  const inner = bodyBuffer.subarray(delim.length, bodyBuffer.length - endDelim.length);
  const sep = Buffer.from(`\r\n--${boundary}\r\n`, 'utf8');
  const splitIdx = inner.indexOf(sep);
  assert.ok(splitIdx > 0, 'Falta separador entre parte de metadatos y parte binaria');

  const part1 = inner.subarray(0, splitIdx);
  const part2 = inner.subarray(splitIdx + sep.length);
  const headerBreak = Buffer.from('\r\n\r\n', 'utf8');

  const p1Break = part1.indexOf(headerBreak);
  const p2Break = part2.indexOf(headerBreak);
  assert.ok(p1Break > 0 && p2Break > 0, 'Falta separación de cabeceras en multipart');

  return {
    metaHeaders: part1.subarray(0, p1Break).toString('utf8'),
    metadata: JSON.parse(part1.subarray(p1Break + 4).toString('utf8')),
    fileHeaders: part2.subarray(0, p2Break).toString('utf8'),
    fileBytes: part2.subarray(p2Break + 4),
  };
}

async function readStream(stream) {
  const chunks = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

async function testMissingConfig() {
  const fields = ['clientId', 'clientSecret', 'refreshToken', 'folderId'];
  for (const missing of fields) {
    const partial = { ...TEST_CREDS, [missing]: '' };
    setDriveConfig(partial);
    await assert.rejects(
      () => putObject('test.jpg', Buffer.from('abc'), 'image/jpeg'),
      (err) => err.isBoom && err.output.statusCode === 503
        && err.message === 'El almacenamiento de adjuntos no está configurado'
    );
  }
  setDriveConfig({});
  await assert.rejects(
    () => getObjectStream('file-1'),
    (err) => err.isBoom && err.output.statusCode === 503
  );
  console.log('✓ Error 503 cuando falta cualquiera de las 4 variables de configuración');
}

function buildUploadMock(state, binaryPayload) {
  return async (url, options) => {
    if (url === 'https://oauth2.googleapis.com/token') {
      state.tokenCalls += 1;
      assert.equal(options.method, 'POST');
      assert.equal(options.headers['Content-Type'], 'application/x-www-form-urlencoded');
      const params = new URLSearchParams(options.body.toString());
      assert.equal(params.get('grant_type'), 'refresh_token');
      assert.equal(params.get('client_id'), TEST_CREDS.clientId);
      assert.equal(params.get('client_secret'), TEST_CREDS.clientSecret);
      assert.equal(params.get('refresh_token'), TEST_CREDS.refreshToken);
      return jsonResponse(200, { access_token: 'access-token-1', expires_in: 3600 });
    }
    if (url.startsWith('https://www.googleapis.com/upload/drive/v3/files')) {
      state.uploadCall = { url, options };
      return jsonResponse(200, { id: 'drive-file-id-999' });
    }
    if (url === 'https://www.googleapis.com/drive/v3/files/drive-file-id-999?alt=media') {
      assert.equal(options.headers.Authorization, 'Bearer access-token-1');
      return streamResponse(200, binaryPayload);
    }
    throw new Error(`URL inesperada: ${url}`);
  };
}

async function testTokenReuseAndMultipartUpload() {
  setDriveConfig(TEST_CREDS);
  const state = { tokenCalls: 0, uploadCall: null };
  const binaryJpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x89, 0xfe, 0x01]);
  global.fetch = buildUploadMock(state, binaryJpeg);

  const fileId = await putObject('uuid-123.jpg', binaryJpeg, 'image/jpeg');
  assert.equal(fileId, 'drive-file-id-999');
  assert.ok(state.uploadCall.url.includes('uploadType=multipart'));
  assert.equal(state.uploadCall.options.method, 'POST');
  assert.equal(state.uploadCall.options.headers.Authorization, 'Bearer access-token-1');

  const parsed = parseMultipart(state.uploadCall.options.headers['Content-Type'], state.uploadCall.options.body);
  assert.equal(parsed.metaHeaders, 'Content-Type: application/json; charset=UTF-8');
  assert.deepEqual(parsed.metadata, { name: 'uuid-123.jpg', parents: [TEST_CREDS.folderId] });
  assert.equal(parsed.fileHeaders, 'Content-Type: image/jpeg');
  assert.ok(parsed.fileBytes.equals(binaryJpeg), 'Los bytes binarios del multipart deben llegar intactos');

  const stream = await getObjectStream(fileId);
  assert.ok(stream instanceof Readable, 'getObjectStream debe devolver un Readable de Node');
  const downloaded = await readStream(stream);
  assert.ok(downloaded.equals(binaryJpeg), 'El stream descargado debe coincidir byte a byte');
  assert.equal(state.tokenCalls, 1, 'El access token debe reutilizarse mientras no venza');
  console.log('✓ Refresco de token, reutilización, multipart binario, retorno de fileId y descarga en stream');
}

async function testTokenExpiryAndRetryOn401() {
  setDriveConfig(TEST_CREDS);
  let tokenCalls = 0;
  let driveAttempts = 0;

  global.fetch = async (url, options) => {
    if (url === 'https://oauth2.googleapis.com/token') {
      tokenCalls += 1;
      // Primera respuesta vence de inmediato (< margen de 60s); la segunda dura 1h.
      const expiresIn = tokenCalls === 1 ? 10 : 3600;
      return jsonResponse(200, { access_token: `tok-${tokenCalls}`, expires_in: expiresIn });
    }
    driveAttempts += 1;
    // En la segunda llamada a Drive simulamos un 401 para comprobar el reintento con token nuevo.
    if (driveAttempts === 2 && options.headers.Authorization === 'Bearer tok-2') {
      return jsonResponse(401, { error: { message: 'Invalid Credentials' } });
    }
    return jsonResponse(200, { id: `id-${driveAttempts}` });
  };

  assert.equal(await putObject('a.pdf', Buffer.from('%PDF-1.4'), 'application/pdf'), 'id-1');
  assert.equal(tokenCalls, 1);

  assert.equal(await putObject('b.pdf', Buffer.from('%PDF-1.4'), 'application/pdf'), 'id-3');
  assert.equal(tokenCalls, 3, 'Debe refrescar al vencer y nuevamente si Drive devuelve 401');
  console.log('✓ Re-refresco automático cuando el token vence y reintento único ante 401');
}

async function testOAuthErrorDoesNotLeak() {
  setDriveConfig(TEST_CREDS);
  global.fetch = async () => jsonResponse(400, {
    error: 'invalid_grant',
    error_description: `Token ${TEST_CREDS.refreshToken} y ${TEST_CREDS.clientSecret}`,
  });

  await assert.rejects(
    () => putObject('x.jpg', Buffer.from('x'), 'image/jpeg'),
    (err) => err.isBoom
      && err.output.statusCode === 503
      && !err.message.includes(TEST_CREDS.refreshToken)
      && !err.message.includes(TEST_CREDS.clientSecret)
  );
}

async function testDriveErrorDoesNotLeak() {
  setDriveConfig(TEST_CREDS);
  global.fetch = async (url) => {
    if (url === 'https://oauth2.googleapis.com/token') {
      return jsonResponse(200, { access_token: 'secret-access-tok', expires_in: 3600 });
    }
    return jsonResponse(404, { error: { message: 'File not found: secret-access-tok' } });
  };

  await assert.rejects(
    () => getObjectStream('missing-id'),
    (err) => err.isBoom && err.output.statusCode === 404 && !err.message.includes('secret-access-tok')
  );
  console.log('✓ Errores de Google traducidos a Boom sin filtrar tokens ni secretos');
}

async function main() {
  const originalFetch = global.fetch;
  const originalConfig = config.googleDrive;
  try {
    await testMissingConfig();
    await testTokenReuseAndMultipartUpload();
    await testTokenExpiryAndRetryOn401();
    await testOAuthErrorDoesNotLeak();
    await testDriveErrorDoesNotLeak();
    console.log('\nOK');
  } finally {
    global.fetch = originalFetch;
    config.googleDrive = originalConfig;
    clearTokenCache();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
