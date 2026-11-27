/** Formatos y cálculos que MedDig imprime en la ecografía (fecha larga, edad, edad gestacional, F.P.P.). */
const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const MESES_CORTOS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const DIA_MS = 86400000;

/** Acepta Date, 'YYYY-MM-DD...' o 'DD-MM-YYYY' (como viene FUM de MedDig). Devuelve Date UTC o null. */
function aFecha(valor) {
    if (!valor) return null;
    if (valor instanceof Date) return valor;
    const s = String(valor);
    const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    const d = dmy ? new Date(Date.UTC(+dmy[3], +dmy[2] - 1, +dmy[1])) : new Date(s);
    return Number.isNaN(d.getTime()) ? null : d;
}

/** "4 - Noviembre - 2026", como el encabezado de MedDig. */
function fechaLarga(valor) {
    const d = aFecha(valor) || new Date();
    return `${d.getUTCDate()} - ${MESES[d.getUTCMonth()]} - ${d.getUTCFullYear()}`;
}

/** "5-Dic-2026", como el rango de fecha probable de parto. */
function fechaCorta(d) {
    return `${d.getUTCDate()}-${MESES_CORTOS[d.getUTCMonth()]}-${d.getUTCFullYear()}`;
}

function edadEnAnios(nacimiento, alDia) {
    const n = aFecha(nacimiento);
    const h = aFecha(alDia) || new Date();
    if (!n) return null;
    let anios = h.getUTCFullYear() - n.getUTCFullYear();
    const antesDelCumple = h.getUTCMonth() < n.getUTCMonth()
        || (h.getUTCMonth() === n.getUTCMonth() && h.getUTCDate() < n.getUTCDate());
    if (antesDelCumple) anios -= 1;
    return anios;
}

/** Edad gestacional por F.U.M y rango de F.P.P. (FUM+266 a FUM+280 días, igual que MedDig). */
function gestacion(fum, alDia) {
    const f = aFecha(fum);
    const h = aFecha(alDia) || new Date();
    if (!f) return null;
    const dias = Math.round((h - f) / DIA_MS);
    if (dias < 0 || dias > 320) return null;
    return {
        semanas: Math.floor(dias / 7),
        dias: dias % 7,
        fppDesde: fechaCorta(new Date(f.getTime() + 266 * DIA_MS)),
        fppHasta: fechaCorta(new Date(f.getTime() + 280 * DIA_MS)),
    };
}

/** Números con coma decimal (44,80) y sin ceros sobrantes en enteros. */
function numero(valor, decimales = 0) {
    if (valor === undefined || valor === null || valor === '') return undefined;
    const n = Number(valor);
    if (Number.isNaN(n)) return String(valor);
    return decimales ? n.toFixed(decimales).replace('.', ',') : String(Math.round(n * 100) / 100);
}

module.exports = { aFecha, fechaLarga, edadEnAnios, gestacion, numero };
