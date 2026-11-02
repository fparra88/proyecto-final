const crearModelo = require('./crud');

module.exports = crearModelo('clientes', ['nombre', 'telefono', 'email', 'direccion']);
