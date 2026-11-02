// Cliente mínimo de la API: añade el JWT y normaliza los errores.
const API = '/api';

const Sesion = {
  token: () => localStorage.getItem('token'),
  usuario: () => JSON.parse(localStorage.getItem('usuario') || 'null'),
  guardar(token, usuario) {
    localStorage.setItem('token', token);
    localStorage.setItem('usuario', JSON.stringify(usuario));
  },
  cerrar() {
    localStorage.removeItem('token');
    localStorage.removeItem('usuario');
    location.href = 'index.html';
  },
};

async function api(ruta, { method = 'GET', body } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (Sesion.token()) headers.Authorization = `Bearer ${Sesion.token()}`;

  let res;
  try {
    res = await fetch(API + ruta, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  } catch {
    throw new Error('No se pudo conectar con el servidor');
  }

  // Sesión vencida (en login el 401 significa credenciales inválidas, se muestra tal cual).
  if (res.status === 401 && !ruta.startsWith('/auth/login')) Sesion.cerrar();

  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const e = data?.error;
    const detalle = Array.isArray(e?.details) && e.details.length
      ? ': ' + e.details.map((d) => (typeof d === 'string' ? d : d.message || JSON.stringify(d))).join('; ')
      : '';
    throw new Error((e?.message || `Error ${res.status}`) + detalle);
  }
  return data;
}
