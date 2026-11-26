const Joi = require('joi');

const id = Joi.string().guid({ version: 'uuidv4' });
const patientId = Joi.string().guid({ version: 'uuidv4' });
const appointmentId = Joi.string().guid({ version: 'uuidv4' });

// Joi.date() convierte a un objeto Date de JS que después Sequelize formatea en
// hora LOCAL del server para una columna DATEONLY - si el server no corre en UTC,
// una fecha enviada como "2026-09-01" puede terminar guardada como "2026-08-31".
// String plano (mismo patrón que patients.birth_date) evita el problema entero.
const dateOnly = Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/);

const recipeItem = Joi.object({
  nombre: Joi.string().required(),
  comercial: Joi.string().optional().allow(null, ''),
  posologia: Joi.string().optional().allow(null, ''),
});
const recipeItems = Joi.array().items(recipeItem).optional().allow(null);
const ultrasoundFindings = Joi.object().pattern(Joi.string(), Joi.alternatives(Joi.string(), Joi.number())).optional().allow(null);

// Campos heredados del legacy, editables también en consultas nuevas.
const legacyExtraFields = {
  evolution: Joi.string().max(5000).optional().allow(null, ''),
  recommendations: Joi.string().max(5000).optional().allow(null, ''),
  medicalCertificate: Joi.object({
    diagnostico: Joi.string().max(2000).optional().allow(null, ''),
    motivo: Joi.string().max(2000).optional().allow(null, ''),
    reposo: Joi.boolean().optional(),
    diasReposo: Joi.number().integer().min(0).max(365).optional().allow(null),
  }).optional().allow(null),
  diagnosticImpressions: Joi.array().items(Joi.string().max(500)).max(20).optional().allow(null),
};

const createClinicalRecordSchema = Joi.object({
  patientId: patientId.required(),
  appointmentId: appointmentId.optional().allow(null),
  // Ningún campo de texto es obligatorio: motivo/diagnóstico/tratamiento/observaciones
  // quedan vacíos en consultas reales (ej. una consulta que fue solo ecografía).
  symptoms: Joi.string().optional().allow(null, ''),
  diagnosis: Joi.string().optional().allow(null, ''),
  treatment: Joi.string().optional().allow(null, ''),
  privateNotes: Joi.string().optional().allow(null, ''),
  labOrders: Joi.string().optional().allow(null, ''),
  visitType: Joi.string().optional().allow(null, ''),
  visitDate: dateOnly.optional().allow(null),
  recipeItems,
  ultrasoundFindings,
  nextAppointmentDate: dateOnly.optional().allow(null),
  category: Joi.string().valid('gynecology', 'obstetrics').optional(),
  pregnancyId: Joi.string().guid({ version: 'uuidv4' }).optional().allow(null),
  indicatesPrescription: Joi.boolean().optional(),
  indicatesImagingStudy: Joi.boolean().optional(),
  ...legacyExtraFields,
})
  .rename('patient_id', 'patientId', { ignoreUndefined: true })
  .rename('appointment_id', 'appointmentId', { ignoreUndefined: true })
  .rename('private_notes', 'privateNotes', { ignoreUndefined: true })
  .rename('lab_orders', 'labOrders', { ignoreUndefined: true })
  .rename('visit_type', 'visitType', { ignoreUndefined: true })
  .rename('visit_date', 'visitDate', { ignoreUndefined: true })
  .rename('recipe_items', 'recipeItems', { ignoreUndefined: true })
  .rename('ultrasound_findings', 'ultrasoundFindings', { ignoreUndefined: true })
  .rename('next_appointment_date', 'nextAppointmentDate', { ignoreUndefined: true })
  .rename('pregnancy_id', 'pregnancyId', { ignoreUndefined: true })
  .rename('indicates_prescription', 'indicatesPrescription', { ignoreUndefined: true })
  .rename('indicates_imaging_study', 'indicatesImagingStudy', { ignoreUndefined: true });

const getClinicalRecordsByPatientSchema = Joi.object({
  patientId: id.required(),
});

const updateClinicalRecordSchema = Joi.object({
  symptoms: Joi.string().optional().allow(null, ''),
  diagnosis: Joi.string().optional().allow(null, ''),
  treatment: Joi.string().optional().allow(null, ''),
  privateNotes: Joi.string().optional().allow(null, ''),
  labOrders: Joi.string().optional().allow(null, ''),
  visitType: Joi.string().optional().allow(null, ''),
  visitDate: dateOnly.optional().allow(null),
  recipeItems,
  ultrasoundFindings,
  nextAppointmentDate: dateOnly.optional().allow(null),
  category: Joi.string().valid('gynecology', 'obstetrics').optional(),
  pregnancyId: Joi.string().guid({ version: 'uuidv4' }).optional().allow(null),
  indicatesPrescription: Joi.boolean().optional(),
  indicatesImagingStudy: Joi.boolean().optional(),
  ...legacyExtraFields,
})
  .rename('private_notes', 'privateNotes', { ignoreUndefined: true })
  .rename('lab_orders', 'labOrders', { ignoreUndefined: true })
  .rename('visit_type', 'visitType', { ignoreUndefined: true })
  .rename('visit_date', 'visitDate', { ignoreUndefined: true })
  .rename('recipe_items', 'recipeItems', { ignoreUndefined: true })
  .rename('ultrasound_findings', 'ultrasoundFindings', { ignoreUndefined: true })
  .rename('next_appointment_date', 'nextAppointmentDate', { ignoreUndefined: true })
  .rename('pregnancy_id', 'pregnancyId', { ignoreUndefined: true })
  .rename('indicates_prescription', 'indicatesPrescription', { ignoreUndefined: true })
  .rename('indicates_imaging_study', 'indicatesImagingStudy', { ignoreUndefined: true })
  .min(1);

const getClinicalRecordSchema = Joi.object({
  id: Joi.string().guid({ version: 'uuidv4' }).required(),
});

const ultrasoundSuggestionsSchema = Joi.object({
  field: Joi.string().required(),
});

const medicationSuggestionsSchema = Joi.object({
  q: Joi.string().min(1).required(),
});

const getCalendarRangeSchema = Joi.object({
  from: dateOnly.required(),
  to: dateOnly.required(),
});

const MS_PER_DAY = 86_400_000;
// Cubre años bisiestos y grillas de calendario completas (~1 año máximo).
const MAX_UPCOMING_RANGE_DAYS = 370;

function parseIsoDateUtc(value) {
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const isValid = date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return isValid ? date : null;
}

function validateRealDate(value, helpers) {
  if (!parseIsoDateUtc(value)) return helpers.error('any.invalid');
  return value;
}

function validateUpcomingTo(value, helpers) {
  const toDate = parseIsoDateUtc(value);
  if (!toDate) return helpers.error('any.invalid');

  const fromValue = helpers.state.ancestors[0]?.from;
  if (typeof fromValue !== 'string') return value;

  const fromDate = parseIsoDateUtc(fromValue);
  if (!fromDate) return value;

  const diffDays = (toDate.getTime() - fromDate.getTime()) / MS_PER_DAY;
  if (diffDays < 0 || diffDays > MAX_UPCOMING_RANGE_DAYS) {
    return helpers.error('any.invalid');
  }
  return value;
}

const getUpcomingRangeSchema = Joi.object({
  from: dateOnly.required().custom(validateRealDate),
  to: dateOnly.required().custom(validateUpcomingTo),
});

module.exports = {
  createClinicalRecordSchema,
  getClinicalRecordsByPatientSchema,
  updateClinicalRecordSchema,
  getClinicalRecordSchema,
  ultrasoundSuggestionsSchema,
  medicationSuggestionsSchema,
  getCalendarRangeSchema,
  getUpcomingRangeSchema,
};
