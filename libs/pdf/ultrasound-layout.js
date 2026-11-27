/**
 * Qué campos imprime cada tipo de ecografía y en qué columna, copiando el formulario
 * impreso de MedDig. Cada fila es [etiqueta, clave] o [etiqueta, (eco) => valor];
 * `null` deja un renglón en blanco (separador, como en el original).
 */
const { numero } = require('./ultrasound-format');

const mm = (clave) => (eco) => (eco[clave] === undefined ? undefined : `${numero(eco[clave])} mm.`);

const CIRC_ABD = (eco) => {
    const valor = numero(eco['CIR-ABD']);
    if (valor === undefined) return undefined;
    return eco['CIR-ABD-SEM'] ? `${valor} mm - ${numero(eco['CIR-ABD-SEM'])} sem` : valor;
};
const PESO = (eco) => {
    const peso = numero(eco['PESO-EST-FET']);
    if (peso === undefined) return undefined;
    return eco['PESO-EST-PORC'] !== undefined ? `${peso}   + ${numero(eco['PESO-EST-PORC'])}% gr` : `${peso} gr`;
};
const TALLA = (eco) => (eco['TALLA-EST-FET'] === undefined ? undefined : `${numero(eco['TALLA-EST-FET'], 2)}cm`);
const ILA = (eco) => (eco['OG-NIV-LIQ-AMN'] === undefined ? undefined : `${numero(eco['OG-NIV-LIQ-AMN'], 2)}mm`);

const OBSTETRICA = {
    subtitulo: 'TRIMESTRES 2 Y 3',
    izquierda: [
        ['Transductor', 'TIP-TRANS'], ['Presentación', 'PRESENT'], ['Situación', 'SITUAC'], ['Posición', 'POSIC'],
        ['Ventr. Cereb.', 'VENT-CER'], ['Cerebelo', 'CEREBELO'], ['Plexos Cor.', 'PLEX-COR'], ['Columna', 'COLUMNA'],
        ['Corazón', 'CORAZON'], null,
        ['Estómago', 'ESTOMAGO'], ['Intestino Gdo', 'INT-GR'], ['Riñones', 'RIÑONES'], ['Vejiga', 'VEJIGA'],
        ['Miembros Sup', 'MIEM-SUP'], ['Miembros Inf', 'MIEM-INF'], ['Placenta Gdo', 'PLAC-GR'],
        ['Localización', 'LOCALIZACION'], ['Espesor', 'PLAC-ESP'], ['Cordón Umbil.', 'CORD-UMB'], ['Sexo', 'SEXO'],
        ['Peso Aprox', PESO], ['Talla Aprox', TALLA], ['ILA', ILA],
    ],
    centro: [
        ['D.B.P', 'DBP'], ['D.O.F', 'DOF'], ['Circ. Cef.', 'CIR-CEF-MAN'], ['DT Cerebel', 'DTC'],
        ['D I. Orb. E', 'I-ORB-E'], ['D I Orb. I', 'I-ORB-I'], ['Circ. Abd.', CIRC_ABD], ['L. Humero', 'L-HUMER-VAL'],
        ['Fémur', 'FEMUR-VAL'], ['Tibia', 'TIBIA-VAL'], ['Cúbito', 'HULAR-CUB-VAL'], ['Peroné', 'HULAR-PER-VAL'],
        ['Radio', 'HULAR-RAD-VAL'], ['L. Sacro', 'L-SACRO'], ['N.O.Hmro', 'NO-HUM'], ['N.O.D.F', 'NODF'],
        ['N.O.P.T', 'NOPT'], null,
        ['EVA', 'EVA'], ['Mov. Fet', 'MOV-FET'], ['Mov. Resp', 'MOV-RESP'], ['Tono fetal', 'TONO-FET'],
        ['Liq. Amniot', 'LIQ-AMN'], ['Monitoreo', 'MONITOREO'], ['PBF - Total', (eco) => (eco.PBF === undefined ? undefined : `${eco.PBF} ptos.`)],
    ],
};

const UTERO = [
    ['Transductor', 'TIP-TRANS'], null,
    ['Útero', null],
    ['Posición', 'UTERO-POS'], ['Forma', 'UTERO-FOR'], ['Bordes', 'UTERO-BOR'], ['Miometrio', 'MIOMETRIO'],
    ['Long', mm('LONG-MIOM')], ['Transv', mm('LONG-TRANSV-MIOM')], ['Ant-Post', mm('LONG-ANT-POST-MIOM')],
];

const ovario = (lado) => (eco) => {
    const dims = ['M1', 'M2', 'M3'].map((n) => eco[`OV-${lado}-${n}`]);
    const partes = [eco[`OV-${lado}`]];
    if (dims.every((d) => d !== undefined)) partes.push(`${dims.map((d) => numero(d)).join(' x ')} mm.`);
    return partes.filter(Boolean).join('\n') || undefined;
};
const ANEXOS = [['Ovario D.', ovario('DER')], ['Ovario I.', ovario('IZQ')], ['F.S. Douglas', 'FS-DOUGLAS']];

const PRIMER_TRIMESTRE = {
    subtitulo: 'PRIMER TRIMESTRE',
    izquierda: UTERO,
    centro: [
        ['Saco Gest.', 'SAC-GES'], ['Saco (mm)', 'SAC-GES-DIM-MM'], ['Saco (sem)', 'SAC-GES-DIM-SEM'],
        ['Embrión', 'EMBRION'], ['Act. Card.', 'ACT-CARD'], ['Act. Motora', 'ACT-MOT'], ['L.C.R', 'LCR'],
        ['Placa Corial', 'PLACA-CORIONICA'], ['Localización', 'PLA-COR-LOC'], ['Saco Vitelino', 'SAC-VIT'], null,
        ...ANEXOS,
    ],
};

const GINECOLOGICA = {
    subtitulo: 'GINECOLÓGICA',
    izquierda: [...UTERO, null, ['Endometrio', null], ['Espesor', mm('ESP-END')], ['Caract.', 'ENDOMETRIO']],
    centro: ANEXOS,
};

const DOPPLER = [
    [['Corazón', 'DOP-CORAZON']], [['Septus', 'DOP-SEPTUS']], 'Ind. S/D:',
    [['Art. Uterina', 'DOP-ART-UT'], ['A.Umbilical', 'DOP-ART-UM']], [['A.Cerb.Med', 'DOP-ART-CER-MED']],
    [['Patrón Art.Pulm', 'DOP-PAT-ART-PULM']], [['Patrón Art.Umb', 'DOP-PAT-ART-UMB']], [['Ductus venoso', 'DOP-DUC-VEN']],
    [['Vaciamiento AV', 'DOP-VAC-AV']], [['Tricúspide', 'DOP-TRIC'], ['Mitral', 'DOP-MITR']], [['V.Cava Inf.', 'DOP-VEN-CAV-INF']],
    [['Gradiente Ductus Art.', 'DOP-GRAD-DUC-ART']], [['Indice Cerebro/Umbi', 'DOP-IND-CER-UMB']],
];

const FETALES = ['DBP', 'FEMUR-VAL', 'PRESENT', 'CIR-ABD', 'PESO-EST-FET', 'PLAC-GR', 'CIR-CEF-MAN'];
const EMBRIONARIOS = ['SAC-GES', 'LCR', 'EMBRION', 'SAC-VIT'];

/** Elige el formulario según qué se midió (MedDig usa uno distinto por trimestre/ginecológica). */
function layoutPara(eco) {
    if (FETALES.some((k) => eco[k] !== undefined)) return OBSTETRICA;
    if (EMBRIONARIOS.some((k) => eco[k] !== undefined)) return PRIMER_TRIMESTRE;
    return GINECOLOGICA;
}

function valorDe(eco, campo) {
    if (typeof campo === 'function') return campo(eco);
    if (!campo) return undefined;
    const v = eco[campo];
    return v === undefined || v === null || v === '' ? undefined : (typeof v === 'number' ? numero(v) : String(v));
}

module.exports = { layoutPara, valorDe, DOPPLER, OBSTETRICA, GINECOLOGICA };
