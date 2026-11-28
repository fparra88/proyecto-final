#!/bin/sh
# Arranque del contenedor: prepara la base de datos y levanta la API.
set -e

# 1. Esquema (idempotente: CREATE ... IF NOT EXISTS). Reintenta si la BD aún no responde.
node scripts/init-db.js

# 2. Administrador inicial (idempotente: no sobrescribe si ya existe).
if [ -n "$ADMIN_PASSWORD" ]; then
  node scripts/seed-admin.js
else
  echo "ADMIN_PASSWORD no definido: se omite la creación del administrador inicial."
fi

# 3. API + frontend. exec para que Node reciba las señales.
exec node src/server.js
