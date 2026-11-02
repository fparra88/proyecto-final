const crearControlador = require('./crud');

module.exports = crearControlador(require('../models/vehiculo'), 'Vehículo');
