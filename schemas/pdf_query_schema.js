const Joi = require('joi');

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

function isValidCalendarDate(value, helpers) {
  if (!DATE_ONLY.test(value)) return helpers.error('string.pattern.base');
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const isSameDay = date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day;
  if (!isSameDay) return helpers.error('date.invalid');
  return value;
}

const pdfQuerySchema = Joi.object({
  fecha: Joi.string().custom(isValidCalendarDate).optional(),
  access: Joi.string().max(1000).optional(),
});

module.exports = { pdfQuerySchema };
