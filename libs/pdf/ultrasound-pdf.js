const PDFDocument = require('pdfkit');
const { drawLetterhead, drawSignatureBlock } = require('./letterhead');
const { fechaLarga, edadEnAnios, gestacion } = require('./ultrasound-format');
const { layoutPara, valorDe, DOPPLER, OBSTETRICA, GINECOLOGICA } = require('./ultrasound-layout');

// Copia del formulario "Exploración por Ultrasonidos" de MedDig: encabezado con
// "Tipo de Documento", fila Paciente | Antecedentes | Exámen físico, Exploración en
// dos columnas + Doppler en cajas, y abajo Otros Hallazgos, IDx y Observaciones.
const M = 30;
const W = 535;
const COLS = { a: M, b: M + 190, c: M + 360 };
const ROW = 11.5;

function titulo(doc, texto, x, y, width) {
    doc.fillColor('black').fontSize(11).font('Helvetica-Bold').text(texto, x, y, { width, lineBreak: false });
    doc.lineWidth(0.6).moveTo(x, y + 14).lineTo(x + width, y + 14).stroke();
    return y + 19;
}

function texto(doc, s, x, y, width, { bold = false, size = 8 } = {}) {
    doc.fontSize(size).font(bold ? 'Helvetica-Bold' : 'Helvetica').text(s, x, y, { width, height: ROW * 3, ellipsis: true });
    return y + Math.max(ROW, doc.heightOfString(s, { width }) + 1.5);
}

/** Columna de "Etiqueta:  valor" con la etiqueta en negrita a ancho fijo, como el original. */
function columna(doc, filas, eco, x, y, width, labelW) {
    for (const fila of filas) {
        if (!fila) { y += ROW * 0.6; continue; }
        const [etiqueta, campo] = fila;
        if (campo === null) { y = texto(doc, etiqueta, x, y, width, { bold: true, size: 8.5 }); continue; }
        const valor = valorDe(eco, campo);
        doc.fontSize(8).font('Helvetica-Bold').text(`${etiqueta}:`, x, y, { width: labelW, lineBreak: false });
        y = valor === undefined ? y + ROW : texto(doc, valor, x + labelW, y, width - labelW);
    }
    return y;
}

function encabezado(doc, doctor, layout, fecha) {
    const yLogo = drawLetterhead(doc, doctor, M, M, 250);
    const x = COLS.c - 20;
    const w = M + W - x;
    doc.fontSize(15).font('Helvetica-Bold').text('Tipo de Documento :.', x, M + 6, { width: w });
    doc.lineWidth(0.6).moveTo(x, M + 26).lineTo(x + w, M + 26).stroke();
    doc.fontSize(10).text('EXPLORACION POR ULTRASONIDOS', x + 4, M + 36, { width: w });
    doc.text(layout.subtitulo, x + 4, M + 50, { width: w });
    doc.text(`Fecha:  ${fechaLarga(fecha)}`, x + 4, M + 78, { width: w });
    return Math.max(yLogo, M + 100) + 8;
}

function paciente(doc, patient, { fum, embarazo }, fecha, y) {
    let yy = titulo(doc, 'Paciente', COLS.a, y, 180);
    const edad = edadEnAnios(patient.birthDate, fecha);
    yy = texto(doc, `${patient.firstName} ${patient.lastName}${edad !== null ? ` / ${edad} Años` : ''}`, COLS.a, yy, 180);
    yy = texto(doc, `C.I Nº  ${patient.cedula || 's/d'}`, COLS.a, yy, 180);
    const g = embarazo ? gestacion(fum, fecha) : null;
    if (fum) yy = texto(doc, `F.U.M        ${fechaLarga(fum)}`, COLS.a, yy, 180, { bold: true });
    if (g) {
        yy = texto(doc, `F.P. Parto:  Entre el: ${g.fppDesde} y ${g.fppHasta}`, COLS.a, yy + 2, 185, { bold: true });
        yy = texto(doc, `Edad Gest:  ${g.semanas} Semanas  y ${g.dias} dias`, COLS.a, yy + 2, 180, { bold: true });
    }
    return yy;
}

function antecedentes(doc, patient, y) {
    let yy = titulo(doc, 'Antecedentes Gin-Obst y Qx', COLS.b, y, 160);
    const g = patient.medicalBackground?.antecedentesGinecoObs || {};
    const n = (v) => (v === undefined || v === null ? 0 : v);
    for (const [l, v] of [['Nº Gest.', g.gestas], ['Nº Partos.', g.partos], ['Nº Cesárea.', g.cesareas], ['Nº Abortos.', g.abortos]]) {
        doc.fontSize(7.5).font('Helvetica').text(`${l} ${n(v)}`, COLS.b, yy, { width: 160 });
        yy += 9;
    }
    return yy;
}

function caja(doc, x, y, w, valor) {
    doc.lineWidth(0.6).rect(x, y - 3, w, 15).stroke();
    if (valor !== undefined) doc.fontSize(7).font('Helvetica').text(valor, x + 2, y, { width: w - 4, lineBreak: false, ellipsis: true });
}

function doppler(doc, eco, y) {
    const x = COLS.c;
    const w = M + W - x;
    y = titulo(doc, 'Doppler', x, y, w) + 3;
    for (const fila of DOPPLER) {
        if (typeof fila === 'string') { doc.fontSize(8.5).font('Helvetica-Bold').text(fila, x, y); y += 14; continue; }
        const ancho = w / fila.length;
        fila.forEach(([etiqueta, clave], i) => {
            const cx = x + i * ancho;
            const labelW = Math.min(doc.fontSize(7.5).widthOfString(etiqueta) + 4, ancho - 30);
            doc.font('Helvetica').text(etiqueta, cx, y, { width: labelW, lineBreak: false });
            caja(doc, cx + labelW, y, ancho - labelW - 4, valorDe(eco, clave));
        });
        y += 19;
    }
    return y;
}

function bloque(doc, nombre, contenido, y) {
    y = titulo(doc, nombre, M, y, W);
    if (contenido) y = texto(doc, contenido, M, y - 2, W);
    return y + 6;
}

/** Genera el informe de "Exploración por Ultrasonidos" de una consulta. Devuelve un Buffer. */
function buildUltrasoundPdf({ doctor, patient, record, fecha }) {
    return new Promise((resolve, reject) => {
        const doc = new PDFDocument({ size: 'A4', margin: 0 });
        const chunks = [];
        doc.on('data', (c) => chunks.push(c));
        doc.on('end', () => resolve(Buffer.concat(chunks)));
        doc.on('error', reject);

        const eco = record.ultrasoundFindings || {};
        const dia = fecha || record.visitDate;
        const layout = layoutPara(eco);
        let y = encabezado(doc, doctor, layout, dia);
        titulo(doc, 'Exámen físico', COLS.c, y, M + W - COLS.c);
        const fum = eco.FUM || record.pregnancy?.lmpDate;
        y = Math.max(paciente(doc, patient, { fum, embarazo: layout !== GINECOLOGICA }, dia, y), antecedentes(doc, patient, y)) + 12;

        const yTop = titulo(doc, 'Exploración', M, y, COLS.c - M - 15) + 4;
        const izq = columna(doc, layout.izquierda, eco, COLS.a, yTop, 185, 68);
        const centro = columna(doc, layout.centro, eco, COLS.b, yTop, 160, 72);
        const dop = layout === OBSTETRICA ? doppler(doc, eco, y) : bloqueLateral(doc, eco, y);
        y = Math.max(izq, centro, dop) + 10;

        if (layout === OBSTETRICA) y = bloque(doc, 'Otros Hallazgos y/o Doppler', eco['O-HALL-DOP'], y);
        y = bloque(doc, 'IDx:', impresion(record, eco), y);
        bloque(doc, 'Observaciones y Recomendaciones:', eco.OBS || eco['FS-OTROS'], y);

        drawSignatureBlock(doc, doctor, M + W - 250, 770, 220);
        doc.end();
    });
}

/** Impresión diagnóstica: la de MedDig (IDXS-X-C) manda; si no, la del eco o el diagnóstico. */
function impresion(record, eco) {
    const lista = record.diagnosticImpressions || [];
    return lista.length ? lista.join(', ') : (eco['IDX-FET-TXT'] || record.diagnosis || null);
}

/** En la ginecológica la tercera columna son los "Otros Hallazgos" (no hay Doppler fetal). */
function bloqueLateral(doc, eco, y) {
    const x = COLS.c;
    y = titulo(doc, 'Otros Hallazgos y/o Doppler', x, y, M + W - x) + 4;
    return eco['O-HALL-DOP'] ? texto(doc, eco['O-HALL-DOP'], x, y, M + W - x) : y;
}

module.exports = { buildUltrasoundPdf };
