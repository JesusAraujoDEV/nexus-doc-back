/**
 * Pruebas unitarias sin base de datos ni credenciales externas para los
 * recordatorios por WhatsApp.
 *
 * Uso: node scripts/check-whatsapp-reminders.js
 */
const assert = require('assert');
const {
  getCaracasToday,
  getCaracasTomorrow,
  isWithinReminderWindow,
  isValidDateOnly,
} = require('../services/whatsapp/caracas_time');
const { normalizeVenezuelanPhone, selectPatientPhone } = require('../services/whatsapp/phone');
const {
  formatFirstName,
  formatSpanishDate,
  formatSpanishTime,
  buildReminderMessage,
} = require('../services/whatsapp/reminder_template');
const {
  selectLatestClinicalRecordsForDate,
  mergeReminderCandidates,
} = require('../services/whatsapp/reminder_candidates');
const { sendTextMessage } = require('../services/whatsapp/evolution_client');
const { startReminderScheduler } = require('../services/whatsapp/reminder_scheduler');

function testValidPhones() {
  assert.strictEqual(normalizeVenezuelanPhone('0414-123.45.67'), '584141234567');
  assert.strictEqual(normalizeVenezuelanPhone('+58 (424) 765-4321'), '584247654321');
  assert.strictEqual(normalizeVenezuelanPhone('412 987 6543'), '584129876543');
  assert.strictEqual(normalizeVenezuelanPhone('+58 0416-111.22.33'), '584161112233');
  assert.strictEqual(normalizeVenezuelanPhone('0058 426 5556677'), '584265556677');
  assert.strictEqual(normalizeVenezuelanPhone('0422-1234567'), '584221234567');
  assert.strictEqual(normalizeVenezuelanPhone('584141234567'), '584141234567');
}

function testInvalidAndFallbackPhones() {
  const invalid = [
    '0241-823.45.67',
    '+58 212 555 1234',
    '+1 305 555 1234',
    '0414-12345',
    '0414-123456789',
    '0499-1234567',
    '',
    null,
  ];
  invalid.forEach((raw) => assert.strictEqual(normalizeVenezuelanPhone(raw), null));

  assert.strictEqual(
    selectPatientPhone({ phone: '0414-111.22.33', phoneSecondary: '0424-999.88.77' }),
    '584141112233',
  );
  assert.strictEqual(
    selectPatientPhone({ phone: '0241-8234567', phoneSecondary: '0424-999.88.77' }),
    '584249998877',
  );
  assert.strictEqual(
    selectPatientPhone({ phone: null, phoneSecondary: '+58 412 333 4455' }),
    '584123334455',
  );
  assert.strictEqual(
    selectPatientPhone({ phone: '0241-8234567', phoneSecondary: 'sin numero' }),
    null,
  );
}

function testReminderTemplate() {
  assert.strictEqual(formatFirstName('María Gabriela'), 'María');
  assert.strictEqual(formatFirstName('  MARÍA JOSÉ  '), 'María');
  assert.strictEqual(formatFirstName('ana'), 'Ana');
  assert.strictEqual(formatSpanishDate('2025-11-26'), 'miércoles 26 de noviembre');
  assert.strictEqual(formatSpanishDate('2026-01-05'), 'lunes 5 de enero');
  assert.strictEqual(formatSpanishTime('09:30:00'), '9:30 am');
  assert.strictEqual(formatSpanishTime('12:00:00'), '12:00 pm');
  assert.strictEqual(formatSpanishTime('14:15:00'), '2:15 pm');
  assert.strictEqual(formatSpanishTime('00:05:00'), '12:05 am');

  const withoutTime = buildReminderMessage({
    firstName: 'MARÍA GABRIELA',
    appointmentDate: '2025-11-26',
  });
  assert.strictEqual(
    withoutTime,
    'Hola, María 🌸 Te escribo de parte de la Dra. Rosana Arteaga para recordarte que mañana, miércoles 26 de noviembre, tienes tu consulta. ¡Te esperamos! Que tengas una feliz noche.',
  );

  const withTime = buildReminderMessage({
    firstName: 'María',
    appointmentDate: '2025-11-26',
    startTime: '09:30:00',
  });
  assert.strictEqual(
    withTime,
    'Hola, María 🌸 Te escribo de parte de la Dra. Rosana Arteaga para recordarte que mañana, miércoles 26 de noviembre a las 9:30 am, tienes tu consulta. ¡Te esperamos! Que tengas una feliz noche.',
  );
  assert.ok(buildReminderMessage({ firstName: '', appointmentDate: '2025-11-26' }).startsWith('Hola 🌸 '));
}

function testCaracasTime() {
  const afternoon = new Date('2026-11-25T19:00:00Z'); // 15:00 Caracas
  assert.strictEqual(getCaracasToday(afternoon), '2026-11-25');
  assert.strictEqual(getCaracasTomorrow(afternoon), '2026-11-26');
  assert.strictEqual(isWithinReminderWindow(afternoon, 20), false);

  // Caso crítico: 21:00 Caracas = 01:00 UTC del día siguiente.
  const caracas9pm = new Date('2026-11-26T01:00:00Z');
  assert.strictEqual(getCaracasToday(caracas9pm), '2026-11-25');
  assert.strictEqual(getCaracasTomorrow(caracas9pm), '2026-11-26');
  assert.strictEqual(isWithinReminderWindow(caracas9pm, 20), true);

  assert.strictEqual(isWithinReminderWindow(new Date('2026-11-26T00:00:00Z'), 20), true);
  assert.strictEqual(isWithinReminderWindow(new Date('2026-11-26T00:20:00Z'), 20), true);
  assert.strictEqual(isWithinReminderWindow(new Date('2026-11-26T01:59:59Z'), 20), true);
  assert.strictEqual(isWithinReminderWindow(new Date('2026-11-26T02:00:00Z'), 20), false);

  // Cambio de año a las 21:30 Caracas (01:30 UTC del 1 de enero) y año bisiesto.
  assert.strictEqual(getCaracasTomorrow(new Date('2027-01-01T01:30:00Z')), '2027-01-01');
  assert.strictEqual(getCaracasTomorrow(new Date('2024-02-29T00:30:00Z')), '2024-02-29');
  assert.strictEqual(isValidDateOnly('2026-11-26'), true);
  assert.strictEqual(isValidDateOnly('2026-02-30'), false);
}

function testLatestClinicalRecordFilter() {
  const targetDate = '2026-11-26';
  const latest = selectLatestClinicalRecordsForDate(
    [
      { id: 'r1', patientId: 'p1', visitDate: '2026-10-01', nextAppointmentDate: targetDate, createdAt: '2026-10-01T12:00:00Z' },
      { id: 'r2', patientId: 'p1', visitDate: '2026-11-01', nextAppointmentDate: '2026-12-15', createdAt: '2026-11-01T12:00:00Z' },
      { id: 'r3', patientId: 'p2', visitDate: '2026-10-15', nextAppointmentDate: targetDate, createdAt: '2026-10-15T12:00:00Z' },
      { id: 'r4', patientId: 'p3', visitDate: '2026-11-10', nextAppointmentDate: targetDate, createdAt: '2026-11-10T12:00:00Z' },
      { id: 'r5', patientId: 'p4', visitDate: '2026-11-12', nextAppointmentDate: targetDate, deletedAt: '2026-11-13T00:00:00Z' },
    ],
    targetDate,
  );
  assert.deepStrictEqual(latest.map((r) => r.patientId), ['p2', 'p3']);
}

function testSourceDeduplication() {
  const targetDate = '2026-11-26';
  const merged = mergeReminderCandidates(
    [
      { patientId: 'p3', firstName: 'María', lastName: 'Pérez', phone: '0414-1234567', appointmentDate: targetDate, startTime: '10:30:00' },
      { patientId: 'p5', firstName: 'Carmen', lastName: 'López', phone: '0424-7654321', appointmentDate: targetDate, startTime: '14:00:00' },
      { patientId: 'p5', firstName: 'Carmen', lastName: 'López', phone: '0424-7654321', appointmentDate: targetDate, startTime: '08:30:00' },
    ],
    [
      { patientId: 'p2', firstName: 'Ana', lastName: 'Gómez', phone: '0412-5554433', appointmentDate: targetDate },
      { patientId: 'p3', firstName: 'María', lastName: 'Pérez', phone: '0414-1234567', appointmentDate: targetDate },
    ],
  );

  assert.strictEqual(merged.length, 3);
  const byId = new Map(merged.map((item) => [item.patientId, item]));
  assert.strictEqual(byId.get('p3').source, 'both');
  assert.strictEqual(byId.get('p3').startTime, '10:30:00');
  assert.strictEqual(byId.get('p5').source, 'appointment');
  assert.strictEqual(byId.get('p5').startTime, '08:30:00');
  assert.strictEqual(byId.get('p2').source, 'clinical_record');
  assert.strictEqual(byId.get('p2').startTime, null);
}

async function testEvolutionClientAndScheduler() {
  const originalFetch = global.fetch;
  let captured = null;
  global.fetch = async (url, init) => {
    captured = { url, init };
    return { ok: true, status: 201, json: async () => ({ key: { id: 'msg-1' } }) };
  };
  try {
    await sendTextMessage(
      { number: '584141234567', text: 'Hola prueba' },
      { evolutionUrl: 'https://evo.test/', evolutionApiKey: 'secret', evolutionInstance: 'clinica' },
    );
  } finally {
    global.fetch = originalFetch;
  }

  assert.strictEqual(captured.url, 'https://evo.test/message/sendText/clinica');
  assert.strictEqual(captured.init.method, 'POST');
  assert.strictEqual(captured.init.headers.apikey, 'secret');
  assert.deepStrictEqual(JSON.parse(captured.init.body), { number: '584141234567', text: 'Hola prueba' });

  const calls = [];
  let fakeNow = new Date('2026-11-26T00:20:00Z'); // 20:20 Caracas
  const scheduler = startReminderScheduler({
    reminderHour: 20,
    intervalMs: 60000,
    getNow: () => fakeNow,
    service: {
      sendPendingForDate: async (date) => {
        calls.push(date);
        return { date, totalCandidates: 0, alreadyProcessed: 0, sent: 0, omitted: 0, failed: 0 };
      },
    },
  });
  await new Promise((r) => setImmediate(r));
  fakeNow = new Date('2026-11-26T02:05:00Z'); // 22:05 Caracas -> fuera de ventana
  await scheduler.runTick();
  scheduler.stop();
  assert.deepStrictEqual(calls, ['2026-11-26']);
}

async function main() {
  testValidPhones();
  testInvalidAndFallbackPhones();
  testReminderTemplate();
  testCaracasTime();
  testLatestClinicalRecordFilter();
  testSourceDeduplication();
  await testEvolutionClientAndScheduler();
  console.log('✓ Todas las pruebas de recordatorios por WhatsApp pasaron correctamente.');
}

main().catch((err) => {
  console.error('✗ Falló una prueba:', err);
  process.exit(1);
});
