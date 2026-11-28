const { Router } = require('express');
const ctrl = require('../controllers/auth');
const { auth, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/validate');

const router = Router();

router.post(
  '/login',
  validate({
    email: { type: 'email', required: true },
    password: { type: 'string', required: true },
  }),
  ctrl.login,
);

// Solo un admin puede dar de alta usuarios del sistema.
router.post(
  '/register',
  auth,
  requireRole('admin'),
  validate({
    nombre: { type: 'string', required: true, minLength: 2, maxLength: 100 },
    email: { type: 'email', required: true, maxLength: 150 },
    password: { type: 'string', required: true, minLength: 8, maxLength: 72 },
    rol: { type: 'enum', values: ['admin', 'recepcionista'] },
  }),
  ctrl.register,
);

router.get('/usuarios', auth, requireRole('admin'), ctrl.listar);
router.get('/me', auth, ctrl.me);

module.exports = router;
