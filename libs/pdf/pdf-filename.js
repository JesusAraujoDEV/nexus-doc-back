/** Pasa a minúsculas, quita acentos y deja solo letras/números separados por guiones. */
function slug(texto) {
    return String(texto || '')
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

/** Nombre legible del PDF: `recipe-zuni-roque-2026-11-20.pdf`. */
function pdfFilename(tipo, patient, fecha) {
    const dia = (fecha ? new Date(fecha) : new Date()).toISOString().slice(0, 10);
    const nombre = patient ? `${patient.firstName} ${patient.lastName}` : '';
    return `${[slug(tipo), slug(nombre), dia].filter(Boolean).join('-')}.pdf`;
}

/** Envía el PDF con su nombre (inline: el navegador lo muestra, y al guardarlo usa ese nombre). */
function sendNamedPdf(res, { pdf, filename }) {
    res.type('application/pdf');
    res.set('Content-Disposition', `inline; filename="${filename}"`);
    res.send(pdf);
}

module.exports = { pdfFilename, sendNamedPdf };
