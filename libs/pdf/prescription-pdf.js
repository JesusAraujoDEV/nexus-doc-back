const PDFDocument = require('pdfkit');
const { drawLetterhead, drawSignatureBlock, formatearFecha } = require('./letterhead');

// A4 horizontal (842x595): dos columnas lado a lado con una línea de corte en el medio.
const COL_WIDTH = 361;
const COL_X = [40, 441];
const CUT_X = 421;
const TOP = 30;

/** Una columna del récipe (se dibuja dos veces: "R.p." para farmacia, "Indicaciones" para la paciente). */
function drawColumn(doc, { titulo, doctor, patient, record, fecha, x, conPosologia }) {
    let y = drawLetterhead(doc, doctor, x, TOP, COL_WIDTH);
    doc.fontSize(11).font('Helvetica-BoldOblique').text(`${titulo}:`, x, y);
    y += 20;

    doc.fontSize(8).font('Helvetica');
    doc.text(`Fecha de emisión: ${formatearFecha(fecha || record.visitDate)}`, x, y, { width: COL_WIDTH });
    y += 22;

    doc.font('Helvetica').fontSize(9);
    for (const item of record.recipeItems || []) {
        doc.font('Helvetica-Bold').text(`- (${item.nombre || 'Indicación'})`, x, y, { width: COL_WIDTH });
        y += 12;
        // R.p. (lo que va a la farmacia) lleva solo el nombre; la posología va en Indicaciones.
        if (conPosologia && item.posologia) {
            doc.font('Helvetica').text(item.posologia, x, y, { width: COL_WIDTH });
            y += doc.heightOfString(item.posologia, { width: COL_WIDTH }) + 4;
        } else {
            y += 4;
        }
    }

    // Espacio en blanco para firma/sello a mano antes del pie con los datos de la paciente.
    drawSignatureBlock(doc, doctor, x + 60, 500, COL_WIDTH - 120);

    const pieY = 535;
    doc.fontSize(9).font('Helvetica-Bold').text(`Paciente: ${patient.firstName} ${patient.lastName}`, x, pieY, { width: COL_WIDTH });
    doc.font('Helvetica').text(`C.I ${patient.cedula || 's/d'}`, x, pieY + 12, { width: COL_WIDTH });
    if (patient.birthDate) doc.text(`Fecha de Nacimiento: ${patient.birthDate}`, x, pieY + 24, { width: COL_WIDTH });
}

/** Genera el PDF del récipe/indicaciones de una consulta. Devuelve un Buffer. */
function buildPrescriptionPdf({ doctor, patient, record, fecha }) {
    return new Promise((resolve, reject) => {
        const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 0 });
        const chunks = [];
        doc.on('data', (c) => chunks.push(c));
        doc.on('end', () => resolve(Buffer.concat(chunks)));
        doc.on('error', reject);

        doc.save().dash(4, { space: 4 }).moveTo(CUT_X, 20).lineTo(CUT_X, 575).stroke('#bbbbbb').restore();
        drawColumn(doc, { titulo: 'R.p.', doctor, patient, record, fecha, x: COL_X[0], conPosologia: false });
        drawColumn(doc, { titulo: 'Indicaciones', doctor, patient, record, fecha, x: COL_X[1], conPosologia: true });

        doc.end();
    });
}

module.exports = { buildPrescriptionPdf };
