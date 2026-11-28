const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { corsOrigins } = require('./config/env');
const { auth } = require('./middleware/auth');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const app = express();

// Detrás del proxy de la nube (Render, Railway...) para que el rate limit vea la IP real.
app.set('trust proxy', 1);
app.use(helmet());
// El frontend se sirve desde el mismo origen; CORS solo se abre a orígenes configurados.
app.use(cors({ origin: corsOrigins.length ? corsOrigins : false }));
app.use(express.json({ limit: '100kb' }));

const limiteGeneral = rateLimit({ windowMs: 60_000, limit: 300, standardHeaders: true, legacyHeaders: false,
  message: { error: { message: 'Demasiadas solicitudes, intenta más tarde' } } });
// Freno a fuerza bruta sobre el login.
const limiteLogin = rateLimit({ windowMs: 15 * 60_000, limit: Number(process.env.LOGIN_RATE_LIMIT) || 10, standardHeaders: true, legacyHeaders: false,
  message: { error: { message: 'Demasiados intentos de inicio de sesión, intenta en 15 minutos' } } });

app.use('/api', limiteGeneral);
app.use('/api/auth/login', limiteLogin);

app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/clientes', auth, require('./routes/clientes'));
app.use('/api/vehiculos', auth, require('./routes/vehiculos'));
app.use('/api/servicios', auth, require('./routes/servicios'));
app.use('/api/vin', require('./routes/vin'));

app.use(express.static(path.join(__dirname, '..', '..', 'frontend')));

app.use(notFound);
app.use(errorHandler);

module.exports = app;
