const pool = require('../config/db');

// Flujo permitido del servicio: cada estado solo puede avanzar a los listados.
const TRANSICIONES = {
  recibido: ['diagnostico', 'cancelado'],
  diagnostico: ['en_reparacion', 'cancelado'],
  en_reparacion: ['listo', 'cancelado'],
  listo: ['entregado'],
  entregado: [],
  cancelado: [],
};

const ESTADOS = Object.keys(TRANSICIONES);

const SELECT = `
  SELECT s.*, v.placa, v.marca, v.modelo, c.id AS cliente_id, c.nombre AS cliente_nombre
  FROM servicios s
  JOIN vehiculos v ON v.id = s.vehiculo_id
  JOIN clientes c ON c.id = v.cliente_id`;

async function listar({ estado, vehiculo_id } = {}) {
  const condiciones = [];
  const params = [];
  if (estado) { params.push(estado); condiciones.push(`s.estado = $${params.length}`); }
  if (vehiculo_id) { params.push(vehiculo_id); condiciones.push(`s.vehiculo_id = $${params.length}`); }
  const where = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';
  const { rows } = await pool.query(`${SELECT} ${where} ORDER BY s.fecha_recepcion DESC`, params);
  return rows;
}

async function obtener(id) {
  const { rows } = await pool.query(`${SELECT} WHERE s.id = $1`, [id]);
  return rows[0];
}

// Recepción del vehículo: crea el servicio y el primer registro del historial.
async function crear(data, usuarioId) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `INSERT INTO servicios (vehiculo_id, descripcion, kilometraje_ingreso, nivel_combustible, observaciones)
       VALUES ($1, $2, $3, COALESCE($4, '1/2'), $5) RETURNING *`,
      [data.vehiculo_id, data.descripcion, data.kilometraje_ingreso, data.nivel_combustible ?? null, data.observaciones ?? null],
    );
    await client.query(
      "INSERT INTO servicio_historial (servicio_id, estado, nota, usuario_id) VALUES ($1, 'recibido', $2, $3)",
      [rows[0].id, 'Vehículo recibido', usuarioId],
    );
    await client.query('COMMIT');
    return rows[0];
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function actualizar(id, data) {
  const { rows } = await pool.query(
    `UPDATE servicios SET descripcion = $1, kilometraje_ingreso = $2,
            nivel_combustible = COALESCE($3, nivel_combustible), observaciones = $4
     WHERE id = $5 RETURNING *`,
    [data.descripcion, data.kilometraje_ingreso, data.nivel_combustible ?? null, data.observaciones ?? null, id],
  );
  return rows[0];
}

async function eliminar(id) {
  const { rowCount } = await pool.query('DELETE FROM servicios WHERE id = $1', [id]);
  return rowCount > 0;
}

// Devuelve { servicio } o { error: 'no_existe' | 'transicion', actual }.
async function cambiarEstado(id, estado, nota, usuarioId) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query('SELECT estado FROM servicios WHERE id = $1 FOR UPDATE', [id]);
    if (!rows[0]) {
      await client.query('ROLLBACK');
      return { error: 'no_existe' };
    }
    const actual = rows[0].estado;
    if (!TRANSICIONES[actual].includes(estado)) {
      await client.query('ROLLBACK');
      return { error: 'transicion', actual };
    }
    const { rows: [servicio] } = await client.query(
      `UPDATE servicios SET estado = $1::varchar,
              fecha_entrega = CASE WHEN $1::varchar = 'entregado' THEN now() ELSE fecha_entrega END
       WHERE id = $2 RETURNING *`,
      [estado, id],
    );
    await client.query(
      'INSERT INTO servicio_historial (servicio_id, estado, nota, usuario_id) VALUES ($1, $2, $3, $4)',
      [id, estado, nota ?? null, usuarioId],
    );
    await client.query('COMMIT');
    return { servicio };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function historial(id) {
  const { rows } = await pool.query(
    `SELECT h.id, h.estado, h.nota, h.fecha, u.nombre AS usuario
     FROM servicio_historial h LEFT JOIN usuarios u ON u.id = h.usuario_id
     WHERE h.servicio_id = $1 ORDER BY h.fecha, h.id`,
    [id],
  );
  return rows;
}

module.exports = { ESTADOS, TRANSICIONES, listar, obtener, crear, actualizar, eliminar, cambiarEstado, historial };
