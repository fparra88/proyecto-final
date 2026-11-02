const { port } = require('./config/env');
const pool = require('./config/db');
const app = require('./app');

async function iniciar() {
  await pool.query('SELECT 1'); // falla rápido si la BD no responde
  app.listen(port, () => console.log(`API escuchando en http://localhost:${port}`));
}

iniciar().catch((err) => {
  console.error('No se pudo iniciar el servidor:', err.message);
  process.exit(1);
});
