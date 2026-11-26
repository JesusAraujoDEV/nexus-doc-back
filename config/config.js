require('dotenv').config();

const DEFAULT_REMINDER_HOUR = 20;

function parseReminderHour(raw) {
  if (raw === undefined || raw === null || raw === '') return DEFAULT_REMINDER_HOUR;
  const parsed = Number.parseInt(raw, 10);
  if (Number.isNaN(parsed) || parsed < 0 || parsed > 23) return DEFAULT_REMINDER_HOUR;
  return parsed;
}

const config = {
  env: process.env.NODE_ENV || 'dev',
  port: process.env.PORT || 3000,
  isProd: process.env.NODE_ENV === 'production',
  db_url: process.env.DB_URL,
  jwtSecret: process.env.JWT_SECRET,
  clientUrl: process.env.CLIENT_URL,
  backendUrl: process.env.BACKEND_URL,
  // Google Drive (OAuth del administrador, scope drive.file). Carpeta privada.
  googleDrive: {
    clientId: process.env.GOOGLE_DRIVE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_DRIVE_CLIENT_SECRET,
    refreshToken: process.env.GOOGLE_DRIVE_REFRESH_TOKEN,
    folderId: process.env.GOOGLE_DRIVE_FOLDER_ID,
  },
  // Token largo y aleatorio que usa la laptop de la doctora para /api/legacy-sync.
  legacySyncToken: process.env.LEGACY_SYNC_TOKEN,
  // Recordatorios automáticos por WhatsApp (Evolution API v2). Apagado por defecto.
  whatsappReminders: {
    enabled: process.env.WHATSAPP_REMINDERS_ENABLED === 'true',
    evolutionUrl: (process.env.EVOLUTION_URL || '').replace(/\/+$/, ''),
    evolutionApiKey: process.env.EVOLUTION_API_KEY || '',
    evolutionInstance: process.env.EVOLUTION_INSTANCE || '',
    reminderHour: parseReminderHour(process.env.WHATSAPP_REMINDER_HOUR),
  },
  corsWhitelist: process.env.CORS_WHITELIST
    ? process.env.CORS_WHITELIST.split(',')
    : ['http://localhost:3000'],
};

module.exports = { config };
