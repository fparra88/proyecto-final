if (!Sesion.token()) location.replace('index.html');

let usuario = Sesion.usuario();
let esAdmin = usuario?.rol === 'admin';

// Flujo de estados (espejo de TRANSICIONES en models/servicio.js; el servidor valida de todos modos).
const TRANSICIONES = {
  recibido: ['diagnostico', 'cancelado'],
  diagnostico: ['en_reparacion', 'cancelado'],
  en_reparacion: ['listo', 'cancelado'],
  listo: ['entregado'],
  entregado: [],
  cancelado: [],
};
const ETIQUETA = {
  recibido: 'Recibido', diagnostico: 'Diagnóstico', en_reparacion: 'En reparación',
  listo: 'Listo', entregado: 'Entregado', cancelado: 'Cancelado',
};

const TAM_PAGINA = 10;
const estado = { vista: 'servicios', datos: [], clientes: [], vehiculos: [], pagina: 1 };

// ---------- Utilidades DOM ----------
// Crea elementos con textContent (nunca innerHTML) para evitar XSS con datos del servidor.
function h(tag, attrs = {}, ...hijos) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v === true) el.setAttribute(k, '');
    else if (v !== false && v != null) el.setAttribute(k, v);
  }
  for (const hijo of hijos.flat()) if (hijo != null) el.append(hijo);
  return el;
}

function toast(msg, tipo = '') {
  const t = h('div', { class: `toast ${tipo}` }, msg);
  document.getElementById('toasts').append(t);
  setTimeout(() => t.remove(), 3500);
}

const fecha = (iso) => (iso ? new Date(iso).toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' }) : '—');
const badge = (e) => h('span', { class: `estado estado-${e}` }, ETIQUETA[e] || e);

// ---------- Modal ----------
function abrirModal(titulo, contenido) {
  cerrarModal();
  const cerrar = (e) => { if (e.key === 'Escape') cerrarModal(); };
  const backdrop = h('div', { class: 'modal-backdrop', onmousedown: (e) => { if (e.target === backdrop) cerrarModal(); } },
    h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': titulo }, h('h2', {}, titulo), contenido));
  backdrop._esc = cerrar;
  document.addEventListener('keydown', cerrar);
  document.getElementById('modal-root').append(backdrop);
  backdrop.querySelector('input, select, textarea, button')?.focus();
}

function cerrarModal() {
  const b = document.querySelector('.modal-backdrop');
  if (!b) return;
  document.removeEventListener('keydown', b._esc);
  b.remove();
}

function confirmar(texto) {
  return new Promise((resolve) => {
    const fin = (v) => { cerrarModal(); resolve(v); };
    abrirModal('Confirmar', h('div', {},
      h('p', {}, texto),
      h('div', { class: 'modal-actions' },
        h('button', { class: 'btn btn-secondary', onclick: () => fin(false) }, 'Cancelar'),
        h('button', { class: 'btn btn-danger', onclick: () => fin(true) }, 'Eliminar'))));
  });
}

// ---------- Formularios genéricos ----------
// campo: { name, label, type, required, options:[{value,label}], full }
function formulario(campos, valores, alGuardar) {
  const err = h('div', { class: 'alert', role: 'alert', hidden: true });
  const form = h('form', { novalidate: true });
  const grid = h('div', { class: 'form-grid' });

  for (const c of campos) {
    const id = `f-${c.name}`;
    let input;
    if (c.type === 'select') {
      input = h('select', { id, name: c.name },
        h('option', { value: '' }, 'Selecciona…'),
        c.options.map((o) => h('option', { value: o.value }, o.label)));
    } else if (c.type === 'textarea') {
      input = h('textarea', { id, name: c.name, rows: 3 });
    } else {
      input = h('input', { id, name: c.name, type: c.type || 'text', min: c.min, max: c.max });
    }
    if (valores[c.name] != null) input.value = valores[c.name];
    const extra = [];
    if (c.boton) {
      const hint = h('small', { class: 'hint' });
      const btn = h('button', { class: 'btn btn-secondary btn-sm', type: 'button', onclick: async () => {
        err.hidden = true;
        hint.textContent = '';
        btn.disabled = true;
        try {
          hint.textContent = await c.boton.alClick(form) || '';
        } catch (ex) {
          err.textContent = ex.message;
          err.hidden = false;
        } finally { btn.disabled = false; }
      } }, c.boton.texto);
      extra.push(btn, hint);
    }
    grid.append(h('div', { class: 'field', style: c.full ? 'grid-column: 1 / -1' : null },
      h('label', { for: id }, c.label + (c.required ? ' *' : '')), input, extra));
  }

  const guardar = h('button', { class: 'btn', type: 'submit' }, 'Guardar');
  form.append(err, grid, h('div', { class: 'modal-actions' },
    h('button', { class: 'btn btn-secondary', type: 'button', onclick: cerrarModal }, 'Cancelar'), guardar));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    err.hidden = true;
    const datos = {};
    for (const c of campos) {
      const v = form.elements[c.name].value.trim();
      if (c.required && !v) {
        err.textContent = `${c.label} es obligatorio`;
        err.hidden = false;
        form.elements[c.name].focus();
        return;
      }
      if (v !== '') datos[c.name] = c.type === 'number' || c.type === 'select' && c.int ? Number(v) : v;
    }
    guardar.disabled = true;
    try {
      await alGuardar(datos);
      cerrarModal();
    } catch (ex) {
      err.textContent = ex.message;
      err.hidden = false;
      guardar.disabled = false;
    }
  });
  return form;
}

// Consulta la API externa (NHTSA vPIC, vía backend) y rellena marca, modelo y año.
async function decodificarVin(form) {
  const vin = form.elements.vin.value.trim().toUpperCase();
  if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(vin)) throw new Error('Ingresa un VIN de 17 caracteres (sin I, O, Q)');
  const d = await api(`/vin/${vin}`);
  form.elements.vin.value = vin;
  form.elements.marca.value = d.marca;
  form.elements.modelo.value = d.modelo;
  if (d.anio) form.elements.anio.value = d.anio;
  const info = [d.carroceria, d.combustible, d.cilindros && `${d.cilindros} cilindros`, d.pais_origen].filter(Boolean).join(' · ');
  return `Datos obtenidos de NHTSA${info ? ': ' + info : ''}${d.advertencia ? ` (aviso: ${d.advertencia})` : ''}`;
}

// ---------- Definición de vistas ----------
const nombreCliente = (id) => estado.clientes.find((c) => c.id === id)?.nombre ?? `#${id}`;

const VISTAS = {
  clientes: {
    titulo: 'Clientes', subtitulo: 'Directorio', nuevo: 'Nuevo cliente', ruta: '/clientes', singular: 'cliente',
    columnas: [['Nombre', (r) => r.nombre], ['Teléfono', (r) => r.telefono], ['Email', (r) => r.email || '—'], ['Dirección', (r) => r.direccion || '—']],
    campos: () => [
      { name: 'nombre', label: 'Nombre', required: true },
      { name: 'telefono', label: 'Teléfono', type: 'tel', required: true },
      { name: 'email', label: 'Email', type: 'email' },
      { name: 'direccion', label: 'Dirección', full: true },
    ],
  },
  vehiculos: {
    titulo: 'Vehículos', subtitulo: 'Flota registrada', nuevo: 'Nuevo vehículo', ruta: '/vehiculos', singular: 'vehículo',
    columnas: [['Placa', (r) => r.placa], ['Vehículo', (r) => `${r.marca} ${r.modelo} ${r.anio}`], ['Color', (r) => r.color || '—'],
      ['Km', (r) => r.kilometraje.toLocaleString()], ['Cliente', (r) => nombreCliente(r.cliente_id)]],
    campos: () => [
      { name: 'cliente_id', label: 'Cliente', type: 'select', int: true, required: true, full: true,
        options: estado.clientes.map((c) => ({ value: c.id, label: c.nombre })) },
      { name: 'placa', label: 'Placa', required: true },
      { name: 'vin', label: 'VIN (17 caracteres)', full: true,
        boton: { texto: 'Autocompletar con VIN', alClick: decodificarVin } },
      { name: 'marca', label: 'Marca', required: true },
      { name: 'modelo', label: 'Modelo', required: true },
      { name: 'anio', label: 'Año', type: 'number', required: true },
      { name: 'color', label: 'Color' },
      { name: 'kilometraje', label: 'Kilometraje', type: 'number', min: 0 },
    ],
  },
  usuarios: {
    titulo: 'Usuarios', subtitulo: 'Acceso al sistema (solo administrador)', nuevo: 'Nuevo usuario', ruta: '/auth/usuarios', rutaCrear: '/auth/register',
    singular: 'usuario', soloCrear: true, soloAdmin: true,
    columnas: [['Nombre', (r) => r.nombre], ['Email', (r) => r.email], ['Rol', (r) => r.rol], ['Alta', (r) => fecha(r.created_at)]],
    campos: () => [
      { name: 'nombre', label: 'Nombre', required: true },
      { name: 'email', label: 'Email', type: 'email', required: true },
      { name: 'password', label: 'Contraseña (mín. 8 caracteres)', type: 'password', required: true },
      { name: 'rol', label: 'Rol', type: 'select', required: true,
        options: [{ value: 'recepcionista', label: 'Recepcionista' }, { value: 'admin', label: 'Administrador' }] },
    ],
  },
  servicios: {
    titulo: 'Servicios', subtitulo: 'Taller', nuevo: 'Recibir vehículo', ruta: '/servicios', singular: 'servicio',
    columnas: [['#', (r) => r.id], ['Vehículo', (r) => `${r.placa} · ${r.marca} ${r.modelo}`], ['Cliente', (r) => r.cliente_nombre],
      ['Descripción', (r) => r.descripcion], ['Estado', (r) => badge(r.estado)], ['Recepción', (r) => fecha(r.fecha_recepcion)]],
    campos: (editando) => [
      ...(editando ? [] : [{ name: 'vehiculo_id', label: 'Vehículo', type: 'select', int: true, required: true, full: true,
        options: estado.vehiculos.map((v) => ({ value: v.id, label: `${v.placa} · ${v.marca} ${v.modelo} (${nombreCliente(v.cliente_id)})` })) }]),
      { name: 'descripcion', label: 'Motivo del servicio', type: 'textarea', required: true, full: true },
      { name: 'kilometraje_ingreso', label: 'Kilometraje de ingreso', type: 'number', required: true, min: 0 },
      { name: 'nivel_combustible', label: 'Combustible', type: 'select',
        options: ['vacio', '1/4', '1/2', '3/4', 'lleno'].map((v) => ({ value: v, label: v })) },
      { name: 'observaciones', label: 'Observaciones', type: 'textarea', full: true },
    ],
  },
};

// ---------- Render ----------
async function cargar() {
  const v = VISTAS[estado.vista];
  const ruta = v.ruta;
  try {
    // Clientes y vehículos se necesitan para resolver nombres y llenar selects.
    const [datos, clientes, vehiculos] = await Promise.all([
      api(ruta),
      ['clientes', 'usuarios'].includes(estado.vista) ? null : api('/clientes'),
      estado.vista === 'servicios' ? api('/vehiculos') : null,
    ]);
    estado.datos = datos;
    if (clientes) estado.clientes = clientes; else if (estado.vista === 'clientes') estado.clientes = datos;
    if (vehiculos) estado.vehiculos = vehiculos;
    render();
  } catch (e) {
    toast(e.message, 'error');
  }
}

function accionesDe(r) {
  const v = VISTAS[estado.vista];
  const btns = [];
  if (estado.vista === 'servicios') {
    btns.push(h('button', { class: 'btn btn-secondary btn-sm', onclick: () => verHistorial(r) }, 'Historial'));
    for (const sig of TRANSICIONES[r.estado]) {
      btns.push(h('button', { class: `btn btn-sm ${sig === 'cancelado' ? 'btn-secondary' : ''}`, onclick: () => cambiarEstado(r, sig) },
        sig === 'cancelado' ? 'Cancelar' : `→ ${ETIQUETA[sig]}`));
    }
  }
  btns.push(h('button', { class: 'btn btn-secondary btn-sm', onclick: () => editar(r) }, 'Editar'));
  if (esAdmin) btns.push(h('button', { class: 'btn btn-danger btn-sm', onclick: () => eliminar(r) }, 'Eliminar'));
  return h('td', { class: 'actions' }, btns);
}

function render() {
  const v = VISTAS[estado.vista];
  const q = document.getElementById('buscar').value.trim().toLowerCase();
  const fe = estado.vista === 'servicios' ? filtroEstado.value : '';
  const filas = estado.datos.filter((r) => (!fe || r.estado === fe)
    && (!q || JSON.stringify(Object.values(r)).toLowerCase().includes(q)
      || (estado.vista === 'vehiculos' && nombreCliente(r.cliente_id).toLowerCase().includes(q))));

  document.getElementById('conteo').textContent = `${filas.length} de ${estado.datos.length} registros`;
  renderStats();

  const paginas = Math.max(1, Math.ceil(filas.length / TAM_PAGINA));
  estado.pagina = Math.min(estado.pagina, paginas);
  const visibles = filas.slice((estado.pagina - 1) * TAM_PAGINA, estado.pagina * TAM_PAGINA);
  renderPager(paginas);

  const tabla = document.getElementById('tabla');
  tabla.replaceChildren(
    h('thead', {}, h('tr', {}, v.columnas.map(([t]) => h('th', {}, t)), v.soloCrear ? null : h('th', {}, 'Acciones'))),
    h('tbody', {}, visibles.length
      ? visibles.map((r) => h('tr', {}, v.columnas.map(([, fn]) => h('td', {}, fn(r))), v.soloCrear ? null : accionesDe(r)))
      : h('tr', {}, h('td', { class: 'empty', colspan: v.columnas.length + 1 }, 'Sin registros'))));
}

function renderPager(paginas) {
  const ir = (p) => () => { estado.pagina = p; render(); };
  document.getElementById('pager').replaceChildren(
    ...(paginas > 1 ? [
      h('button', { class: 'btn btn-secondary btn-sm', disabled: estado.pagina === 1, onclick: ir(estado.pagina - 1) }, '← Anterior'),
      h('span', {}, `Página ${estado.pagina} de ${paginas}`),
      h('button', { class: 'btn btn-secondary btn-sm', disabled: estado.pagina === paginas, onclick: ir(estado.pagina + 1) }, 'Siguiente →'),
    ] : []));
}

function renderStats() {
  const cont = document.getElementById('stats');
  cont.hidden = estado.vista !== 'servicios';
  if (cont.hidden) return;
  const n = (...es) => estado.datos.filter((s) => es.includes(s.estado)).length;
  const tarjetas = [
    ['', n('recibido', 'diagnostico', 'en_reparacion'), 'En proceso'],
    ['ok', n('listo'), 'Listos para entregar'],
    ['accent', n('recibido'), 'Recién recibidos'],
    ['', estado.datos.length, 'Servicios totales'],
  ];
  cont.replaceChildren(...tarjetas.map(([clase, num, label]) =>
    h('div', { class: `stat ${clase}` }, h('div', { class: 'stat-num' }, String(num)), h('div', { class: 'stat-label' }, label))));
}

// ---------- Acciones ----------
function editar(r) {
  const v = VISTAS[estado.vista];
  const esNuevo = !r;
  abrirModal(esNuevo ? v.nuevo : `Editar ${v.singular}`,
    formulario(v.campos(!esNuevo), r || {}, async (datos) => {
      await api(esNuevo ? (v.rutaCrear || v.ruta) : `${v.ruta}/${r.id}`, { method: esNuevo ? 'POST' : 'PUT', body: datos });
      toast(esNuevo ? 'Registro creado' : 'Registro actualizado', 'ok');
      await cargar();
    }));
}

async function eliminar(r) {
  const v = VISTAS[estado.vista];
  if (!(await confirmar(`¿Eliminar este ${v.singular}? Esta acción no se puede deshacer.`))) return;
  try {
    await api(`${v.ruta}/${r.id}`, { method: 'DELETE' });
    estado.datos = estado.datos.filter((x) => x.id !== r.id); // se quita de la lista sin recargar
    render();
    toast('Registro eliminado', 'ok');
  } catch (e) {
    toast(e.message, 'error');
  }
}

function cambiarEstado(r, nuevo) {
  const nota = h('input', { id: 'nota', maxlength: 500, placeholder: 'Opcional' });
  const err = h('div', { class: 'alert', hidden: true });
  const ok = h('button', { class: 'btn', onclick: async () => {
    try {
      await api(`/servicios/${r.id}/estado`, { method: 'PATCH', body: { estado: nuevo, ...(nota.value.trim() && { nota: nota.value.trim() }) } });
      cerrarModal();
      toast(`Servicio #${r.id}: ${ETIQUETA[nuevo]}`, 'ok');
      await cargar();
    } catch (e) { err.textContent = e.message; err.hidden = false; }
  } }, 'Confirmar');
  abrirModal(`Cambiar a "${ETIQUETA[nuevo]}"`, h('div', {}, err,
    h('div', { class: 'field' }, h('label', { for: 'nota' }, 'Nota'), nota),
    h('div', { class: 'modal-actions' }, h('button', { class: 'btn btn-secondary', onclick: cerrarModal }, 'Cancelar'), ok)));
}

async function verHistorial(r) {
  try {
    const items = await api(`/servicios/${r.id}/historial`);
    abrirModal(`Historial del servicio #${r.id}`, h('div', {},
      h('ul', { class: 'timeline' }, items.map((i) => h('li', {},
        badge(i.estado), i.nota ? ` ${i.nota}` : '',
        h('small', {}, `${fecha(i.fecha)}${i.usuario ? ' · ' + i.usuario : ''}`)))),
      h('div', { class: 'modal-actions' }, h('button', { class: 'btn btn-secondary', onclick: cerrarModal }, 'Cerrar'))));
  } catch (e) { toast(e.message, 'error'); }
}

// ---------- Inicio ----------
const filtroEstado = document.getElementById('filtro-estado');
filtroEstado.append(h('option', { value: '' }, 'Todos los estados'),
  Object.entries(ETIQUETA).map(([k, t]) => h('option', { value: k }, t)));

// ---------- Router (hash): #/servicios, #/vehiculos, #/clientes, #/usuarios ----------
function mostrarVista(nombre) {
  estado.vista = nombre;
  const v = VISTAS[nombre];
  document.querySelectorAll('.tab').forEach((t) => {
    if (t.dataset.vista === nombre) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current');
  });
  document.title = `${v.titulo} · SamEva Services`;
  document.getElementById('titulo').textContent = v.titulo;
  document.getElementById('subtitulo').textContent = v.subtitulo;
  document.getElementById('nuevo').textContent = `+ ${v.nuevo}`;
  document.getElementById('buscar').value = '';
  filtroEstado.hidden = nombre !== 'servicios';
  filtroEstado.value = '';
  estado.pagina = 1;
  cargar();
}

function enrutar() {
  const nombre = location.hash.replace(/^#\//, '');
  const v = VISTAS[nombre];
  if (!v) { location.replace('#/servicios'); return; }
  // Guarda de rol: el servidor también lo impone (403); esto evita mostrar una vista vacía.
  if (v.soloAdmin && !esAdmin) {
    toast('No tienes permisos para esa sección', 'error');
    location.replace('#/servicios');
    return;
  }
  mostrarVista(nombre);
}

const pintarUsuario = () => {
  document.getElementById('user-name').textContent = usuario?.nombre ?? '';
  document.getElementById('user-rol').textContent = usuario?.rol ?? '';
  document.getElementById('user-avatar').textContent = (usuario?.nombre ?? '?').trim().charAt(0).toUpperCase();
  document.querySelectorAll('[data-solo-admin]').forEach((el) => { el.hidden = !esAdmin; });
};

window.addEventListener('hashchange', enrutar);
document.getElementById('buscar').addEventListener('input', () => { estado.pagina = 1; render(); });
filtroEstado.addEventListener('change', () => { estado.pagina = 1; render(); });
document.getElementById('nuevo').addEventListener('click', () => editar(null));
document.getElementById('logout').addEventListener('click', Sesion.cerrar);
pintarUsuario();

// Valida el token contra el servidor (puede haber expirado o cambiado el rol) y arranca el router.
api('/auth/me')
  .then((u) => {
    usuario = { id: u.id, nombre: u.nombre, email: u.email, rol: u.rol };
    esAdmin = u.rol === 'admin';
    Sesion.guardar(Sesion.token(), usuario);
    pintarUsuario();
    enrutar();
  })
  .catch((e) => toast(e.message, 'error'));
