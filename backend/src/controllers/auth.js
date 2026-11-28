const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { jwt: jwtConfig } = require('../config/env');
const AppError = require('../utils/AppError');
const Usuario = require('../models/usuario');

// Hash de relleno: si el correo no existe se compara igual contra él, para que
// el tiempo de respuesta no revele qué correos están registrados.
const HASH_RELLENO = bcrypt.hashSync('relleno-no-valido', 10);

const firmar = (usuario) =>
  jwt.sign({ id: usuario.id, rol: usuario.rol }, jwtConfig.secret, { expiresIn: jwtConfig.expiresIn });

exports.login = async (req, res) => {
  const { email, password } = req.body;
  const usuario = await Usuario.buscarPorEmail(email);
  // Mismo mensaje para email inexistente o password incorrecto.
  const coincide = await bcrypt.compare(password, usuario?.password_hash ?? HASH_RELLENO);
  if (!usuario || !coincide) {
    throw new AppError(401, 'Credenciales inválidas');
  }
  res.json({
    token: firmar(usuario),
    usuario: { id: usuario.id, nombre: usuario.nombre, email: usuario.email, rol: usuario.rol },
  });
};

exports.register = async (req, res) => {
  const { nombre, email, password, rol = 'recepcionista' } = req.body;
  const passwordHash = await bcrypt.hash(password, 10);
  res.status(201).json(await Usuario.crear({ nombre, email, passwordHash, rol }));
};

exports.listar = async (_req, res) => res.json(await Usuario.listar());

exports.me = async (req, res) => {
  const usuario = await Usuario.buscarPorId(req.user.id);
  if (!usuario) throw new AppError(401, 'El usuario ya no existe');
  res.json(usuario);
};
