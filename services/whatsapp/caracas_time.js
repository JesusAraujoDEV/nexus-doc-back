// Venezuela (America/Caracas) es UTC-4 fijo todo el año, sin horario de verano.
const CARACAS_OFFSET_MS = -4 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_REMINDER_HOUR = 20;
const MAX_REMINDER_HOUR = 22;
const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function pad2(value) {
  return String(value).padStart(2, '0');
}

function getCaracasParts(date = new Date()) {
  const shifted = new Date(date.getTime() + CARACAS_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
  };
}

function formatDateOnly(year, month, day) {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

function getCaracasToday(date = new Date()) {
  const { year, month, day } = getCaracasParts(date);
  return formatDateOnly(year, month, day);
}

function getCaracasTomorrow(date = new Date()) {
  const { year, month, day } = getCaracasParts(date);
  const tomorrow = new Date(Date.UTC(year, month - 1, day) + DAY_MS);
  return formatDateOnly(
    tomorrow.getUTCFullYear(),
    tomorrow.getUTCMonth() + 1,
    tomorrow.getUTCDate(),
  );
}

function isWithinReminderWindow(date = new Date(), reminderHour = DEFAULT_REMINDER_HOUR) {
  const { hour } = getCaracasParts(date);
  return hour >= reminderHour && hour < MAX_REMINDER_HOUR;
}

function isValidDateOnly(value) {
  if (typeof value !== 'string') return false;
  const match = DATE_ONLY_PATTERN.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year
    && parsed.getUTCMonth() + 1 === month
    && parsed.getUTCDate() === day
  );
}

module.exports = {
  CARACAS_OFFSET_MS,
  DEFAULT_REMINDER_HOUR,
  MAX_REMINDER_HOUR,
  getCaracasParts,
  getCaracasToday,
  getCaracasTomorrow,
  isWithinReminderWindow,
  isValidDateOnly,
};
