// Aplica sql/schema.sql (idempotente: usa CREATE ... IF NOT EXISTS). Útil en contenedores, donde no hay psql a mano.
// Reintenta unos segundos porque la BD puede tardar en aceptar conexiones al arrancar el contenedor.
require('dotenv').config({ quiet: true });
const fs = require('fs');
const path = require('path');
const pool = require('../src/config/db');

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const sql = fs.readFileSync(path.join(__dirname, '..', 'sql', 'schema.sql'), 'utf8');

async function main() {
  const intentos = 15;
  for (let i = 1; ; i++) {
    try {
      await pool.query(sql);
      console.log('Esquema aplicado');
      return;
    } catch (err) {
      if (i >= intentos) throw err;
      console.log(`BD no disponible (${err.message}); reintento ${i}/${intentos - 1}…`);
      await esperar(3000);
    }
  }
}

main()
  .catch((err) => { console.error('No se pudo preparar la BD:', err.message); process.exitCode = 1; })
  .finally(() => pool.end());
