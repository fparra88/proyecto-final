require('dotenv').config();
const bcrypt = require('bcryptjs');
const pool = require('../src/config/db');

async function main() {
  const { ADMIN_NOMBRE = 'Administrador', ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
    throw new Error('Define ADMIN_EMAIL y ADMIN_PASSWORD en .env');
  }
  const hash = await bcrypt.hash(ADMIN_PASSWORD, 10);
  const { rowCount } = await pool.query(
    `INSERT INTO usuarios (nombre, email, password_hash, rol) VALUES ($1, $2, $3, 'admin')
     ON CONFLICT (email) DO NOTHING`,
    [ADMIN_NOMBRE, ADMIN_EMAIL.toLowerCase(), hash],
  );
  console.log(rowCount ? `Admin creado: ${ADMIN_EMAIL}` : `El usuario ${ADMIN_EMAIL} ya existía`);
}

main()
  .catch((err) => { console.error(err.message); process.exitCode = 1; })
  .finally(() => pool.end());
