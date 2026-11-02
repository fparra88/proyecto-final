-- Crear la BD antes:  createdb agencia_vehiculos
-- Ejecutar:           psql -d agencia_vehiculos -f sql/schema.sql

CREATE TABLE IF NOT EXISTS usuarios (
  id            SERIAL PRIMARY KEY,
  nombre        VARCHAR(100) NOT NULL,
  email         VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(100) NOT NULL,
  rol           VARCHAR(20)  NOT NULL DEFAULT 'recepcionista'
                CHECK (rol IN ('admin', 'recepcionista')),
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS clientes (
  id         SERIAL PRIMARY KEY,
  nombre     VARCHAR(120) NOT NULL,
  telefono   VARCHAR(20)  NOT NULL,
  email      VARCHAR(150),
  direccion  VARCHAR(200),
  created_at TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS vehiculos (
  id          SERIAL PRIMARY KEY,
  cliente_id  INTEGER     NOT NULL REFERENCES clientes(id),
  placa       VARCHAR(10) NOT NULL UNIQUE,
  vin         VARCHAR(17) UNIQUE,
  marca       VARCHAR(50) NOT NULL,
  modelo      VARCHAR(50) NOT NULL,
  anio        INTEGER     NOT NULL CHECK (anio BETWEEN 1950 AND 2100),
  color       VARCHAR(30),
  kilometraje INTEGER     NOT NULL DEFAULT 0 CHECK (kilometraje >= 0),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_vehiculos_cliente ON vehiculos(cliente_id);

CREATE TABLE IF NOT EXISTS servicios (
  id                  SERIAL PRIMARY KEY,
  vehiculo_id         INTEGER NOT NULL REFERENCES vehiculos(id),
  descripcion         TEXT    NOT NULL,
  kilometraje_ingreso INTEGER NOT NULL CHECK (kilometraje_ingreso >= 0),
  nivel_combustible   VARCHAR(10) NOT NULL DEFAULT '1/2'
                      CHECK (nivel_combustible IN ('vacio', '1/4', '1/2', '3/4', 'lleno')),
  observaciones       TEXT,
  estado              VARCHAR(20) NOT NULL DEFAULT 'recibido'
                      CHECK (estado IN ('recibido', 'diagnostico', 'en_reparacion', 'listo', 'entregado', 'cancelado')),
  fecha_recepcion     TIMESTAMPTZ NOT NULL DEFAULT now(),
  fecha_entrega       TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_servicios_vehiculo ON servicios(vehiculo_id);
CREATE INDEX IF NOT EXISTS idx_servicios_estado ON servicios(estado);

CREATE TABLE IF NOT EXISTS servicio_historial (
  id          SERIAL PRIMARY KEY,
  servicio_id INTEGER     NOT NULL REFERENCES servicios(id) ON DELETE CASCADE,
  estado      VARCHAR(20) NOT NULL,
  nota        TEXT,
  usuario_id  INTEGER REFERENCES usuarios(id),
  fecha       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_historial_servicio ON servicio_historial(servicio_id);
