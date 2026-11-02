const { Router } = require('express');
const ctrl = require('../controllers/servicio');
const { ESTADOS } = require('../models/servicio');
const { auth, requireRole } = require('../middleware/auth');
const { validate, validateId } = require('../middleware/validate');

const router = Router();

const COMBUSTIBLE = ['vacio', '1/4', '1/2', '3/4', 'lleno'];

const camposEdicion = {
  descripcion: { type: 'string', required: true, minLength: 3 },
  kilometraje_ingreso: { type: 'integer', required: true, min: 0 },
  nivel_combustible: { type: 'enum', values: COMBUSTIBLE },
  observaciones: { type: 'string' },
};

const esquemaCrear = validate({
  vehiculo_id: { type: 'integer', required: true, min: 1 },
  ...camposEdicion,
});
const esquemaActualizar = validate(camposEdicion);
const esquemaEstado = validate({
  estado: { type: 'enum', required: true, values: ESTADOS },
  nota: { type: 'string', maxLength: 500 },
});

router.get('/', ctrl.listar);
router.get('/:id', validateId, ctrl.obtener);
router.get('/:id/historial', validateId, ctrl.historial);
router.post('/', auth, esquemaCrear, ctrl.crear);
router.put('/:id', auth, validateId, esquemaActualizar, ctrl.actualizar);
router.patch('/:id/estado', auth, validateId, esquemaEstado, ctrl.cambiarEstado);
router.delete('/:id', auth, requireRole('admin'), validateId, ctrl.eliminar);

module.exports = router;
