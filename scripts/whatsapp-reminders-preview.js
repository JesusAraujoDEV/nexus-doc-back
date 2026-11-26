/**
 * Lista las pacientes que recibirían recordatorio de WhatsApp para una fecha
 * dada (por defecto mañana, hora de Caracas), con el teléfono normalizado y el
 * texto exacto del mensaje. NO envía ningún mensaje ni escribe en la base.
 *
 * Uso:
 *   node scripts/whatsapp-reminders-preview.js
 *   node scripts/whatsapp-reminders-preview.js 2026-11-26
 */
require('dotenv').config();

const sequelize = require('../libs/sequelize');
const { getCaracasTomorrow, isValidDateOnly } = require('../services/whatsapp/caracas_time');
const WhatsappReminderService = require('../services/whatsapp/reminder_service');

const SOURCE_LABELS = {
  appointment: 'agenda (appointments)',
  clinical_record: 'última consulta (clinical_records)',
  both: 'ambas (hora de agenda)',
};

function resolveTargetDate(arg) {
  if (!arg) return getCaracasTomorrow();
  if (!isValidDateOnly(arg)) {
    throw new Error(`Fecha inválida "${arg}". Usá el formato YYYY-MM-DD (ej. 2026-11-26).`);
  }
  return arg;
}

function formatRawPhones(candidate) {
  const parts = [candidate.phone, candidate.phoneSecondary].filter(Boolean);
  return parts.length > 0 ? parts.join(' / ') : '(vacío)';
}

function printCandidate(candidate, index, existing) {
  const fullName = `${candidate.firstName || ''} ${candidate.lastName || ''}`.trim() || '(sin nombre)';
  const sourceLabel = SOURCE_LABELS[candidate.source] || candidate.source;
  const phoneLine = candidate.normalizedPhone
    ? `${candidate.normalizedPhone} (original: ${formatRawPhones(candidate)})`
    : `OMITIDO — sin celular venezolano válido (original: ${formatRawPhones(candidate)})`;
  const statusLine = existing
    ? `ya registrado (${existing.status})`
    : (candidate.normalizedPhone ? 'pendiente de envío' : 'se registrará como omitido');

  console.log(`\n[${index + 1}] ${fullName}`);
  console.log(`    Fuente:   ${sourceLabel}`);
  if (candidate.startTime) console.log(`    Hora:     ${candidate.startTime}`);
  console.log(`    Teléfono: ${phoneLine}`);
  console.log(`    Estado:   ${statusLine}`);
  console.log(`    Mensaje:  ${candidate.message}`);
}

async function main() {
  const targetDate = resolveTargetDate(process.argv[2]);
  const service = new WhatsappReminderService();

  const [candidates, existingMap] = await Promise.all([
    service.findCandidatesForDate(targetDate),
    service.findExistingMapForDate(targetDate),
  ]);

  console.log(`Vista previa de recordatorios por WhatsApp para el ${targetDate} (NO envía mensajes)`);
  console.log(`Total de pacientes con consulta: ${candidates.length}`);

  candidates.forEach((candidate, index) => {
    printCandidate(candidate, index, existingMap.get(candidate.patientId));
  });

  const validCount = candidates.filter((c) => c.normalizedPhone).length;
  const omittedCount = candidates.length - validCount;
  const alreadyRecorded = candidates.filter((c) => existingMap.has(c.patientId)).length;
  console.log(
    `\nResumen: enviables=${validCount}, sin celular válido=${omittedCount}, ya registrados=${alreadyRecorded}`,
  );
}

main()
  .catch((err) => {
    console.error(`Error: ${err.message}`);
    process.exitCode = 1;
  })
  .finally(() => sequelize.close());
