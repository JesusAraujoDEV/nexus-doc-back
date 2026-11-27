const sequelize = require('../libs/sequelize');
const OwnershipService = require('./ownership_service');
const GeneralUltrasoundService = require('./general_ultrasound_service');
const LabExamOrderService = require('./lab_exam_order_service');
const { buildPrescriptionPdf } = require('../libs/pdf/prescription-pdf');
const { buildUltrasoundPdf } = require('../libs/pdf/ultrasound-pdf');
const { buildGeneralUltrasoundPdf } = require('../libs/pdf/general-ultrasound-pdf');
const { buildLabExamPdf } = require('../libs/pdf/lab-exam-pdf');
const { pdfFilename } = require('../libs/pdf/pdf-filename');

const { models } = sequelize;
const ownership = new OwnershipService();
const generalUltrasoundService = new GeneralUltrasoundService();
const labExamOrderService = new LabExamOrderService();

const PATIENT_AND_DOCTOR = [
  { model: models.Patient, as: 'patient' },
  { model: models.Doctor, as: 'doctor' },
];

/** PDFs imprimibles de una consulta. Todos exigen que la consulta sea del doctor autenticado. */
class ClinicalRecordPdfService {
  async recordWithParties(id, userId) {
    return ownership.record(id, userId, { include: PATIENT_AND_DOCTOR });
  }

  /** Devuelve `{ pdf, filename }`; el nombre usa la fecha impresa o la de la consulta. */
  async named(tipo, record, pdf, fecha) {
    return { pdf: await pdf, filename: pdfFilename(tipo, record.patient, fecha || record.visitDate) };
  }

  async prescription(id, userId, fecha) {
    const record = await this.recordWithParties(id, userId);
    return this.named('recipe', record, buildPrescriptionPdf({ doctor: record.doctor, patient: record.patient, record, fecha }), fecha);
  }

  async ultrasound(id, userId, fecha) {
    const record = await ownership.record(id, userId, { include: [...PATIENT_AND_DOCTOR, { model: models.Pregnancy, as: 'pregnancy' }] });
    return this.named('ecografia', record, buildUltrasoundPdf({ doctor: record.doctor, patient: record.patient, record, fecha }), fecha);
  }

  async generalUltrasound(id, userId, fecha) {
    const record = await this.recordWithParties(id, userId);
    const generalUltrasounds = await generalUltrasoundService.findByRecord(id, userId);
    return this.named('ecografia', record, buildGeneralUltrasoundPdf({ doctor: record.doctor, patient: record.patient, record, generalUltrasounds, fecha }), fecha);
  }

  async labExam(id, userId, fecha) {
    const record = await this.recordWithParties(id, userId);
    const orders = await labExamOrderService.findByRecord(id, userId);
    return this.named('examenes', record, buildLabExamPdf({ doctor: record.doctor, patient: record.patient, record, orders, fecha }), fecha);
  }
}

module.exports = ClinicalRecordPdfService;
