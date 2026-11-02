const crearControlador = require('./crud');
const Cliente = require('../models/cliente');
const Vehiculo = require('../models/vehiculo');
const AppError = require('../utils/AppError');

module.exports = {
  ...crearControlador(Cliente, 'Cliente'),

  vehiculos: async (req, res) => {
    if (!(await Cliente.obtener(req.params.id))) throw new AppError(404, 'Cliente no encontrado');
    res.json(await Vehiculo.listar({ cliente_id: req.params.id }));
  },
};
