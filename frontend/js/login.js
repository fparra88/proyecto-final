if (Sesion.token()) location.replace('app.html');

const form = document.getElementById('login-form');
const errorBox = document.getElementById('error');
const submit = document.getElementById('submit');

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  errorBox.hidden = true;

  const email = form.email.value.trim();
  const password = form.password.value;
  if (!email || !password) {
    errorBox.textContent = 'Ingresa tu correo y contraseña';
    errorBox.hidden = false;
    return;
  }

  submit.disabled = true;
  submit.textContent = 'Entrando…';
  try {
    const { token, usuario } = await api('/auth/login', { method: 'POST', body: { email, password } });
    Sesion.guardar(token, usuario);
    location.href = 'app.html';
  } catch (err) {
    errorBox.textContent = err.message;
    errorBox.hidden = false;
    submit.disabled = false;
    submit.textContent = 'Entrar';
  }
});

const pass = document.getElementById('password');
const toggle = document.getElementById('toggle-pass');
toggle.addEventListener('click', () => {
  const ver = pass.type === 'password';
  pass.type = ver ? 'text' : 'password';
  toggle.textContent = ver ? 'Ocultar' : 'Mostrar';
  toggle.setAttribute('aria-label', ver ? 'Ocultar contraseña' : 'Mostrar contraseña');
});
