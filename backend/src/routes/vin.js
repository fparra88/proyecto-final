const { Router } = require('express');
const { auth } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { decodificarVin } = require('../services/vin');

const router = Router();

router.get(
  '/:vin',
  auth,
  validate({
    vin: { type: 'string', required: true, pattern: /^[A-HJ-NPR-Za-hj-npr-z0-9]{17}$/, patternMsg: 'vin debe tener 17 caracteres (sin I, O, Q)' },
  }, 'params'),
  async (req, res) => res.json(await decodificarVin(req.params.vin.toUpperCase())),
);

module.exports = router;
