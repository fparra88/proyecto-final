const AppError = require('../utils/AppError');

// Reglas por campo: required, type (string|integer|number|email|enum),
// min/max (numéricos), minLength/maxLength, pattern, values (enum).
function revisarCampo(campo, valor, regla) {
  if (valor === undefined || valor === null || valor === '') {
    return regla.required ? `${campo} es obligatorio` : null;
  }

  switch (regla.type) {
    case 'integer':
      if (!Number.isInteger(valor)) return `${campo} debe ser un número entero`;
      break;
    case 'number':
      if (typeof valor !== 'number' || Number.isNaN(valor)) return `${campo} debe ser un número`;
      break;
    case 'email':
      if (typeof valor !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor)) {
        return `${campo} no es un correo válido`;
      }
      break;
    case 'enum':
      if (!regla.values.includes(valor)) return `${campo} debe ser uno de: ${regla.values.join(', ')}`;
      break;
    default:
      if (typeof valor !== 'string') return `${campo} debe ser texto`;
  }

  if (typeof valor === 'number') {
    if (regla.min !== undefined && valor < regla.min) return `${campo} debe ser >= ${regla.min}`;
    if (regla.max !== undefined && valor > regla.max) return `${campo} debe ser <= ${regla.max}`;
  }
  if (typeof valor === 'string') {
    if (regla.minLength && valor.trim().length < regla.minLength) {
      return `${campo} debe tener al menos ${regla.minLength} caracteres`;
    }
    if (regla.maxLength && valor.length > regla.maxLength) {
      return `${campo} debe tener máximo ${regla.maxLength} caracteres`;
    }
    if (regla.pattern && !regla.pattern.test(valor)) return regla.patternMsg || `${campo} tiene formato inválido`;
  }
  return null;
}

// validate(schema) revisa req.body; validate(schema, 'params') revisa req.params.
function validate(schema, origen = 'body') {
  return (req, _res, next) => {
    const datos = req[origen] || {};
    const errores = [];
    for (const [campo, regla] of Object.entries(schema)) {
      const error = revisarCampo(campo, datos[campo], regla);
      if (error) errores.push({ campo, mensaje: error });
    }
    if (errores.length) throw new AppError(400, 'Datos inválidos', errores);
    next();
  };
}

const validateId = validate({ id: { type: 'string', required: true, pattern: /^\d+$/, patternMsg: 'id debe ser numérico' } }, 'params');

module.exports = { validate, validateId };
