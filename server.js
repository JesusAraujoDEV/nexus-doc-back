require('dotenv').config();

const express = require('express');
const cors = require('cors');
const { config } = require('./config/config');

const routerApi = require('./routes');
const setupSwagger = require('./swagger');
const { logErrors, errorHandler, ormErrorHandler, boomErrorHandler } = require('./middlewares/error_handler');
const { startReminderScheduler } = require('./services/whatsapp/reminder_scheduler');

const app = express();
const port = config.port || 3000;

const whitelist = config.corsWhitelist;
const corsOptions = {
  // El front lee el nombre del PDF de este encabezado.
  exposedHeaders: ['Content-Disposition'],
  origin: (origin, callback) => {
    if (whitelist.includes(origin) || !origin) {
      callback(null, true);
    } else {
      callback(new Error('No permitido por CORS'));
    }
  },
};

// Detrás del proxy de Dokploy/Traefik: sin esto el rate limit ve la IP del
// proxy y bloquearía a todos juntos.
app.set('trust proxy', 1);
app.use(cors(corsOptions));
// /api/legacy-sync trae su propio parser con límite grande (paquete de la
// laptop); el resto queda con el límite por defecto de 100 KB.
const defaultJson = express.json();
app.use((req, res, next) => (req.path.startsWith('/api/legacy-sync') ? next() : defaultJson(req, res, next)));

require('./utils/auth');

app.get('/', (req, res) => {
  res.send('¡Bienvenido al Backend de NexusDoc!');
});

app.get('/api', (req, res) => {
  res.send('Estado de la API de NexusDoc: OK');
});

routerApi(app);
setupSwagger(app);

app.use(logErrors);
app.use(ormErrorHandler);
app.use(boomErrorHandler);
app.use(errorHandler);

app.listen(port, () => {
  console.log(`NODE_ENV: ${process.env.NODE_ENV}`);
  console.log(`config.isProd: ${config.isProd}`);
  // No loguear config.db_url: incluye la contraseña de la base.
  console.log(`Servidor escuchando en http://localhost:${port}`);
  if (config.whatsappReminders.enabled) {
    startReminderScheduler();
  }
});
