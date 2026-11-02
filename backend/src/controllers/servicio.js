const Servicio = require('../models/servicio');
const AppError = require('../utils/AppError');

const noEncontrado = () => new AppError(404, 'Servicio no encontrado');

exports.listar = async (req, res) => res.json(await Servicio.listar(req.query));

exports.obtener = async (req, res) => {
  const servicio = await Servicio.obtener(req.params.id);
  if (!servicio) throw noEncontrado();
  res.json(servicio);
};

exports.crear = async (req, res) => res.status(201).json(await Servicio.crear(req.body, req.user.id));

exports.actualizar = async (req, res) => {
  const servicio = await Servicio.actualizar(req.params.id, req.body);
  if (!servicio) throw noEncontrado();
  res.json(servicio);
};

exports.eliminar = async (req, res) => {
  if (!(await Servicio.eliminar(req.params.id))) throw noEncontrado();
  res.status(204).end();
};

exports.cambiarEstado = async (req, res) => {
  const { estado, nota } = req.body;
  const resultado = await Servicio.cambiarEstado(req.params.id, estado, nota, req.user.id);
  if (resultado.error === 'no_existe') throw noEncontrado();
  if (resultado.error === 'transicion') {
    throw new AppError(400, `No se puede pasar de '${resultado.actual}' a '${estado}'`, {
      permitidos: Servicio.TRANSICIONES[resultado.actual],
    });
  }
  res.json(resultado.servicio);
};

exports.historial = async (req, res) => {
  if (!(await Servicio.obtener(req.params.id))) throw noEncontrado();
  res.json(await Servicio.historial(req.params.id));
};
