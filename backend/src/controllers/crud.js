const AppError = require('../utils/AppError');

// Controlador genérico: express 5 reenvía los errores de funciones async al errorHandler.
function crearControlador(modelo, nombre) {
  const noEncontrado = () => new AppError(404, `${nombre} no encontrado`);

  return {
    listar: async (req, res) => res.json(await modelo.listar(req.query)),

    obtener: async (req, res) => {
      const registro = await modelo.obtener(req.params.id);
      if (!registro) throw noEncontrado();
      res.json(registro);
    },

    crear: async (req, res) => res.status(201).json(await modelo.crear(req.body)),

    actualizar: async (req, res) => {
      const registro = await modelo.actualizar(req.params.id, req.body);
      if (!registro) throw noEncontrado();
      res.json(registro);
    },

    eliminar: async (req, res) => {
      if (!(await modelo.eliminar(req.params.id))) throw noEncontrado();
      res.status(204).end();
    },
  };
}

module.exports = crearControlador;
