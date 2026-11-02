const pool = require('../config/db');

// Modelo CRUD genérico. `campos` y `filtros` son listas fijas definidas en el
// código (nunca vienen del usuario), por eso es seguro interpolarlas en el SQL.
function crearModelo(tabla, campos, filtros = []) {
  const valores = (data) => campos.map((c) => data[c] ?? null);

  return {
    async listar(query = {}) {
      const activos = filtros.filter((f) => query[f] !== undefined);
      const where = activos.length ? `WHERE ${activos.map((f, i) => `${f} = $${i + 1}`).join(' AND ')}` : '';
      const { rows } = await pool.query(
        `SELECT * FROM ${tabla} ${where} ORDER BY id`,
        activos.map((f) => query[f]),
      );
      return rows;
    },

    async obtener(id) {
      const { rows } = await pool.query(`SELECT * FROM ${tabla} WHERE id = $1`, [id]);
      return rows[0];
    },

    async crear(data) {
      const params = campos.map((_, i) => `$${i + 1}`).join(', ');
      const { rows } = await pool.query(
        `INSERT INTO ${tabla} (${campos.join(', ')}) VALUES (${params}) RETURNING *`,
        valores(data),
      );
      return rows[0];
    },

    async actualizar(id, data) {
      const sets = campos.map((c, i) => `${c} = $${i + 1}`).join(', ');
      const { rows } = await pool.query(
        `UPDATE ${tabla} SET ${sets} WHERE id = $${campos.length + 1} RETURNING *`,
        [...valores(data), id],
      );
      return rows[0];
    },

    async eliminar(id) {
      const { rowCount } = await pool.query(`DELETE FROM ${tabla} WHERE id = $1`, [id]);
      return rowCount > 0;
    },
  };
}

module.exports = crearModelo;
