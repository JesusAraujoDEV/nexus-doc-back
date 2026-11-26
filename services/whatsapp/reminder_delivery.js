const sequelize = require('../../libs/sequelize');

const { models } = sequelize;

const MAX_ERROR_LENGTH = 500;
const OMITTED_PHONE_REASON = 'Sin teléfono celular venezolano válido';

function formatErrorDetail(err) {
  const message = err && err.message ? err.message : String(err);
  return message.slice(0, MAX_ERROR_LENGTH);
}

/** Inserta la fila; devuelve false si ya existía (índice único paciente + fecha). */
async function recordReminder(payload) {
  try {
    await models.AppointmentReminder.create(payload);
    return true;
  } catch (err) {
    if (err && err.name === 'SequelizeUniqueConstraintError') return false;
    throw err;
  }
}

/**
 * Envía un recordatorio y lo registra. La fila se reserva como 'enviando' ANTES
 * de enviar: si el proceso muere a mitad, queda así y nunca se reenvía.
 */
async function deliverReminder(candidate, targetDate, sendText) {
  const base = { patientId: candidate.patientId, appointmentDate: targetDate, source: candidate.source };
  if (!candidate.normalizedPhone) {
    await recordReminder({ ...base, phone: null, status: 'omitido', errorDetail: OMITTED_PHONE_REASON });
    return 'omitido';
  }

  const claimed = await recordReminder({ ...base, phone: candidate.normalizedPhone, status: 'enviando' });
  if (!claimed) return 'omitido';

  const where = { patientId: candidate.patientId, appointmentDate: targetDate };
  try {
    await sendText({ number: candidate.normalizedPhone, text: candidate.message });
    await models.AppointmentReminder.update({ status: 'enviado', sentAt: new Date() }, { where });
    return 'enviado';
  } catch (err) {
    await models.AppointmentReminder.update({ status: 'error', errorDetail: formatErrorDetail(err) }, { where });
    return 'error';
  }
}

module.exports = { deliverReminder };
