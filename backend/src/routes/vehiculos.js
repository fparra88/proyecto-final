const { Router } = require('express');
const ctrl = require('../controllers/vehiculo');
const { auth, requireRole } = require('../middleware/auth');
const { validate, validateId } = require('../middleware/validate');

const router = Router();

const esquema = validate({
  cliente_id: { type: 'integer', required: true, min: 1 },
  placa: { type: 'string', required: true, pattern: /^[A-Za-z0-9-]{5,10}$/, patternMsg: 'placa debe tener 5-10 caracteres alfanuméricos' },
  vin: { type: 'string', pattern: /^[A-HJ-NPR-Za-hj-npr-z0-9]{17}$/, patternMsg: 'vin debe tener 17 caracteres (sin I, O, Q)' },
  marca: { type: 'string', required: true, maxLength: 50 },
  modelo: { type: 'string', required: true, maxLength: 50 },
  anio: { type: 'integer', required: true, min: 1950, max: new Date().getFullYear() + 1 },
  color: { type: 'string', maxLength: 30 },
  kilometraje: { type: 'integer', min: 0 },
});

// La placa y el VIN se guardan en mayúsculas para que la unicidad no dependa del formato.
const normalizar = (req, _res, next) => {
  for (const c of ['placa', 'vin']) {
    if (typeof req.body[c] === 'string') req.body[c] = req.body[c].toUpperCase();
  }
  if (req.body.kilometraje == null) req.body.kilometraje = 0;
  next();
};

router.get('/', ctrl.listar);
router.get('/:id', validateId, ctrl.obtener);
router.post('/', auth, esquema, normalizar, ctrl.crear);
router.put('/:id', auth, validateId, esquema, normalizar, ctrl.actualizar);
router.delete('/:id', auth, requireRole('admin'), validateId, ctrl.eliminar);

module.exports = router;
