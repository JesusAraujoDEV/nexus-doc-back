/**
 * Importa pacientes extraídos de MedDig/VRunner (nexusdoc/data/output) a producción.
 * Usa el mismo mapeo que sync-legacy-history.js (legacy-import-helpers): cédula,
 * teléfono, fecha de nacimiento, historia, sexo, dirección y antecedentes.
 *
 * Antes este script solo grababa nombre y dirección: las 87 pacientes de la
 * carga del 2026-10-16 quedaron sin cédula ni teléfono (corregido con
 * fill-legacy-patient-contact.js).
 *
 * Solo inserta pacientes cuyo legacy_record_id no existe todavía. Si la cédula ya
 * existe en una paciente creada en NexusDoc, la enlaza en vez de duplicarla.
 *
 * Uso: node -r dotenv/config scripts/import-legacy-patients.js <ruta-json-pacientes> <doctorId> [--apply]
 */
const fs = require('fs');
const { Sequelize } = require('sequelize');
const { setupModels } = require('../db/models');
const { cedulasDuplicadas, cedulaUsable, buildPatientRow } = require('./legacy-import-helpers');

/**
 * Separa las pacientes que hay que crear de las que la doctora ya creó a mano en
 * NexusDoc con la misma cédula: a esas solo se les pone el legacy_record_id, para
 * que sus consultas de VRunner caigan en la misma ficha (sin duplicarla).
 */
async function planificar(models, pacientes, doctorId) {
    const existentes = await models.Patient.findAll({ attributes: ['id', 'legacyRecordId', 'cedula'], paranoid: false, raw: true });
    const yaCargados = new Set(existentes.map((p) => p.legacyRecordId).filter((v) => v !== null));
    const porCedula = new Map(existentes.filter((p) => p.cedula).map((p) => [p.cedula, p]));
    const dup = cedulasDuplicadas(pacientes);
    const rows = [];
    const adoptar = [];
    for (const p of pacientes.filter((x) => !yaCargados.has(x.id))) {
        const ced = cedulaUsable(p, dup);
        const existente = ced ? porCedula.get(ced) : null;
        if (existente && existente.legacyRecordId === null) adoptar.push({ id: existente.id, legacy: p.id });
        else rows.push(buildPatientRow(p, doctorId, p.id, ced && !existente ? ced : null));
    }
    return { rows, adoptar };
}

async function main() {
    const [, , jsonPath, doctorId] = process.argv;
    const apply = process.argv.includes('--apply');
    if (!jsonPath || !doctorId) {
        console.error('Uso: node scripts/import-legacy-patients.js <ruta-json> <doctorId> [--apply]');
        process.exit(1);
    }

    const pacientes = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
    const sequelize = new Sequelize(process.env.DB_URL, { dialect: 'postgres', logging: false });
    setupModels(sequelize);
    const { models } = sequelize;

    const { rows, adoptar } = await planificar(models, pacientes, doctorId);
    console.log(`Pacientes nuevos: ${rows.length} de ${pacientes.length}. Ya creadas en NexusDoc (se enlazan): ${adoptar.length}`);

    if (!apply) {
        console.log('Dry-run. Nada escrito.');
        await sequelize.close();
        return;
    }
    for (const a of adoptar) await models.Patient.update({ legacyRecordId: a.legacy }, { where: { id: a.id, legacyRecordId: null } });
    const result = await models.Patient.bulkCreate(rows, { validate: true });
    console.log('Pacientes importados:', result.length);
    await sequelize.close();
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
