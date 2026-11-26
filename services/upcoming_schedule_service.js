const { Op, QueryTypes } = require('sequelize');
const sequelize = require('../libs/sequelize');
const OwnershipService = require('./ownership_service');

const { models } = sequelize;
const ownership = new OwnershipService();

const NO_TIME_SORT_KEY = '99:99';

// Toma solo la última consulta con próxima cita de cada paciente antes de filtrar
// por rango: si una paciente tuvo citas viejas y luego una más reciente, las viejas
// no reaparecen al navegar meses anteriores. TO_CHAR evita corrimiento de zona horaria.
const LATEST_NEXT_APPOINTMENT_SQL = `
  SELECT
    latest.record_id AS "recordId",
    latest.patient_id AS "patientId",
    TO_CHAR(latest.next_appointment_date, 'YYYY-MM-DD') AS "date",
    p.first_name AS "firstName",
    p.last_name AS "lastName",
    p.phone AS "phone"
  FROM (
    SELECT DISTINCT ON (cr.patient_id)
      cr.id AS record_id,
      cr.patient_id,
      cr.next_appointment_date
    FROM clinical_records cr
    WHERE cr.doctor_id = :doctorId
      AND cr.deleted_at IS NULL
      AND cr.next_appointment_date IS NOT NULL
    ORDER BY
      cr.patient_id,
      COALESCE(cr.visit_date, cr.created_at::date) DESC,
      cr.created_at DESC,
      cr.id DESC
  ) latest
  INNER JOIN patients p
    ON p.id = latest.patient_id
    AND p.doctor_id = :doctorId
    AND p.deleted_at IS NULL
  WHERE latest.next_appointment_date BETWEEN :from AND :to
  ORDER BY latest.next_appointment_date ASC, p.first_name ASC, p.last_name ASC
`;

function formatTime(rawTime) {
  if (!rawTime) return null;
  return String(rawTime).slice(0, 5);
}

function formatDateOnly(rawDate) {
  if (!rawDate) return '';
  if (rawDate instanceof Date) return rawDate.toISOString().slice(0, 10);
  return String(rawDate).slice(0, 10);
}

function formatPatientName(firstName, lastName) {
  return `${firstName || ''} ${lastName || ''}`.trim();
}

function compareUpcomingEntries(a, b) {
  if (a.date !== b.date) return a.date.localeCompare(b.date);
  const timeA = a.time || NO_TIME_SORT_KEY;
  const timeB = b.time || NO_TIME_SORT_KEY;
  if (timeA !== timeB) return timeA.localeCompare(timeB);
  return a.patientName.localeCompare(b.patientName, 'es');
}

function toAppointmentEntry(appointment) {
  return {
    id: appointment.id,
    patientId: appointment.patientId,
    patientName: formatPatientName(appointment.patient.firstName, appointment.patient.lastName),
    phone: appointment.patient.phone || null,
    date: formatDateOnly(appointment.appointmentDate),
    source: 'cita',
    time: formatTime(appointment.startTime),
    sourceRecordId: null,
  };
}

function toNextRecordEntry(row) {
  return {
    id: row.recordId,
    patientId: row.patientId,
    patientName: formatPatientName(row.firstName, row.lastName),
    phone: row.phone || null,
    date: row.date,
    source: 'proxima_cita',
    time: null,
    sourceRecordId: row.recordId,
  };
}

function mergeUpcomingSources(appointments, nextRecords) {
  const byDayAndPatient = new Map();

  for (const appointment of appointments) {
    const entry = toAppointmentEntry(appointment);
    const key = `${entry.date}:${entry.patientId}`;
    if (!byDayAndPatient.has(key)) byDayAndPatient.set(key, entry);
  }

  for (const row of nextRecords) {
    const entry = toNextRecordEntry(row);
    const key = `${entry.date}:${entry.patientId}`;
    if (!byDayAndPatient.has(key)) byDayAndPatient.set(key, entry);
  }

  return Array.from(byDayAndPatient.values()).sort(compareUpcomingEntries);
}

class UpcomingScheduleService {
  async findAppointments(doctorId, from, to) {
    return models.Appointment.findAll({
      where: {
        doctorId,
        appointmentDate: { [Op.between]: [from, to] },
        status: { [Op.ne]: 'CANCELADA' },
      },
      include: [
        {
          model: models.Patient,
          as: 'patient',
          attributes: ['id', 'firstName', 'lastName', 'phone'],
          required: true,
        },
      ],
      order: [
        ['appointmentDate', 'ASC'],
        ['startTime', 'ASC'],
      ],
    });
  }

  async findLatestNextAppointments(doctorId, from, to) {
    return sequelize.query(LATEST_NEXT_APPOINTMENT_SQL, {
      replacements: { doctorId, from, to },
      type: QueryTypes.SELECT,
    });
  }

  async findRange(doctorId, from, to) {
    const [appointments, nextRecords] = await Promise.all([
      this.findAppointments(doctorId, from, to),
      this.findLatestNextAppointments(doctorId, from, to),
    ]);
    return mergeUpcomingSources(appointments, nextRecords);
  }

  async findRangeByUser(userId, from, to) {
    const doctorId = await ownership.doctorIdFor(userId);
    return this.findRange(doctorId, from, to);
  }
}

module.exports = UpcomingScheduleService;
