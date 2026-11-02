# API Agencia de Vehículos

Express 5 + PostgreSQL + JWT. Recepción de vehículos para servicio, alta de clientes y vehículos, y seguimiento del servicio.

## Estructura
- `backend/` — API (Express, `src/`, `sql/`, `scripts/`, `package.json`, `.env`).
- `frontend/` — HTML/CSS/JS estático (login y panel). El backend lo sirve en `/`, así que comparten origen.

## Arranque (desde `backend/`)
1. `createdb agencia_vehiculos` y `psql -d agencia_vehiculos -f sql/schema.sql`
2. Copia `.env.example` a `.env` y llénalo (`DB_PASSWORD`, `JWT_SECRET` largo y aleatorio, `ADMIN_PASSWORD`). `.env` está en `.gitignore`.
3. `npm install`, `npm run seed` (crea el admin) y `npm run dev`.
4. Abre `http://localhost:3000/` para el frontend.

## Endpoints (`/api`)
| Recurso | Lectura (abierta) | Escritura |
|---|---|---|
| `auth` | `POST /login` | `POST /register` (admin), `GET /me` (JWT) |
| `clientes` | `GET /`, `GET /:id`, `GET /:id/vehiculos` | `POST`, `PUT /:id` (JWT) · `DELETE /:id` (admin) |
| `vehiculos` | `GET /?cliente_id=`, `GET /:id` | igual que clientes |
| `servicios` | `GET /?estado=&vehiculo_id=`, `GET /:id`, `GET /:id/historial` | `POST`, `PUT /:id`, `PATCH /:id/estado` (JWT) · `DELETE /:id` (admin) |

Flujo de estados: `recibido → diagnostico → en_reparacion → listo → entregado` (`cancelado` desde cualquier estado previo a `listo`). Cada cambio se guarda en el historial.

Token: `Authorization: Bearer <token>`. Errores: `{ "error": { "message", "details" } }`.
