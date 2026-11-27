/**
 * Corrige ultrasound_findings de las consultas importadas de MedDig (una sola vez):
 *  - Campos con decimales implícitos que se copiaron crudos (PESO-EST-FET 250000 -> 2500).
 *  - OV-DER-M3 tiene 3 decimales y se dividió entre 100 (290 -> 29).
 *  - DBP y CIR-ABD son códigos de TAB-GENE ("300 mm - 34.1 sem"), no medidas:
 *    DBP pasa a ser los mm (de DBP-MM) y CIR-ABD los mm + CIR-ABD-SEM.
 *  - EMBARAZOS es el enlace a la ficha de embarazo, no un dato del eco: se quita.
 * Solo toca consultas con legacy_record_id (las creadas en NexusDoc ya están bien).
 *
 * Uso: node -r dotenv/config scripts/fix-legacy-ultrasound-scale.js <TAB-GENE 2021> <TAB-GENE 2019> [--aplicar]
 * Sin --aplicar solo muestra el diff. Con --aplicar guarda antes un respaldo en
 * scripts/backups/ y se niega a correr dos veces (las divisiones no son idempotentes).
 */
const fs = require('fs');
const path = require('path');
const { abrir } = require('../../data/scripts/analisis/tabla');
const sequelize = require('../libs/sequelize');

const DIV100 = ['PESO-EST-FET', 'CIR-CEF-MAN', 'PLAC-ESP', 'OG-NIV-LIQ-AMN', 'SAC-GES-DIM-SEM', 'LCR-DIM-SEM'];
const ERA_2019 = 1000000;
const BACKUP = path.join(__dirname, 'backups', 'ultrasound-scale-before.json');

function catalogo(ruta) {
    const m = new Map();
    for (const r of abrir(ruta).registros()) if (r.CODIGO) m.set(r.CODIGO, r.NOMBRE);
    return m;
}

const num = (s) => Number(String(s).replace(',', '.'));
const redondo = (n) => Math.round(n * 100) / 100;

/** "300 mm - 34.1 sem" | "80 mm" | "262" -> { mm, sem } */
function medida(nombre) {
    const m = String(nombre || '').match(/^\s*(\d+(?:[.,]\d+)?)\s*(?:mm)?\s*(?:-\s*(\d+(?:[.,]\d+)?)\s*sem)?/i);
    return m ? { mm: num(m[1]), sem: m[2] ? num(m[2]) : undefined } : null;
}

function corregir(eco, tab) {
    const out = { ...eco };
    for (const k of DIV100) if (typeof out[k] === 'number') out[k] = redondo(out[k] / 100);
    if (typeof out['OV-DER-M3'] === 'number') out['OV-DER-M3'] = redondo(out['OV-DER-M3'] / 10);
    if (typeof out.DBP === 'number') {
        const cat = medida(tab.get(out.DBP));
        const mm = out['DBP-MM'] ?? cat?.mm;
        if (mm === undefined) delete out.DBP; else out.DBP = mm;
        if (cat?.sem !== undefined) out['DBP-SEM'] = cat.sem;
    }
    delete out['DBP-MM'];
    if (typeof out['CIR-ABD'] === 'number') {
        const cat = medida(tab.get(out['CIR-ABD']));
        if (!cat) delete out['CIR-ABD'];
        else { out['CIR-ABD'] = cat.mm; if (cat.sem !== undefined) out['CIR-ABD-SEM'] = cat.sem; }
    }
    delete out.EMBARAZOS;
    return out;
}

async function main() {
    const [tab2021, tab2019] = process.argv.slice(2).filter((a) => !a.startsWith('--')).map(catalogo);
    const aplicar = process.argv.includes('--aplicar');
    if (!tab2021 || !tab2019) throw new Error('Uso: fix-legacy-ultrasound-scale.js <TAB-GENE 2021> <TAB-GENE 2019> [--aplicar]');
    if (aplicar && fs.existsSync(BACKUP)) throw new Error(`Ya se aplicó (existe ${BACKUP}). No se corre dos veces.`);

    const rows = await sequelize.query(
        `SELECT id, legacy_record_id, ultrasound_findings FROM clinical_records
         WHERE legacy_record_id IS NOT NULL AND ultrasound_findings IS NOT NULL AND ultrasound_findings::text <> '{}'`,
        { type: sequelize.QueryTypes.SELECT },
    );
    const cambios = [];
    for (const r of rows) {
        const nuevo = corregir(r.ultrasound_findings, r.legacy_record_id >= ERA_2019 ? tab2019 : tab2021);
        if (JSON.stringify(nuevo) !== JSON.stringify(r.ultrasound_findings)) cambios.push({ ...r, nuevo });
    }
    console.log(`Consultas con eco: ${rows.length}. A corregir: ${cambios.length}.`);
    for (const c of cambios.filter((x) => [4903, 7615, 7704].includes(x.legacy_record_id))) {
        console.log(`\n#${c.legacy_record_id}\nantes: ${JSON.stringify(c.ultrasound_findings)}\ndespués: ${JSON.stringify(c.nuevo)}`);
    }
    if (!aplicar) { console.log('\nEnsayo en seco. Agregar --aplicar para guardar.'); return; }

    fs.mkdirSync(path.dirname(BACKUP), { recursive: true });
    fs.writeFileSync(BACKUP, JSON.stringify(cambios.map(({ id, ultrasound_findings: u }) => ({ id, u }))));
    await sequelize.transaction(async (transaction) => {
        for (const c of cambios) {
            await sequelize.query('UPDATE clinical_records SET ultrasound_findings = :u WHERE id = :id',
                { replacements: { u: JSON.stringify(c.nuevo), id: c.id }, transaction });
        }
    });
    console.log(`Aplicado: ${cambios.length} consultas. Respaldo en ${BACKUP}`);
}

if (require.main === module) {
    main().then(() => sequelize.close()).catch((e) => { console.error(e.message); process.exit(1); });
}

module.exports = { corregir, medida };
