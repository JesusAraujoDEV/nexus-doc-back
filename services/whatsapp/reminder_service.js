const { QueryTypes } = require('sequelize');
const sequelize = require('../../libs/sequelize');
const { selectPatientPhone } = require('./phone');
const { buildReminderMessage } = require('./reminder_template');
const { mergeReminderCandidates } = require('./reminder_candidates');
const { sendTextMessage } = require('./evolution_client');

const { models } = sequelize;

const MIN_DELAY_MS = 5000;
const MAX_DELAY_MS = 15000;
const MAX_ERROR_LENGTH = 500;
const OMITTED_PHONE_REASON = 'Sin teléfono celular venezolano válido';

const APPOINTMENTS_SQL = `
  SELECT
    a.patient_id AS "patientId",
    a.appointment_date AS "appointmentDate",
    a.start_time AS "startTime",
    p.first_name AS "firstName",
    p.last_name AS "lastName",
    p.phone AS "phone",
    p.phone_secondary AS "phoneSecondary"
  FROM appointments a
  INNER JOIN patients p ON p.id = a.patient_id
  WHERE p.deleted_at IS NULL
    AND a.appointment_date = :targetDate
    AND a.status <> 'CANCELADA'
  ORDER BY a.start_time ASC, a.created_at ASC
`;

// Solo el último registro clínico (por visit_date) de cada paciente define su próxima cita.
const LATEST_CLINICAL_RECORDS_SQL = `
  SELECT
    latest.patient_id AS "patientId",
    latest.next_appointment_date AS "appointmentDate",
    p.first_name AS "firstName",
    p.last_name AS "lastName",
    p.phone AS "phone",
    p.phone_secondary AS "phoneSecondary"
  FROM (
    SELECT DISTINCT ON (cr.patient_id)
      cr.patient_id,
      cr.next_appointment_date
    FROM clinical_records cr
    WHERE cr.deleted_at IS NULL
    ORDER BY
      cr.patient_id,
      COALESCE(cr.visit_date, cr.created_at::date) DESC,
      cr.created_at DESC,
      cr.id DESC
  ) latest
  INNER JOIN patients p ON p.id = latest.patient_id
  WHERE p.deleted_at IS NULL
    AND latest.next_appointment_date = :targetDate
`;

function defaultRandomDelayMs() {
  return Math.floor(Math.random() * (MAX_DELAY_MS - MIN_DELAY_MS + 1)) + MIN_DELAY_MS;
}

function defaultSleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function formatErrorDetail(err) {
  const message = err && err.message ? err.message : String(err);
  return message.slice(0, MAX_ERROR_LENGTH);
}

async function recordReminder(payload) {
  try {
    await models.AppointmentReminder.create(payload);
    return true;
  } catch (err) {
    if (err && err.name === 'SequelizeUniqueConstraintError') return false;
    throw err;
  }
}

function incrementOutcome(summary, outcome) {
  if (outcome === 'enviado') summary.sent += 1;
  else if (outcome === 'omitido') summary.omitted += 1;
  else summary.failed += 1;
}

class WhatsappReminderService {
  async findCandidatesForDate(targetDate) {
    const queryOptions = { replacements: { targetDate }, type: QueryTypes.SELECT };
    const [appointmentRows, clinicalRecordRows] = await Promise.all([
      sequelize.query(APPOINTMENTS_SQL, queryOptions),
      sequelize.query(LATEST_CLINICAL_RECORDS_SQL, queryOptions),
    ]);

    const merged = mergeReminderCandidates(appointmentRows, clinicalRecordRows);
    return merged.map((candidate) => ({
      ...candidate,
      normalizedPhone: selectPatientPhone(candidate),
      message: buildReminderMessage({
        firstName: candidate.firstName,
        appointmentDate: targetDate,
        startTime: candidate.startTime,
      }),
    }));
  }

  async findExistingMapForDate(targetDate) {
    const existing = await models.AppointmentReminder.findAll({
      where: { appointmentDate: targetDate },
      attributes: ['patientId', 'status', 'phone', 'sentAt', 'errorDetail'],
    });
    return new Map(existing.map((row) => [row.patientId, row]));
  }

  async recordOmitted(candidate, targetDate) {
    await recordReminder({
      patientId: candidate.patientId,
      appointmentDate: targetDate,
      source: candidate.source,
      phone: null,
      status: 'omitido',
      errorDetail: OMITTED_PHONE_REASON,
      sentAt: null,
    });
    return 'omitido';
  }

  async sendAndRecord(candidate, targetDate, sendText) {
    const base = {
      patientId: candidate.patientId,
      appointmentDate: targetDate,
      source: candidate.source,
      phone: candidate.normalizedPhone,
    };

    try {
      await sendText({ number: candidate.normalizedPhone, text: candidate.message });
      await recordReminder({ ...base, status: 'enviado', errorDetail: null, sentAt: new Date() });
      return 'enviado';
    } catch (err) {
      await recordReminder({ ...base, status: 'error', errorDetail: formatErrorDetail(err), sentAt: null });
      return 'error';
    }
  }

  async processCandidate(candidate, targetDate, sendText) {
    if (!candidate.normalizedPhone) {
      return this.recordOmitted(candidate, targetDate);
    }
    return this.sendAndRecord(candidate, targetDate, sendText);
  }

  async sendPendingForDate(targetDate, deps = {}) {
    const sendText = deps.sendText || sendTextMessage;
    const sleep = deps.sleep || defaultSleep;
    const randomDelayMs = deps.randomDelayMs || defaultRandomDelayMs;

    const [candidates, existingMap] = await Promise.all([
      this.findCandidatesForDate(targetDate),
      this.findExistingMapForDate(targetDate),
    ]);

    const pending = candidates.filter((c) => !existingMap.has(c.patientId));
    const summary = {
      date: targetDate,
      totalCandidates: candidates.length,
      alreadyProcessed: candidates.length - pending.length,
      sent: 0,
      omitted: 0,
      failed: 0,
    };

    let sentAttempts = 0;
    for (const candidate of pending) {
      if (candidate.normalizedPhone && sentAttempts > 0) await sleep(randomDelayMs());
      if (candidate.normalizedPhone) sentAttempts += 1;
      const outcome = await this.processCandidate(candidate, targetDate, sendText);
      incrementOutcome(summary, outcome);
    }

    return summary;
  }
}

module.exports = WhatsappReminderService;
