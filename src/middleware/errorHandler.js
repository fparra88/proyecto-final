const { nodeEnv } = require('../config/env');
const AppError = require('../utils/AppError');

function notFound(req, _res, next) {
  next(new AppError(404, `Ruta no encontrada: ${req.method} ${req.originalUrl}`));
}

// Traduce errores de PostgreSQL y de body-parser a respuestas HTTP.
function normalizar(err) {
  if (err instanceof AppError) return err;
  if (err.type === 'entity.parse.failed') return new AppError(400, 'JSON malformado');
  switch (err.code) {
    case '23505': return new AppError(409, 'Ya existe un registro con ese valor único', err.detail);
    case '23503': return new AppError(409, 'Operación rechazada: el registro está relacionado con otros datos o la referencia no existe', err.detail);
    case '23514':
    case '22P02': return new AppError(400, 'Dato con formato o valor inválido', err.detail);
    default: return null;
  }
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, _req, res, _next) {
  const conocido = normalizar(err);
  const status = conocido ? conocido.status : 500;
  if (!conocido) console.error(err);

  res.status(status).json({
    error: {
      message: conocido ? conocido.message : 'Error interno del servidor',
      ...(conocido?.details && { details: conocido.details }),
      ...(nodeEnv !== 'production' && !conocido && { stack: err.stack }),
    },
  });
}

module.exports = { notFound, errorHandler };
