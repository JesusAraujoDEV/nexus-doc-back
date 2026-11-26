// Celulares válidos de Venezuela: 58 + prefijo móvil (412/414/416/422/424/426) + 7 dígitos = 12 dígitos.
const VALID_VE_MOBILE = /^58(412|414|416|422|424|426)\d{7}$/;

function normalizeVenezuelanPhone(raw) {
  if (typeof raw !== 'string' && typeof raw !== 'number') return null;
  let digits = String(raw).replace(/\D/g, '');
  if (!digits) return null;

  if (digits.startsWith('0058')) {
    digits = digits.slice(2);
  }
  if (digits.startsWith('580') && digits.length === 13) {
    digits = `58${digits.slice(3)}`;
  } else if (digits.startsWith('0') && digits.length === 11) {
    digits = `58${digits.slice(1)}`;
  } else if (digits.length === 10 && digits.startsWith('4')) {
    digits = `58${digits}`;
  }

  return VALID_VE_MOBILE.test(digits) ? digits : null;
}

function selectPatientPhone(patient) {
  if (!patient) return null;
  const primary = normalizeVenezuelanPhone(patient.phone);
  if (primary) return primary;
  return normalizeVenezuelanPhone(patient.phoneSecondary);
}

module.exports = {
  normalizeVenezuelanPhone,
  selectPatientPhone,
};
