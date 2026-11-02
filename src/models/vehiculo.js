const crearModelo = require('./crud');

module.exports = crearModelo(
  'vehiculos',
  ['cliente_id', 'placa', 'vin', 'marca', 'modelo', 'anio', 'color', 'kilometraje'],
  ['cliente_id'],
);
