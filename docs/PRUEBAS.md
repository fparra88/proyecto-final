# Pruebas, validación y depuración

Resultado de la última ejecución: **59 pruebas, 59 correctas, 0 fallidas** (`npm test` en `backend/`, ~1.5 s) más una verificación manual del frontend en navegador.

## 1. Estrategia

| Nivel | Herramienta | Archivo | Qué cubre | BD |
|---|---|---|---|---|
| Unitarias | `node:test` (runner nativo de Node, equivalente a Mocha/Jest) | `test/validate.test.js` | Middleware de validación (11 pruebas) | No |
| Funcionales con API simulada | `node:test` | `test/api.test.js` | Autenticación, roles, validación, errores, API externa (NHTSA) con respuestas falsas, límite de intentos (20 pruebas) | Simulada |
| Funcionales de extremo a extremo | `node:test` + PostgreSQL real | `test/integracion.test.js` | CRUD completo, flujo de servicios, integridad referencial, roles (28 pruebas) | Real (`agencia_vehiculos_test`) |
| Manuales en navegador | Chrome | — | Router, sesión, formularios, VIN, paginación, responsividad | Real (desarrollo) |

**Requisitos:** `backend/.env` con las credenciales de PostgreSQL y la base `agencia_vehiculos_test` creada (`CREATE DATABASE agencia_vehiculos_test;`; el esquema se aplica solo). Las pruebas de integración **truncan** las tablas, por eso abortan si `DB_NAME` no termina en `_test`. Si la base no existe, esas pruebas se omiten, no fallan.

Las pruebas con API simulada reemplazan `pool.query` y `fetch`; las de integración usan el servidor real de Express contra PostgreSQL, sin mocks.

## 2. Casos de prueba

### Autenticación y autorización (`integracion.test.js` y `api.test.js`)
| ID | Caso | Esperado | Resultado |
|---|---|---|---|
| CP-A1 | Login válido | 200, JWT, rol, sin `password_hash` | ✔ |
| CP-A2 | Contraseña incorrecta vs. correo inexistente | Ambos 401 con el mismo mensaje | ✔ |
| CP-A3 | `GET /auth/me` | Devuelve el usuario del token | ✔ |
| CP-A4 | `GET /auth/usuarios` | 403 recepcionista; 200 admin sin hashes | ✔ |
| CP-A5 | Admin registra usuario; correo repetido | 201 (rol por defecto, correo en minúsculas); 409; el nuevo puede iniciar sesión | ✔ |
| CP-A6 | Registro con contraseña corta y rol inválido | 400 con los dos campos señalados | ✔ |
| CP-A7 | Token con rol alterado (`recepcionista`→`admin`) | 401 (firma inválida) | ✔ |
| — | Rutas sin token (`/clientes`, `/vehiculos`, `/servicios`, `/vin`) | 401 | ✔ |
| — | Token con firma modificada | 401 | ✔ |
| — | Recepcionista intenta eliminar / registrar usuarios | 403 | ✔ |
| — | 12 intentos de login seguidos | 429 al pasar de 10 | ✔ |

### CRUD de clientes
| ID | Caso | Esperado | Resultado |
|---|---|---|---|
| CP-C1 | Crear | 201 con `id` | ✔ |
| CP-C2 | Listar y obtener | Aparece en la lista; detalle correcto | ✔ |
| CP-C3 | Actualizar (PUT) | 200 con datos nuevos | ✔ |
| CP-C4 | Nombre corto, teléfono y correo inválidos | 400 con 3 errores | ✔ |
| CP-C5 | Eliminar | 403 recepcionista, 204 admin, luego 404 | ✔ |
| CP-C6 | Nombre con texto SQL (`'); DROP TABLE…`) | Se guarda como dato; la tabla sigue existiendo | ✔ |

### Vehículos
| ID | Caso | Esperado | Resultado |
|---|---|---|---|
| CP-V1 | Crear con placa y VIN en minúsculas | Se guardan en mayúsculas; kilometraje 0 | ✔ |
| CP-V2 | Placa repetida con otro caso | 409 | ✔ |
| CP-V3 | Cliente inexistente | 409 (llave foránea) | ✔ |
| CP-V4 | Año 1900 y VIN con letras prohibidas | 400 en `anio` y `vin` | ✔ |
| CP-V5 | Filtro `?cliente_id=` y `/clientes/:id/vehiculos` | Solo los del cliente | ✔ |

### Servicios (flujo del taller)
| ID | Caso | Esperado | Resultado |
|---|---|---|---|
| CP-S1 | Recibir vehículo | 201, estado `recibido`, historial inicial | ✔ |
| CP-S2 | Listado | Incluye placa, marca y nombre del cliente | ✔ |
| CP-S3 | Saltar de `recibido` a `listo` | 400 con los estados permitidos | ✔ |
| CP-S4 | Flujo completo hasta `entregado` | Historial en orden, `fecha_entrega`, usuario registrado | ✔ |
| CP-S5 | Cambiar un servicio ya entregado | 400 | ✔ |
| CP-S6 | Filtros `?estado=` y `?vehiculo_id=` | Solo coincidencias | ✔ |
| CP-S7 | Estado inexistente | Lista vacía en filtro; 400 en PATCH | ✔ |
| CP-S8 | Editar servicio; PATCH a uno inexistente | 200; 404 | ✔ |
| CP-D1 | Eliminar cliente/vehículo con datos relacionados | 409 | ✔ |
| CP-D2 | Eliminar servicio → vehículo → cliente | 403 recepcionista; 204 admin; el historial se borra en cascada | ✔ |

### API externa NHTSA vPIC (`api.test.js`, respuestas simuladas)
| Caso | Esperado | Resultado |
|---|---|---|
| VIN con formato inválido | 400 y **no** se llama a la API externa | ✔ |
| Respuesta correcta | Marca, modelo y año normalizados | ✔ |
| VIN no decodificable | 422 con el texto de la NHTSA | ✔ |
| API caída (error de red) | 502 | ✔ |
| API responde con error HTTP | 502 | ✔ |
| Timeout | 504 | ✔ |
| Estructura de respuesta inesperada | 502 | ✔ |

Además se consultó la API real con el VIN `1HGCM82633A004352` (Honda Accord 2003, coupé, gasolina, 6 cilindros).

### Validador (unitarias)
Obligatorios (undefined/null/vacío), enteros (decimales y texto), mínimos y máximos, formato de correo, enum, largos, patrón con mensaje propio, rechazo de objetos y arreglos en campos de texto (`{ "$gt": "" }`), acumulación de todos los errores y `validateId` (`abc`, `1;DROP`, `-1`, `1.5`).

### Frontend (manual, navegador)
| Caso | Resultado |
|---|---|
| Entrar a `app.html` sin sesión | Redirige a `index.html` |
| Router por hash (`#/servicios`, `#/vehiculos`, `#/clientes`, `#/usuarios`); hash desconocido | Cambia la vista y el título de la pestaña; el desconocido vuelve a `#/servicios` ✔ |
| Pestaña «Usuarios» | Visible solo para admin (el servidor además exige rol: 403) ✔ |
| Crear cliente → vehículo (VIN `1hgcm82633a004352` y «Autocompletar») → servicio → avanzar estados | Todo se guarda en la BD; marca, modelo y año se rellenan desde la NHTSA; los botones de estado cambian según el flujo; las tarjetas de resumen se actualizan ✔ |
| VIN de 3 caracteres | Mensaje «Ingresa un VIN de 17 caracteres» sin llamar al servidor ✔ |
| 13 registros | Páginas de 10 y 3; búsqueda reinicia a la página 1 y oculta el paginador ✔ |
| Consola del navegador | Sin errores ✔ |
| Móvil (390 px) | Ver corrección #4 |

## 3. Problemas detectados y correcciones

| # | Problema | Cómo se detectó | Corrección |
|---|---|---|---|
| 1 | Los `GET` de clientes, vehículos y servicios no exigían sesión: **cualquiera podía leer nombres, teléfonos y correos** | Revisión de rutas al preparar la API externa | `auth` aplicado a todas las rutas de datos en `app.js`; prueba «rutas protegidas exigen token» |
| 2 | Sin límite de intentos de login (fuerza bruta), sin cabeceras de seguridad y CORS abierto a cualquier origen | Revisión de seguridad | `express-rate-limit` (10 intentos/15 min en login, 300/min general), `helmet`, CORS cerrado por defecto y body máximo 100 kb |
| 3 | El login tardaba menos con correos inexistentes (no se ejecutaba bcrypt), lo que permite enumerar usuarios por tiempo de respuesta | Revisión del código de `auth.js` | Se compara contra un hash de relleno cuando el usuario no existe |
| 4 | **Móvil:** a 390 px la página medía 527 px; se cortaban el botón «Nuevo…» y el de cerrar sesión | Prueba en navegador con un iframe de 390 px (`scrollWidth` 527 > 386) | `grid-template-columns: 1fr` → `minmax(0, 1fr)` en `styles.css`; después `scrollWidth` 371 y ambos botones dentro de pantalla |
| 5 | Se perdía la ruta al recargar o usar «atrás» (navegación por pestañas sin URL) | Diseño | Router por hash con guarda de rol y validación del token con `/auth/me` al cargar |

Las 59 pruebas pasaron en la primera ejecución completa; los defectos 1 a 3 se encontraron por revisión y el 4 por prueba manual, no por pruebas automáticas. `npm audit`: 0 vulnerabilidades.

## 4. Limitaciones conocidas
- **El rol viaja en el JWT** y no se consulta a la BD en cada petición: si se cambia o elimina un usuario, el token anterior sigue siendo válido hasta que expire (2 h). Aceptable para este proyecto; la mitigación sería consultar al usuario en el middleware `auth`.
- **El token se guarda en `localStorage`**, accesible si hubiera XSS. Se mitiga con CSP de `helmet` y construcción del DOM con `textContent` (sin `innerHTML`); una alternativa es una cookie `HttpOnly`.
- **`PUT` reemplaza el registro completo:** los campos opcionales omitidos quedan en `NULL` (CP-C3). El formulario siempre envía todos los campos.
- **La paginación es del lado del cliente:** el backend devuelve todos los registros; para miles de filas habría que paginar en el servidor.
- **Cobertura de UI manual:** no hay pruebas automáticas de navegador (Cypress/Playwright); la verificación del frontend se hizo a mano y está descrita arriba.
- **Postman:** los endpoints se verificaron con las pruebas automáticas y con el navegador; la verificación con Postman queda a cargo del equipo.
