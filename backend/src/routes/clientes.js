const { Router } = require('express');
const ctrl = require('../controllers/cliente');
const { auth, requireRole } = require('../middleware/auth');
const { validate, validateId } = require('../middleware/validate');

const router = Router();

const esquema = validate({
  nombre: { type: 'string', required: true, minLength: 2, maxLength: 120 },
  telefono: { type: 'string', required: true, pattern: /^[0-9+\-\s()]{7,20}$/, patternMsg: 'telefono debe tener entre 7 y 20 dígitos' },
  email: { type: 'email', maxLength: 150 },
  direccion: { type: 'string', maxLength: 200 },
});

router.get('/', ctrl.listar);
router.get('/:id', validateId, ctrl.obtener);
router.get('/:id/vehiculos', validateId, ctrl.vehiculos);
router.post('/', auth, esquema, ctrl.crear);
router.put('/:id', auth, validateId, esquema, ctrl.actualizar);
router.delete('/:id', auth, requireRole('admin'), validateId, ctrl.eliminar);

module.exports = router;
