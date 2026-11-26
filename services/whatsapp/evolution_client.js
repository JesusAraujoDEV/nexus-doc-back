const { config } = require('../../config/config');

const REQUEST_TIMEOUT_MS = 15000;
const MAX_ERROR_BODY_LENGTH = 300;

function getMissingEvolutionVars(settings) {
  const missing = [];
  if (!settings.evolutionUrl) missing.push('EVOLUTION_URL');
  if (!settings.evolutionApiKey) missing.push('EVOLUTION_API_KEY');
  if (!settings.evolutionInstance) missing.push('EVOLUTION_INSTANCE');
  return missing;
}

function assertEvolutionConfig(settings) {
  const missing = getMissingEvolutionVars(settings);
  if (missing.length > 0) {
    throw new Error(`Faltan variables de configuración de Evolution API: ${missing.join(', ')}`);
  }
}

async function readErrorBody(response) {
  try {
    const body = await response.text();
    return body.trim().slice(0, MAX_ERROR_BODY_LENGTH);
  } catch {
    return '';
  }
}

async function sendTextMessage({ number, text }, settings = config.whatsappReminders) {
  assertEvolutionConfig(settings);
  const baseUrl = settings.evolutionUrl.replace(/\/+$/, '');
  const instance = encodeURIComponent(settings.evolutionInstance);
  const url = `${baseUrl}/message/sendText/${instance}`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: settings.evolutionApiKey,
    },
    body: JSON.stringify({ number, text }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    const detail = await readErrorBody(response);
    throw new Error(`Evolution API respondió HTTP ${response.status}${detail ? `: ${detail}` : ''}`);
  }

  try {
    return await response.json();
  } catch {
    return { status: response.status };
  }
}

module.exports = {
  getMissingEvolutionVars,
  assertEvolutionConfig,
  sendTextMessage,
};
