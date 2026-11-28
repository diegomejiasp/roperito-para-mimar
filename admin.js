import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.8/+esm';
const config = window.STORE_CONFIG;
const status = document.querySelector('#status'), login = document.querySelector('#login'), panel = document.querySelector('#panel'), form = document.querySelector('#product-form'), output = document.querySelector('#admin-products');
let client, editing = null;
const say = message => { status.textContent = message; };
function resetForm() { editing = null; form.reset(); document.querySelector('#form-title').textContent = 'Agregar una prenda'; document.querySelector('#cancel').hidden = true; }
async function refresh() {
  const { data, error } = await client.from('products').select('*').order('created_at', { ascending: false });
  if (error) { say('No pudimos cargar las prendas.'); return; }
  output.replaceChildren();
  if (!data.length) output.textContent = 'Todavía no hay prendas cargadas.';
  data.forEach(p => {
    const row = document.createElement('div'); row.className = 'admin-row';
    const title = document.createElement('p'); title.textContent = `${p.name} · ${p.size} · $${p.price}`;
    const edit = document.createElement('button'); edit.type = 'button'; edit.textContent = 'Editar'; edit.onclick = () => { editing = p; for (const key of ['name', 'size', 'category', 'price']) form.elements[key].value = p[key]; document.querySelector('#form-title').textContent = 'Editar prenda'; document.querySelector('#cancel').hidden = false; form.scrollIntoView({ behavior: 'smooth' }); };
    const remove = document.createElement('button'); remove.type = 'button'; remove.textContent = 'Eliminar'; remove.onclick = async () => { if (!confirm(`¿Eliminar ${p.name} del catálogo?`)) return; remove.disabled = true; const result = await client.from('products').delete().eq('id', p.id).select('id'); if (result.error || !result.data.length) { say('No se pudo eliminar la prenda.'); remove.disabled = false; return; } if (p.image_path) { const deleted = await client.storage.from('product-images').remove([p.image_path]); if (deleted.error) say('Prenda eliminada; no se pudo eliminar su foto.'); } if (editing?.id === p.id) resetForm(); await refresh(); };
    row.append(title, edit, remove); output.append(row);
  });
}
async function setSession(session) { login.hidden = !!session; panel.hidden = !session; if (session) await refresh(); }
if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(config.url) || !config.key) { say('La tienda todavía no está configurada.'); login.hidden = true; } else {
  client = createClient(config.url, config.key);
  const { data } = await client.auth.getSession(); await setSession(data.session);
  login.addEventListener('submit', async e => { e.preventDefault(); const button = login.querySelector('button'); button.disabled = true; const { data, error } = await client.auth.signInWithPassword({ email: login.elements.email.value.trim(), password: login.elements.password.value }); login.elements.password.value = ''; button.disabled = false; if (error) { say('No pudimos ingresar. Revisá tus datos.'); return; } say('Sesión iniciada.'); await setSession(data.session); });
  document.querySelector('#logout').onclick = async () => { await client.auth.signOut(); resetForm(); await setSession(null); say('Sesión cerrada.'); };
  document.querySelector('#cancel').onclick = resetForm;
  form.addEventListener('submit', async e => {
    e.preventDefault(); const button = form.querySelector('[type=submit]'); button.disabled = true; let uploaded = null;
    try {
      const file = form.elements.photo.files[0]; let imagePath = editing?.image_path || null;
      if (!editing && !file) throw Error('Elegí una foto para la prenda.');
      if (file) { const types = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }; if (!types[file.type] || file.size > 5 * 1024 * 1024) throw Error('La foto debe ser JPG, PNG o WebP y pesar hasta 5 MB.'); uploaded = `${crypto.randomUUID()}.${types[file.type]}`; const result = await client.storage.from('product-images').upload(uploaded, file, { contentType: file.type, upsert: false }); if (result.error) throw Error('No pudimos subir la foto.'); imagePath = uploaded; }
      const values = { name: form.elements.name.value.trim(), size: form.elements.size.value.trim(), category: form.elements.category.value, price: Number(form.elements.price.value), image_path: imagePath };
      if (!values.name || !values.size) throw Error('Completá el nombre y el talle.');
      const result = editing ? await client.from('products').update(values).eq('id', editing.id).select('id') : await client.from('products').insert(values).select('id');
      if (result.error || !result.data.length) throw Error('No pudimos guardar la prenda. Verificá tus permisos.');
      if (uploaded && editing?.image_path) { const removed = await client.storage.from('product-images').remove([editing.image_path]); if (removed.error) say('Prenda guardada; no se pudo eliminar la foto anterior.'); else say('Prenda guardada.'); } else say('Prenda guardada.');
      resetForm(); await refresh();
    } catch (error) { if (uploaded) await client.storage.from('product-images').remove([uploaded]); say(error.message || 'Ocurrió un error. Intentá nuevamente.'); } finally { button.disabled = false; }
  });
}
