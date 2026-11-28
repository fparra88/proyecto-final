# API Agencia de Vehículos

Express 5 + PostgreSQL + JWT. Recepción de vehículos para servicio, alta de clientes y vehículos, y seguimiento del servicio.

## Frontend
SPA ligera en JavaScript puro con router por hash (`#/servicios`, `#/vehiculos`, `#/clientes`, `#/usuarios`). Inicio y cierre de sesión con JWT (validado con `/auth/me` al cargar), CRUD según rol (solo admin elimina y ve «Usuarios»), búsqueda, filtro por estado y paginación. Diseño responsivo.

## Estructura
- `backend/` — API (Express, `src/`, `sql/`, `scripts/`, `package.json`, `.env`).
- `frontend/` — HTML/CSS/JS estático (login y panel). El backend lo sirve en `/`, así que comparten origen.

## Arranque (desde `backend/`)
1. `createdb agencia_vehiculos` y `psql -d agencia_vehiculos -f sql/schema.sql`
2. Copia `.env.example` a `.env` y llénalo (`DB_PASSWORD`, `JWT_SECRET` largo y aleatorio, `ADMIN_PASSWORD`). `.env` está en `.gitignore`.
3. `npm install`, `npm run seed` (crea el admin) y `npm run dev`.
4. Abre `http://localhost:3000/` para el frontend.

## Endpoints (`/api`)
| Recurso | Lectura (JWT) | Escritura |
|---|---|---|
| `auth` | `POST /login` (público), `GET /me`, `GET /usuarios` (admin) | `POST /register` (admin) |
| `clientes` | `GET /`, `GET /:id`, `GET /:id/vehiculos` | `POST`, `PUT /:id` (JWT) · `DELETE /:id` (admin) |
| `vehiculos` | `GET /?cliente_id=`, `GET /:id` | igual que clientes |
| `servicios` | `GET /?estado=&vehiculo_id=`, `GET /:id`, `GET /:id/historial` | `POST`, `PUT /:id`, `PATCH /:id/estado` (JWT) · `DELETE /:id` (admin) |

Flujo de estados: `recibido → diagnostico → en_reparacion → listo → entregado` (`cancelado` desde cualquier estado previo a `listo`). Cada cambio se guarda en el historial.

| `vin` | `GET /:vin` (JWT) — decodifica un VIN con la API externa | — |

**Todas las rutas excepto `POST /auth/login` y `GET /health` requieren JWT.** Roles: `admin` (todo, incluidos `DELETE` y `POST /auth/register`) y `recepcionista` (crear/leer/editar).

Token: `Authorization: Bearer <token>`. Errores: `{ "error": { "message", "details" } }`.

## API externa: NHTSA vPIC
`GET /api/vin/:vin` consulta la API REST pública de la NHTSA (`vpic.nhtsa.dot.gov`, sin API key) y devuelve marca, modelo, año, carrocería, combustible y país de origen. En el formulario de vehículos, el botón **Autocompletar con VIN** rellena marca, modelo y año, lo que evita errores de captura al recibir un vehículo.
Validaciones y errores: VIN de 17 caracteres (400), VIN no decodificable (422), API caída o respuesta inválida (502), timeout de 8 s (504). Se llama solo desde el backend; el navegador nunca contacta a la NHTSA.

## Seguridad
`helmet` (cabeceras/CSP), CORS cerrado por defecto, límite de 300 req/min por IP y 10 intentos de login por 15 min, JWT con expiración, contraseñas con bcrypt, consultas SQL parametrizadas, secretos solo en variables de entorno, el frontend usa `textContent` (sin `innerHTML`).

## Pruebas
- Automáticas: `npm test` en `backend/` (59 pruebas: unitarias, funcionales con API simulada y de extremo a extremo con PostgreSQL real). Las de integración usan la base `agencia_vehiculos_test` (`createdb agencia_vehiculos_test`) y se omiten si no existe.
- Casos de prueba, resultados y correcciones: [docs/PRUEBAS.md](docs/PRUEBAS.md).
- Manuales (Postman/curl): `POST /api/auth/login` → copiar `token` → usarlo como *Bearer* en el resto.

## Despliegue con Docker / EasyPanel (monolito)
Una sola imagen (`Dockerfile` en la raíz) contiene la API y el frontend, que Express sirve en `/`. Al arrancar, `docker/entrypoint.sh` aplica el esquema, crea el admin inicial (si hay `ADMIN_PASSWORD`) y levanta el servidor. Corre como usuario no root y trae `HEALTHCHECK` sobre `/api/health`.

**En EasyPanel**
1. En tu proyecto: **+ Service → Postgres**. Anota usuario, contraseña, host interno y nombre de la base (crea una llamada `agencia_vehiculos` o usa la que traiga).
2. **+ Service → App**. Fuente: tu repositorio de GitHub; **Build → Dockerfile** (ruta `Dockerfile`, contexto en la raíz).
3. **Environment** de la App:
   ```
   DATABASE_URL=postgres://USUARIO:CONTRASEÑA@HOST_INTERNO:5432/agencia_vehiculos
   JWT_SECRET=<node -e "console.log(require('crypto').randomBytes(64).toString('hex'))">
   ADMIN_EMAIL=admin@agencia.com
   ADMIN_PASSWORD=<contraseña inicial del admin, mín. 8 caracteres>
   ```
   Opcionales: `JWT_EXPIRES_IN=2h`, `DB_SSL=true` (solo si usas una BD externa con SSL), `CORS_ORIGIN` (no hace falta: frontend y API comparten origen).
4. **Domains**: apunta tu dominio al puerto **3000** (HTTPS lo gestiona EasyPanel). Deploy.
5. Verifica `https://TU_DOMINIO/api/health` e inicia sesión con el admin.

Tras el primer acceso conviene quitar `ADMIN_PASSWORD` de las variables o cambiarla: solo se usa para crear el admin la primera vez.

**Prueba local con Docker** (sin EasyPanel): define `DB_PASSWORD`, `JWT_SECRET` y `ADMIN_PASSWORD` en un `.env` junto a `docker-compose.yml` y ejecuta `docker compose up --build` (usa `APP_PORT` si el 3000 está ocupado).
