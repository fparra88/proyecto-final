const jwt = require('jsonwebtoken');
const { jwt: jwtConfig } = require('../config/env');
const AppError = require('../utils/AppError');

function auth(req, _res, next) {
  const [esquema, token] = (req.headers.authorization || '').split(' ');
  if (esquema !== 'Bearer' || !token) {
    throw new AppError(401, 'Token requerido (Authorization: Bearer <token>)');
  }
  try {
    const { id, rol } = jwt.verify(token, jwtConfig.secret);
    req.user = { id, rol };
    next();
  } catch {
    throw new AppError(401, 'Token inválido o expirado');
  }
}

const requireRole = (...roles) => (req, _res, next) => {
  if (!roles.includes(req.user.rol)) {
    throw new AppError(403, 'No tienes permisos para esta operación');
  }
  next();
};

module.exports = { auth, requireRole };
