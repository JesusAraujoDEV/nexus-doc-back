const express = require('express');

const validatorHandler = require('../middlewares/validator_handler');
const { authenticateJwt, authenticatePdf, checkRoles } = require('../middlewares/auth_handler');
const {
  createClinicalRecordSchema,
  getClinicalRecordsByPatientSchema,
  updateClinicalRecordSchema,
  getClinicalRecordSchema,
  ultrasoundSuggestionsSchema,
  medicationSuggestionsSchema,
  getCalendarRangeSchema,
  getUpcomingRangeSchema,
} = require('../schemas/clinical_record_schema');
const { pdfQuerySchema } = require('../schemas/pdf_query_schema');
const ClinicalRecordController = require('../controllers/clinical_record_controller');
const ClinicalRecordSuggestionsController = require('../controllers/clinical_record_suggestions_controller');

const router = express.Router();
const controller = new ClinicalRecordController();
const suggestionsController = new ClinicalRecordSuggestionsController();

router.get(
  '/suggestions/ultrasound',
  authenticateJwt,
  checkRoles('DOCTOR'),
  validatorHandler(ultrasoundSuggestionsSchema, 'query'),
  (req, res, next) => suggestionsController.ultrasoundFieldValues(req, res, next)
);

router.get(
  '/suggestions/general-ultrasound',
  authenticateJwt,
  checkRoles('DOCTOR'),
  validatorHandler(ultrasoundSuggestionsSchema, 'query'),
  (req, res, next) => suggestionsController.generalUltrasoundFieldValues(req, res, next)
);

router.get(
  '/suggestions/medications',
  authenticateJwt,
  checkRoles('DOCTOR'),
  validatorHandler(medicationSuggestionsSchema, 'query'),
  (req, res, next) => suggestionsController.medications(req, res, next)
);

router.get(
  '/calendar',
  authenticateJwt,
  checkRoles('DOCTOR'),
  validatorHandler(getCalendarRangeSchema, 'query'),
  (req, res, next) => controller.calendar(req, res, next)
);

router.get(
  '/upcoming',
  authenticateJwt,
  checkRoles('DOCTOR'),
  validatorHandler(getUpcomingRangeSchema, 'query'),
  (req, res, next) => controller.upcoming(req, res, next)
);

router.post(
  '/',
  authenticateJwt,
  checkRoles('DOCTOR'),
  validatorHandler(createClinicalRecordSchema, 'body'),
  (req, res, next) => controller.create(req, res, next)
);

router.get(
  '/patient/:patientId',
  authenticateJwt,
  checkRoles('DOCTOR'),
  validatorHandler(getClinicalRecordsByPatientSchema, 'params'),
  (req, res, next) => controller.listByPatient(req, res, next)
);

router.patch(
  '/:id',
  authenticateJwt,
  checkRoles('DOCTOR'),
  validatorHandler(getClinicalRecordSchema, 'params'),
  validatorHandler(updateClinicalRecordSchema, 'body'),
  (req, res, next) => controller.update(req, res, next)
);

router.delete(
  '/:id',
  authenticateJwt,
  checkRoles('DOCTOR'),
  validatorHandler(getClinicalRecordSchema, 'params'),
  (req, res, next) => controller.remove(req, res, next)
);

router.get(
  '/:id/prescription-pdf',
  authenticatePdf,
  checkRoles('DOCTOR'),
  validatorHandler(getClinicalRecordSchema, 'params'),
  validatorHandler(pdfQuerySchema, 'query'),
  (req, res, next) => controller.prescriptionPdf(req, res, next)
);

router.get(
  '/:id/ultrasound-pdf',
  authenticatePdf,
  checkRoles('DOCTOR'),
  validatorHandler(getClinicalRecordSchema, 'params'),
  validatorHandler(pdfQuerySchema, 'query'),
  (req, res, next) => controller.ultrasoundPdf(req, res, next)
);

router.get(
  '/:id/general-ultrasound-pdf',
  authenticatePdf,
  checkRoles('DOCTOR'),
  validatorHandler(getClinicalRecordSchema, 'params'),
  validatorHandler(pdfQuerySchema, 'query'),
  (req, res, next) => controller.generalUltrasoundPdf(req, res, next)
);

router.get(
  '/:id/lab-exam-pdf',
  authenticatePdf,
  checkRoles('DOCTOR'),
  validatorHandler(getClinicalRecordSchema, 'params'),
  validatorHandler(pdfQuerySchema, 'query'),
  (req, res, next) => controller.labExamPdf(req, res, next)
);

router.get(
  '/trash',
  authenticateJwt,
  checkRoles('DOCTOR'),
  (req, res, next) => controller.trash(req, res, next)
);

router.post(
  '/:id/restore',
  authenticateJwt,
  checkRoles('DOCTOR'),
  validatorHandler(getClinicalRecordSchema, 'params'),
  (req, res, next) => controller.restore(req, res, next)
);

// Bare GET '/:id' va al final: registrado antes shadowearía '/trash' y '/suggestions/*'.
router.get(
  '/:id',
  authenticateJwt,
  checkRoles('DOCTOR'),
  validatorHandler(getClinicalRecordSchema, 'params'),
  (req, res, next) => controller.getById(req, res, next)
);

module.exports = router;
