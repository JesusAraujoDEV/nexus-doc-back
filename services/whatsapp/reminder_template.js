// Plantilla única del recordatorio de consulta por WhatsApp.
// Para ajustar el tono o el texto, editá únicamente MESSAGE_TEMPLATE.
const MESSAGE_TEMPLATE =
  '{saludo} 🌸 Te escribo de parte de la Dra. Rosana Arteaga para recordarte que mañana, {fecha}{hora}, tienes tu consulta. ¡Te esperamos! Que tengas una feliz noche.';

const DAYS_ES = [
  'domingo',
  'lunes',
  'martes',
  'miércoles',
  'jueves',
  'viernes',
  'sábado',
];

const MONTHS_ES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

const TIME_PATTERN = /^(\d{1,2}):(\d{2})(?::\d{2})?$/;

function formatFirstName(rawFirstName) {
  const cleaned = String(rawFirstName || '').trim();
  if (!cleaned) return '';
  const firstWord = cleaned.split(/\s+/)[0];
  const isUniformCase = firstWord === firstWord.toUpperCase() || firstWord === firstWord.toLowerCase();
  if (!isUniformCase) return firstWord;
  return firstWord.charAt(0).toUpperCase() + firstWord.slice(1).toLowerCase();
}

function formatSpanishDate(dateOnly) {
  const [year, month, day] = String(dateOnly).split('-').map(Number);
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  const weekday = DAYS_ES[utcDate.getUTCDay()];
  const monthName = MONTHS_ES[month - 1];
  return `${weekday} ${day} de ${monthName}`;
}

function formatSpanishTime(startTime) {
  if (!startTime) return null;
  const match = TIME_PATTERN.exec(String(startTime).trim());
  if (!match) return null;
  const hours24 = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours24 < 0 || hours24 > 23 || minutes < 0 || minutes > 59) return null;

  const period = hours24 >= 12 ? 'pm' : 'am';
  const hours12 = hours24 % 12 || 12;
  const paddedMinutes = String(minutes).padStart(2, '0');
  return `${hours12}:${paddedMinutes} ${period}`;
}

function buildReminderMessage({ firstName, appointmentDate, startTime = null }) {
  const name = formatFirstName(firstName);
  const saludo = name ? `Hola, ${name}` : 'Hola';
  const fecha = formatSpanishDate(appointmentDate);
  const formattedTime = formatSpanishTime(startTime);
  const hora = formattedTime ? ` a las ${formattedTime}` : '';

  return MESSAGE_TEMPLATE
    .replace('{saludo}', saludo)
    .replace('{fecha}', fecha)
    .replace('{hora}', hora);
}

module.exports = {
  MESSAGE_TEMPLATE,
  formatFirstName,
  formatSpanishDate,
  formatSpanishTime,
  buildReminderMessage,
};
