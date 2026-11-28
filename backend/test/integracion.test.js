// Pruebas funcionales de extremo a extremo contra PostgreSQL REAL (base *_test).
// Requisitos: backend/.env con credenciales y la base `agencia_vehiculos_test` creada.
// Si la base no está disponible, las pruebas se omiten en vez de fallar.
require('dotenv').config({ quiet: true });
delete process.env.DATABASE_URL;
process.env.DB_NAME = process.env.TEST_DB_NAME || 'agencia_vehiculos_test';
process.env.LOGIN_RATE_LIMIT = '1000';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'secreto-de-pruebas';

const fs = require('fs');
const path = require('path');
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');

// Guardia: estas pruebas BORRAN los datos; jamás deben correr contra la base real.
assert.ok(process.env.DB_NAME.endsWith('_test'), `DB_NAME debe terminar en _test (es ${process.env.DB_NAME})`);

const pool = require('../src/config/db');
const app = require('../src/app');

let server;
let base;
let omitir = false;
const tokens = {};

const http = async (ruta, { method = 'GET', body, rol } = {}) => {
  const res = await fetch(base + ruta, {
    method,
    headers: { 'Content-Type': 'application/json', ...(rol && { Authorization: `Bearer ${tokens[rol]}` }) },
    body: body && JSON.stringify(body),
  });
  const texto = await res.text();
  return { status: res.status, body: texto ? JSON.parse(texto) : null };
};

const login = async (email, password) => (await http('/api/auth/login', { method: 'POST', body: { email, password } }));

before(async () => {
  try {
    await pool.query(fs.readFileSync(path.join(__dirname, '..', 'sql', 'schema.sql'), 'utf8'));
  } catch (err) {
    omitir = `BD de pruebas no disponible (${err.message})`;
    return;
  }
  await pool.query('TRUNCATE servicio_historial, servicios, vehiculos, clientes, usuarios RESTART IDENTITY CASCADE');
  const hash = await bcrypt.hash('Clave-Admin-1', 4);
  await pool.query(
    "INSERT INTO usuarios (nombre, email, password_hash, rol) VALUES ('Admin', 'admin@test.com', $1, 'admin'), ('Recep', 'recep@test.com', $1, 'recepcionista')",
    [hash],
  );
  await new Promise((ok) => { server = app.listen(0, ok); });
  base = `http://localhost:${server.address().port}`;
  tokens.admin = (await login('admin@test.com', 'Clave-Admin-1')).body.token;
  tokens.recepcionista = (await login('recep@test.com', 'Clave-Admin-1')).body.token;
});

after(async () => {
  server?.close();
  await pool.end();
});

// Cada prueba se omite si no hay BD.
const caso = (nombre, fn) => test(nombre, async (t) => {
  if (omitir) return t.skip(omitir);
  return fn(t);
});

describe('Autenticación y autorización (BD real)', () => {
  caso('CP-A1 login válido devuelve token y rol', async () => {
    const r = await login('admin@test.com', 'Clave-Admin-1');
    assert.equal(r.status, 200);
    assert.equal(r.body.usuario.rol, 'admin');
    assert.equal(r.body.usuario.password_hash, undefined);
  });

  caso('CP-A2 login con contraseña incorrecta o correo inexistente: mismo 401', async () => {
    const a = await login('admin@test.com', 'incorrecta');
    const b = await login('nadie@test.com', 'incorrecta');
    assert.deepEqual([a.status, b.status], [401, 401]);
    assert.equal(a.body.error.message, b.body.error.message);
  });

  caso('CP-A3 /auth/me devuelve el usuario del token', async () => {
    const r = await http('/api/auth/me', { rol: 'recepcionista' });
    assert.equal(r.status, 200);
    assert.equal(r.body.email, 'recep@test.com');
  });

  caso('CP-A4 solo admin lista usuarios (sin hash de contraseña)', async () => {
    assert.equal((await http('/api/auth/usuarios', { rol: 'recepcionista' })).status, 403);
    const r = await http('/api/auth/usuarios', { rol: 'admin' });
    assert.equal(r.status, 200);
    assert.equal(r.body.length, 2);
    assert.ok(r.body.every((u) => u.password_hash === undefined));
  });

  caso('CP-A5 admin registra usuario; correo duplicado devuelve 409; el nuevo puede entrar', async () => {
    const datos = { nombre: 'Nuevo Usuario', email: 'Nuevo@Test.com', password: 'otra-clave-123' };
    const r = await http('/api/auth/register', { method: 'POST', rol: 'admin', body: datos });
    assert.equal(r.status, 201);
    assert.equal(r.body.rol, 'recepcionista'); // rol por defecto
    assert.equal(r.body.email, 'nuevo@test.com'); // normalizado
    assert.equal((await http('/api/auth/register', { method: 'POST', rol: 'admin', body: datos })).status, 409);
    assert.equal((await login('nuevo@test.com', 'otra-clave-123')).status, 200);
  });

  caso('CP-A6 register rechaza contraseña corta y rol inválido', async () => {
    const r = await http('/api/auth/register', { method: 'POST', rol: 'admin', body: { nombre: 'Xx', email: 'x@y.com', password: '123', rol: 'dios' } });
    assert.equal(r.status, 400);
    assert.deepEqual(r.body.error.details.map((d) => d.campo).sort(), ['password', 'rol']);
  });

  caso('CP-A7 el rol del token no se puede elevar manipulando el payload', async () => {
    const [h, , firma] = tokens.recepcionista.split('.');
    const payload = Buffer.from(JSON.stringify({ id: 2, rol: 'admin' })).toString('base64url');
    const falso = `${h}.${payload}.${firma}`;
    const res = await fetch(`${base}/api/clientes/1`, { method: 'DELETE', headers: { Authorization: `Bearer ${falso}` } });
    assert.equal(res.status, 401);
  });
});

describe('CRUD de clientes (BD real)', () => {
  let id;

  caso('CP-C1 crear cliente', async () => {
    const r = await http('/api/clientes', { method: 'POST', rol: 'recepcionista', body: { nombre: 'Juan Pérez', telefono: '555-123-4567', email: 'juan@correo.com' } });
    assert.equal(r.status, 201);
    assert.ok(r.body.id);
    id = r.body.id;
  });

  caso('CP-C2 leer lista y detalle', async () => {
    const lista = await http('/api/clientes', { rol: 'recepcionista' });
    assert.ok(lista.body.some((c) => c.id === id));
    const uno = await http(`/api/clientes/${id}`, { rol: 'recepcionista' });
    assert.equal(uno.body.nombre, 'Juan Pérez');
  });

  caso('CP-C3 actualizar cliente', async () => {
    const r = await http(`/api/clientes/${id}`, { method: 'PUT', rol: 'recepcionista', body: { nombre: 'Juan P. Actualizado', telefono: '555-000-1111' } });
    assert.equal(r.status, 200);
    assert.equal(r.body.nombre, 'Juan P. Actualizado');
    assert.equal(r.body.email, null); // PUT reemplaza: los campos omitidos quedan en null
  });

  caso('CP-C4 validación: nombre corto, teléfono inválido, correo inválido', async () => {
    const r = await http('/api/clientes', { method: 'POST', rol: 'recepcionista', body: { nombre: 'A', telefono: 'abc', email: 'no-correo' } });
    assert.equal(r.status, 400);
    assert.equal(r.body.error.details.length, 3);
  });

  caso('CP-C5 recepcionista no puede eliminar (403); admin sí (204); después 404', async () => {
    assert.equal((await http(`/api/clientes/${id}`, { method: 'DELETE', rol: 'recepcionista' })).status, 403);
    assert.equal((await http(`/api/clientes/${id}`, { method: 'DELETE', rol: 'admin' })).status, 204);
    assert.equal((await http(`/api/clientes/${id}`, { rol: 'admin' })).status, 404);
  });

  caso('CP-C6 payload con texto SQL se guarda como dato, no se ejecuta', async () => {
    const nombre = "Robert'); DROP TABLE clientes;--";
    const r = await http('/api/clientes', { method: 'POST', rol: 'recepcionista', body: { nombre, telefono: '555-123-4567' } });
    assert.equal(r.status, 201);
    assert.equal(r.body.nombre, nombre);
    assert.ok((await http('/api/clientes', { rol: 'admin' })).body.length >= 1);
  });
});

describe('Vehículos y servicios (BD real)', () => {
  let clienteId;
  let vehiculoId;
  let servicioId;

  before(async () => {
    if (omitir) return;
    clienteId = (await http('/api/clientes', { method: 'POST', rol: 'admin', body: { nombre: 'María López', telefono: '5551234567' } })).body.id;
  });

  caso('CP-V1 crear vehículo normaliza placa y VIN a mayúsculas', async () => {
    const r = await http('/api/vehiculos', { method: 'POST', rol: 'recepcionista',
      body: { cliente_id: clienteId, placa: 'abc-123', vin: '1hgcm82633a004352', marca: 'Honda', modelo: 'Accord', anio: 2003 } });
    assert.equal(r.status, 201);
    assert.equal(r.body.placa, 'ABC-123');
    assert.equal(r.body.vin, '1HGCM82633A004352');
    assert.equal(r.body.kilometraje, 0);
    vehiculoId = r.body.id;
  });

  caso('CP-V2 placa duplicada (aunque cambie el caso) devuelve 409', async () => {
    const r = await http('/api/vehiculos', { method: 'POST', rol: 'recepcionista',
      body: { cliente_id: clienteId, placa: 'Abc-123', marca: 'Ford', modelo: 'Fiesta', anio: 2015 } });
    assert.equal(r.status, 409);
  });

  caso('CP-V3 cliente inexistente devuelve 409 (llave foránea)', async () => {
    const r = await http('/api/vehiculos', { method: 'POST', rol: 'recepcionista',
      body: { cliente_id: 99999, placa: 'ZZZ-999', marca: 'Ford', modelo: 'Fiesta', anio: 2015 } });
    assert.equal(r.status, 409);
  });

  caso('CP-V4 validación: año fuera de rango y VIN con letras prohibidas', async () => {
    const r = await http('/api/vehiculos', { method: 'POST', rol: 'recepcionista',
      body: { cliente_id: clienteId, placa: 'QWE-111', vin: 'IIIIIIIIIIIIIIIII', marca: 'X', modelo: 'Y', anio: 1900 } });
    assert.equal(r.status, 400);
    assert.deepEqual(r.body.error.details.map((d) => d.campo).sort(), ['anio', 'vin']);
  });

  caso('CP-V5 filtro por cliente y vehículos de un cliente', async () => {
    const f = await http(`/api/vehiculos?cliente_id=${clienteId}`, { rol: 'recepcionista' });
    assert.equal(f.body.length, 1);
    const v = await http(`/api/clientes/${clienteId}/vehiculos`, { rol: 'recepcionista' });
    assert.equal(v.body[0].id, vehiculoId);
  });

  caso('CP-S1 recibir vehículo crea servicio en "recibido" con historial inicial', async () => {
    const r = await http('/api/servicios', { method: 'POST', rol: 'recepcionista',
      body: { vehiculo_id: vehiculoId, descripcion: 'Ruido al frenar', kilometraje_ingreso: 85000, nivel_combustible: '1/4' } });
    assert.equal(r.status, 201);
    assert.equal(r.body.estado, 'recibido');
    servicioId = r.body.id;
    const h = await http(`/api/servicios/${servicioId}/historial`, { rol: 'recepcionista' });
    assert.deepEqual(h.body.map((x) => x.estado), ['recibido']);
  });

  caso('CP-S2 el listado trae placa, marca y cliente del vehículo', async () => {
    const r = await http('/api/servicios', { rol: 'recepcionista' });
    const s = r.body.find((x) => x.id === servicioId);
    assert.equal(s.placa, 'ABC-123');
    assert.equal(s.cliente_nombre, 'María López');
  });

  caso('CP-S3 no se puede saltar estados (recibido → listo) ni retroceder', async () => {
    const r = await http(`/api/servicios/${servicioId}/estado`, { method: 'PATCH', rol: 'recepcionista', body: { estado: 'listo' } });
    assert.equal(r.status, 400);
    assert.deepEqual(r.body.error.details.permitidos, ['diagnostico', 'cancelado']);
  });

  caso('CP-S4 flujo completo hasta "entregado" registra historial y fecha_entrega', async () => {
    for (const estado of ['diagnostico', 'en_reparacion', 'listo', 'entregado']) {
      const r = await http(`/api/servicios/${servicioId}/estado`, { method: 'PATCH', rol: 'recepcionista', body: { estado, nota: `a ${estado}` } });
      assert.equal(r.status, 200, estado);
    }
    const s = (await http(`/api/servicios/${servicioId}`, { rol: 'recepcionista' })).body;
    assert.equal(s.estado, 'entregado');
    assert.ok(s.fecha_entrega);
    const h = (await http(`/api/servicios/${servicioId}/historial`, { rol: 'recepcionista' })).body;
    assert.deepEqual(h.map((x) => x.estado), ['recibido', 'diagnostico', 'en_reparacion', 'listo', 'entregado']);
    assert.equal(h[1].usuario, 'Recep');
  });

  caso('CP-S5 un servicio entregado ya no cambia de estado', async () => {
    const r = await http(`/api/servicios/${servicioId}/estado`, { method: 'PATCH', rol: 'recepcionista', body: { estado: 'cancelado' } });
    assert.equal(r.status, 400);
  });

  caso('CP-S6 filtro por estado y por vehículo', async () => {
    const e = await http('/api/servicios?estado=entregado', { rol: 'recepcionista' });
    assert.ok(e.body.every((s) => s.estado === 'entregado') && e.body.length === 1);
    assert.equal((await http('/api/servicios?estado=recibido', { rol: 'recepcionista' })).body.length, 0);
    assert.equal((await http(`/api/servicios?vehiculo_id=${vehiculoId}`, { rol: 'recepcionista' })).body.length, 1);
  });

  caso('CP-S7 estado inexistente en filtro devuelve lista vacía; en PATCH devuelve 400', async () => {
    assert.equal((await http('/api/servicios?estado=inventado', { rol: 'admin' })).body.length, 0);
    const r = await http(`/api/servicios/${servicioId}/estado`, { method: 'PATCH', rol: 'admin', body: { estado: 'inventado' } });
    assert.equal(r.status, 400);
  });

  caso('CP-S8 editar servicio (PUT) y cambiar estado de uno inexistente (404)', async () => {
    const r = await http(`/api/servicios/${servicioId}`, { method: 'PUT', rol: 'recepcionista',
      body: { descripcion: 'Cambio de balatas', kilometraje_ingreso: 85010 } });
    assert.equal(r.status, 200);
    assert.equal(r.body.descripcion, 'Cambio de balatas');
    assert.equal((await http('/api/servicios/99999/estado', { method: 'PATCH', rol: 'admin', body: { estado: 'diagnostico' } })).status, 404);
  });

  caso('CP-D1 integridad: no se elimina un cliente ni un vehículo con datos relacionados (409)', async () => {
    assert.equal((await http(`/api/clientes/${clienteId}`, { method: 'DELETE', rol: 'admin' })).status, 409);
    assert.equal((await http(`/api/vehiculos/${vehiculoId}`, { method: 'DELETE', rol: 'admin' })).status, 409);
  });

  caso('CP-D2 eliminar en orden inverso: servicio (y su historial) → vehículo → cliente', async () => {
    assert.equal((await http(`/api/servicios/${servicioId}`, { method: 'DELETE', rol: 'recepcionista' })).status, 403);
    assert.equal((await http(`/api/servicios/${servicioId}`, { method: 'DELETE', rol: 'admin' })).status, 204);
    const { rows } = await pool.query('SELECT count(*)::int AS n FROM servicio_historial WHERE servicio_id = $1', [servicioId]);
    assert.equal(rows[0].n, 0); // ON DELETE CASCADE
    assert.equal((await http(`/api/vehiculos/${vehiculoId}`, { method: 'DELETE', rol: 'admin' })).status, 204);
    assert.equal((await http(`/api/clientes/${clienteId}`, { method: 'DELETE', rol: 'admin' })).status, 204);
  });
});
