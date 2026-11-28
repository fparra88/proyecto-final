const pool = require('../config/db');

const PUBLICOS = 'id, nombre, email, rol, created_at';

module.exports = {
  async buscarPorEmail(email) {
    const { rows } = await pool.query('SELECT * FROM usuarios WHERE email = $1', [email.toLowerCase()]);
    return rows[0];
  },

  async buscarPorId(id) {
    const { rows } = await pool.query(`SELECT ${PUBLICOS} FROM usuarios WHERE id = $1`, [id]);
    return rows[0];
  },

  async listar() {
    const { rows } = await pool.query(`SELECT ${PUBLICOS} FROM usuarios ORDER BY id`);
    return rows;
  },

  async crear({ nombre, email, passwordHash, rol }) {
    const { rows } = await pool.query(
      `INSERT INTO usuarios (nombre, email, password_hash, rol) VALUES ($1, $2, $3, $4) RETURNING ${PUBLICOS}`,
      [nombre, email.toLowerCase(), passwordHash, rol],
    );
    return rows[0];
  },
};
