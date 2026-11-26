const { config } = require('../../config/config');
const { getCaracasTomorrow, isWithinReminderWindow } = require('./caracas_time');

const POLL_INTERVAL_MS = 5 * 60 * 1000;

function createDefaultService() {
  // Carga diferida para permitir probar el programador sin inicializar Sequelize.
  // eslint-disable-next-line global-require
  const WhatsappReminderService = require('./reminder_service');
  return new WhatsappReminderService();
}

function logSummary(summary) {
  const processed = summary.sent + summary.omitted + summary.failed;
  if (processed === 0) return;
  console.log(
    `[whatsapp-reminders] ${summary.date}: enviados=${summary.sent}, omitidos=${summary.omitted}, errores=${summary.failed} (ya registrados=${summary.alreadyProcessed})`,
  );
}

function startReminderScheduler(options = {}) {
  const reminderHour = options.reminderHour ?? config.whatsappReminders.reminderHour;
  const intervalMs = options.intervalMs ?? POLL_INTERVAL_MS;
  const getNow = options.getNow || (() => new Date());
  const service = options.service || createDefaultService();

  let isRunning = false;

  async function runTick() {
    if (isRunning) return null;
    const now = getNow();
    if (!isWithinReminderWindow(now, reminderHour)) return null;

    isRunning = true;
    try {
      const targetDate = getCaracasTomorrow(now);
      const summary = await service.sendPendingForDate(targetDate);
      logSummary(summary);
      return summary;
    } catch (err) {
      console.error('[whatsapp-reminders] Error ejecutando recordatorios:', err.message);
      return null;
    } finally {
      isRunning = false;
    }
  }

  console.log(
    `[whatsapp-reminders] Programador activo (ventana ${reminderHour}:00–22:00 hora de Caracas, revisión cada ${Math.round(intervalMs / 60000)} min)`,
  );

  // Revisión inmediata al arrancar para recuperar envíos pendientes si el servidor estuvo caído.
  void runTick();
  const timer = setInterval(() => { void runTick(); }, intervalMs);
  if (typeof timer.unref === 'function') timer.unref();

  return {
    runTick,
    stop: () => clearInterval(timer),
  };
}

module.exports = {
  POLL_INTERVAL_MS,
  startReminderScheduler,
};
