// Pruebas unitarias del middleware de validación (sin red ni base de datos).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { validate, validateId } = require('../src/middleware/validate');

// Ejecuta el middleware y devuelve los errores (o null si pasó).
const correr = (esquema, body, origen = 'body') => {
  const req = { [origen]: body };
  let llamado = false;
  try {
    validate(esquema, origen)(req, {}, () => { llamado = true; });
  } catch (err) {
    return { error: err, pasa: false };
  }
  return { pasa: llamado, error: null };
};
const campos = (r) => r.error.details.map((d) => d.campo);

test('obligatorio: falta, null y cadena vacía fallan', () => {
  for (const valor of [undefined, null, '']) {
    const r = correr({ a: { type: 'string', required: true } }, { a: valor });
    assert.equal(r.pasa, false);
    assert.equal(r.error.status, 400);
  }
});

test('opcional vacío no falla', () => {
  assert.equal(correr({ a: { type: 'integer' } }, {}).pasa, true);
});

test('integer: rechaza decimales y texto numérico', () => {
  assert.equal(correr({ a: { type: 'integer' } }, { a: 1.5 }).pasa, false);
  assert.equal(correr({ a: { type: 'integer' } }, { a: '5' }).pasa, false);
  assert.equal(correr({ a: { type: 'integer' } }, { a: 5 }).pasa, true);
});

test('min y max numéricos', () => {
  const e = { a: { type: 'integer', min: 1, max: 10 } };
  assert.equal(correr(e, { a: 0 }).pasa, false);
  assert.equal(correr(e, { a: 11 }).pasa, false);
  assert.equal(correr(e, { a: 10 }).pasa, true);
});

test('email: formatos válidos e inválidos', () => {
  const e = { a: { type: 'email' } };
  for (const bueno of ['a@b.co', 'nombre.apellido@dominio.com.mx']) assert.equal(correr(e, { a: bueno }).pasa, true, bueno);
  for (const malo of ['sin-arroba', 'a@b', 'a b@c.com', '@c.com', 42]) assert.equal(correr(e, { a: malo }).pasa, false, String(malo));
});

test('enum: solo valores permitidos', () => {
  const e = { rol: { type: 'enum', values: ['admin', 'recepcionista'] } };
  assert.equal(correr(e, { rol: 'admin' }).pasa, true);
  assert.equal(correr(e, { rol: 'root' }).pasa, false);
});

test('largo mínimo cuenta sin espacios laterales; máximo cuenta crudo', () => {
  assert.equal(correr({ a: { type: 'string', minLength: 3 } }, { a: '  a ' }).pasa, false);
  assert.equal(correr({ a: { type: 'string', maxLength: 3 } }, { a: 'abcd' }).pasa, false);
});

test('pattern con mensaje personalizado', () => {
  const r = correr({ a: { type: 'string', pattern: /^\d+$/, patternMsg: 'solo dígitos' } }, { a: 'x1' });
  assert.equal(r.error.details[0].mensaje, 'solo dígitos');
});

test('tipo texto rechaza objetos y arreglos (evita inyección de operadores)', () => {
  assert.equal(correr({ a: { type: 'string' } }, { a: { $gt: '' } }).pasa, false);
  assert.equal(correr({ a: { type: 'string' } }, { a: ['x'] }).pasa, false);
});

test('reporta todos los errores a la vez', () => {
  const r = correr({ a: { type: 'string', required: true }, b: { type: 'integer', required: true } }, {});
  assert.deepEqual(campos(r), ['a', 'b']);
});

test('validateId acepta solo enteros positivos en texto', () => {
  const ejecutar = (id) => {
    try { validateId({ params: { id } }, {}, () => {}); return true; } catch { return false; }
  };
  assert.equal(ejecutar('12'), true);
  for (const malo of ['abc', '1;DROP', '-1', '1.5', '']) assert.equal(ejecutar(malo), false, malo);
});
