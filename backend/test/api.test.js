// Pruebas de API sin base de datos real: se sustituye pool.query y fetch.
// Ejecutar: npm test
process.env.JWT_SECRET = 'secreto-de-pruebas';
process.env.DATABASE_URL = 'postgres://x:x@localhost:5432/x';

const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../src/config/db');
const app = require('../src/app');

let server;
let base;
let consulta = async () => ({ rows: [], rowCount: 0 });
const fetchReal = global.fetch;

before(async () => {
  pool.query = (...a) => consulta(...a);
  await new Promise((ok) => { server = app.listen(0, ok); });
  base = `http://localhost:${server.address().port}`;
});
after(() => {
  global.fetch = fetchReal;
  server.close();
});
beforeEach(() => {
  consulta = async () => ({ rows: [], rowCount: 0 });
  global.fetch = fetchReal;
});

const token = (rol) => jwt.sign({ id: 1, rol }, process.env.JWT_SECRET, { expiresIn: '5m' });
const llamar = (ruta, { method = 'GET', body, rol } = {}) => fetchReal(base + ruta, {
  method,
  headers: { 'Content-Type': 'application/json', ...(rol && { Authorization: `Bearer ${token(rol)}` }) },
  body: body && JSON.stringify(body),
});

// Sustituye fetch solo para llamadas a la API externa; el resto sigue al fetch real.
const simularExterna = (impl) => {
  global.fetch = (url, opts) => (String(url).startsWith('http://localhost') ? fetchReal(url, opts) : impl(url, opts));
};

test('login: datos inválidos devuelve 400 con detalles', async () => {
  const res = await llamar('/api/auth/login', { method: 'POST', body: { email: 'no-es-correo' } });
  assert.equal(res.status, 400);
  assert.ok((await res.json()).error.details.length >= 2);
});

test('login: credenciales incorrectas devuelve 401', async () => {
  const res = await llamar('/api/auth/login', { method: 'POST', body: { email: 'a@b.com', password: 'xxxxxxxx' } });
  assert.equal(res.status, 401);
});

test('login: correcto devuelve JWT y usuario sin hash', async () => {
  const password_hash = await bcrypt.hash('clave-segura-1', 4);
  consulta = async () => ({ rows: [{ id: 7, nombre: 'Ana', email: 'a@b.com', rol: 'admin', password_hash }] });
  const res = await llamar('/api/auth/login', { method: 'POST', body: { email: 'a@b.com', password: 'clave-segura-1' } });
  const data = await res.json();
  assert.equal(res.status, 200);
  assert.equal(jwt.verify(data.token, process.env.JWT_SECRET).rol, 'admin');
  assert.equal(data.usuario.password_hash, undefined);
});

test('rutas protegidas exigen token', async () => {
  for (const ruta of ['/api/clientes', '/api/vehiculos', '/api/servicios', '/api/vin/1HGCM82633A004352']) {
    assert.equal((await llamar(ruta)).status, 401, ruta);
  }
});

test('token manipulado es rechazado', async () => {
  const res = await fetchReal(`${base}/api/clientes`, { headers: { Authorization: `Bearer ${token('admin')}x` } });
  assert.equal(res.status, 401);
});

test('roles: recepcionista no puede eliminar, admin sí', async () => {
  assert.equal((await llamar('/api/clientes/1', { method: 'DELETE', rol: 'recepcionista' })).status, 403);
  consulta = async () => ({ rows: [], rowCount: 1 });
  assert.equal((await llamar('/api/clientes/1', { method: 'DELETE', rol: 'admin' })).status, 204);
});

test('roles: recepcionista no puede registrar usuarios', async () => {
  const res = await llamar('/api/auth/register', {
    method: 'POST',
    rol: 'recepcionista',
    body: { nombre: 'X Y', email: 'x@y.com', password: '12345678' },
  });
  assert.equal(res.status, 403);
});

test('validación: cliente inválido devuelve 400', async () => {
  const res = await llamar('/api/clientes', { method: 'POST', rol: 'recepcionista', body: { nombre: 'A', telefono: 'abc' } });
  assert.equal(res.status, 400);
});

test('validación: id no numérico devuelve 400 (no llega a la BD)', async () => {
  let consultas = 0;
  consulta = async () => { consultas++; return { rows: [] }; };
  const res = await llamar('/api/clientes/1%3BDROP%20TABLE%20clientes', { rol: 'admin' });
  assert.equal(res.status, 400);
  assert.equal(consultas, 0);
});

test('cliente inexistente devuelve 404', async () => {
  assert.equal((await llamar('/api/clientes/99', { rol: 'admin' })).status, 404);
});

test('JSON malformado devuelve 400', async () => {
  const res = await fetchReal(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{malo',
  });
  assert.equal(res.status, 400);
});

test('cabeceras de seguridad (helmet) presentes', async () => {
  const res = await llamar('/api/health');
  assert.ok(res.headers.get('content-security-policy'));
  assert.equal(res.headers.get('x-powered-by'), null);
});

// ---------- API externa (NHTSA vPIC) ----------
const VIN = '1HGCM82633A004352';
const json = (cuerpo, status = 200) => async () => new Response(JSON.stringify(cuerpo), { status });

test('VIN: formato inválido devuelve 400 sin llamar a la API externa', async () => {
  let llamadas = 0;
  simularExterna(async () => { llamadas++; });
  const res = await llamar('/api/vin/ABC', { rol: 'recepcionista' });
  assert.equal(res.status, 400);
  assert.equal(llamadas, 0);
});

test('VIN: respuesta correcta se normaliza', async () => {
  simularExterna(json({
    Results: [{ Make: 'HONDA', Model: 'Accord', ModelYear: '2003', BodyClass: 'Sedan', ErrorCode: '0', FuelTypePrimary: 'Gasoline', EngineCylinders: '6' }],
  }));
  const res = await llamar(`/api/vin/${VIN.toLowerCase()}`, { rol: 'recepcionista' });
  const d = await res.json();
  assert.equal(res.status, 200);
  assert.deepEqual([d.vin, d.marca, d.modelo, d.anio, d.advertencia], [VIN, 'HONDA', 'Accord', 2003, null]);
});

test('VIN: VIN no decodificable devuelve 422', async () => {
  simularExterna(json({ Results: [{ Make: '', Model: '', ErrorCode: '1', ErrorText: 'Check digit inválido' }] }));
  const res = await llamar(`/api/vin/${VIN}`, { rol: 'recepcionista' });
  assert.equal(res.status, 422);
  assert.deepEqual((await res.json()).error.details, ['Check digit inválido']);
});

test('VIN: API externa caída devuelve 502', async () => {
  simularExterna(async () => { throw new TypeError('fetch failed'); });
  assert.equal((await llamar(`/api/vin/${VIN}`, { rol: 'recepcionista' })).status, 502);
});

test('VIN: API externa con error HTTP devuelve 502', async () => {
  simularExterna(json({}, 500));
  assert.equal((await llamar(`/api/vin/${VIN}`, { rol: 'recepcionista' })).status, 502);
});

test('VIN: timeout devuelve 504', async () => {
  simularExterna(async () => { throw Object.assign(new Error('t'), { name: 'TimeoutError' }); });
  assert.equal((await llamar(`/api/vin/${VIN}`, { rol: 'recepcionista' })).status, 504);
});

test('VIN: respuesta con estructura inesperada devuelve 502', async () => {
  simularExterna(json({ algo: 'raro' }));
  assert.equal((await llamar(`/api/vin/${VIN}`, { rol: 'recepcionista' })).status, 502);
});

// ---------- Límite de intentos de login (debe ir al final: consume el cupo) ----------
test('fuerza bruta: tras 10 intentos de login responde 429', async () => {
  let ultimo;
  for (let i = 0; i < 12; i++) {
    ultimo = await llamar('/api/auth/login', { method: 'POST', body: { email: 'a@b.com', password: 'mala-clave' } });
    if (ultimo.status === 429) break;
  }
  assert.equal(ultimo.status, 429);
});
