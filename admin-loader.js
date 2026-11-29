// Se registra antes de cargar el SDK: ningún formulario debe navegar enviando datos.
for (const form of document.querySelectorAll('form')) {
  form.addEventListener('submit', event => event.preventDefault());
}

try {
  await import('./admin.js?v=secure-save-1');
} catch {
  document.querySelector('#login-fields').disabled = true;
  document.querySelector('#product-fields').disabled = true;
  document.querySelector('#panel').hidden = true;
  document.querySelector('#status').textContent = 'No pudimos cargar el acceso seguro. Revisá tu conexión y actualizá la página. No se enviaron tus credenciales mediante el formulario.';
}
