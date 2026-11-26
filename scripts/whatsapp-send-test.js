/**
 * Envía un único mensaje de prueba con la plantilla real de recordatorios al
 * número indicado, usando Evolution API v2. No consulta ni escribe en la BD.
 *
 * Uso:
 *   node scripts/whatsapp-send-test.js 0414-123.45.67
 *   node scripts/whatsapp-send-test.js 0414-123.45.67 María 09:30
 */
require('dotenv').config();

const { config } = require('../config/config');
const { getCaracasTomorrow } = require('../services/whatsapp/caracas_time');
const { normalizeVenezuelanPhone } = require('../services/whatsapp/phone');
const { buildReminderMessage } = require('../services/whatsapp/reminder_template');
const { assertEvolutionConfig, sendTextMessage } = require('../services/whatsapp/evolution_client');

async function main() {
  const rawPhone = process.argv[2];
  const sampleName = process.argv[3] || 'María';
  const sampleTime = process.argv[4] || null;

  if (!rawPhone) {
    console.error('Uso: node scripts/whatsapp-send-test.js <numero> [nombre] [hora]');
    process.exit(1);
  }

  const number = normalizeVenezuelanPhone(rawPhone);
  if (!number) {
    console.error(`Número inválido "${rawPhone}". Debe ser un celular venezolano válido (ej. 0414-123.45.67).`);
    process.exit(1);
  }

  assertEvolutionConfig(config.whatsappReminders);

  const appointmentDate = getCaracasTomorrow();
  const text = buildReminderMessage({
    firstName: sampleName,
    appointmentDate,
    startTime: sampleTime,
  });

  console.log(`Enviando prueba a ${number} (fecha de ejemplo: ${appointmentDate})...`);
  console.log(`Mensaje: ${text}`);

  await sendTextMessage({ number, text }, config.whatsappReminders);
  console.log('✓ Mensaje de prueba enviado correctamente.');
}

main().catch((err) => {
  console.error(`✗ Error enviando mensaje de prueba: ${err.message}`);
  process.exit(1);
});
