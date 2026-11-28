require('dotenv').config();

// En la nube basta DATABASE_URL (Render, Railway, Neon...); en local se usan DB_*.
const usaUrl = Boolean(process.env.DATABASE_URL);
const requeridas = usaUrl ? ['JWT_SECRET'] : ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME', 'JWT_SECRET'];
const faltantes = requeridas.filter((k) => !process.env[k]);
if (faltantes.length) {
  throw new Error(`Faltan variables de entorno: ${faltantes.join(', ')} (revisa tu archivo .env)`);
}

module.exports = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 3000,
  db: usaUrl
    ? {
        connectionString: process.env.DATABASE_URL,
        // SSL solo si se pide (DB_SSL=true), p. ej. con una BD externa; el Postgres interno de EasyPanel no lo ofrece.
        ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
      }
    : {
        host: process.env.DB_HOST,
        port: Number(process.env.DB_PORT) || 5432,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        database: process.env.DB_NAME,
      },
  // Orígenes permitidos por CORS, separados por coma. Vacío = solo mismo origen.
  corsOrigins: (process.env.CORS_ORIGIN || '').split(',').map((o) => o.trim()).filter(Boolean),
  vinApi: {
    url: process.env.VIN_API_URL || 'https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues',
    timeoutMs: Number(process.env.VIN_API_TIMEOUT_MS) || 8000,
  },
  jwt: {
    secret: process.env.JWT_SECRET,
    expiresIn: process.env.JWT_EXPIRES_IN || '2h',
  },
};
