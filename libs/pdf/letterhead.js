const path = require('path');

const LOGO_PATH = path.join(__dirname, '..', '..', 'assets', 'logo.jpg');

// El logo es un lienzo cuadrado (1024x1024) con harto margen en blanco: el dibujo
// real ocupa la franja x 6%–94%, y 37%–66%. Se recorta a esa franja para que el logo
// se vea grande sin gastar alto en blanco. El logo ya trae nombre y especialidad, así
// que abajo solo van los datos que NO están en la imagen (dirección, teléfonos, RIF/MPPS/CM).
const CROP = { x: 0.06, y: 0.37, w: 0.88, h: 0.29 };
const LOGO_MAX_WIDTH = 300;

/** Dibuja solo la franja útil del logo con el ancho pedido. Devuelve el alto ocupado. */
function drawLogo(doc, x, y, width) {
    const scale = width / CROP.w;
    const height = scale * CROP.h;
    doc.save().rect(x, y, width, height).clip();
    doc.image(LOGO_PATH, x - scale * CROP.x, y - scale * CROP.y, { width: scale });
    doc.restore();
    return height;
}

/** Escribe una línea y avanza Y según la altura REAL que ocupó (una dirección larga puede partirse en 2 renglones). */
function linea(doc, texto, x, y, width) {
    doc.text(texto, x, y, { width });
    return y + doc.heightOfString(texto, { width }) + 2;
}

/** Encabezado con logo + datos del médico. Devuelve la posición Y donde sigue el contenido. */
function drawLetterhead(doc, doctor, x, y, width) {
    const letterhead = doctor.letterhead || {};
    let textY = y + drawLogo(doc, x, y, Math.min(width, LOGO_MAX_WIDTH)) + 8;
    doc.fontSize(9).font('Helvetica');
    if (letterhead.address) textY = linea(doc, letterhead.address, x, textY, width);
    const telefonos = [doctor.phone, letterhead.secondaryPhone].filter(Boolean).join(', ');
    if (telefonos) textY = linea(doc, `Tlf: ${telefonos}`, x, textY, width);
    const ids = [letterhead.rif && `RIF ${letterhead.rif}`, letterhead.mpps && `MPPS ${letterhead.mpps}`, letterhead.cm && `CM ${letterhead.cm}`]
        .filter(Boolean).join(' / ');
    if (ids) textY = linea(doc, ids, x, textY, width);
    return textY + 4;
}

/** Línea en blanco para firma/sello + nombre y credenciales del médico debajo, como en los PDF originales. */
function drawSignatureBlock(doc, doctor, x, y, width) {
    const letterhead = doctor.letterhead || {};
    doc.moveTo(x, y).lineTo(x + width, y).stroke();
    doc.fontSize(9).font('Helvetica-Bold').text(`Dra. ${doctor.firstName} ${doctor.lastName}`, x, y + 4, { width, align: 'center' });
    const cred = [letterhead.rif && `C.I ${letterhead.rif}`, letterhead.mpps && `MPPS ${letterhead.mpps}`, letterhead.cm && `CM ${letterhead.cm}`]
        .filter(Boolean).join(' / ');
    if (cred) doc.font('Helvetica').text(cred, x, y + 16, { width, align: 'center' });
}

function formatearFecha(fecha) {
    const meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
    const d = fecha ? new Date(fecha) : new Date();
    return `${d.getUTCDate()} de ${meses[d.getUTCMonth()]} de ${d.getUTCFullYear()}`;
}

module.exports = { drawLetterhead, drawSignatureBlock, formatearFecha };
