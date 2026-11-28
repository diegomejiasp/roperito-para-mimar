import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.8/+esm';
import { photoPaths, validateFiles, PHOTO_TYPES } from './photos.mjs';
const config = window.STORE_CONFIG;
const status = document.querySelector('#status'), login = document.querySelector('#login'), panel = document.querySelector('#panel'), form = document.querySelector('#product-form'), output = document.querySelector('#admin-products');
const previews = document.querySelector('#photo-previews');
let client, editing = null, draft = [], ready = false;
const say = message => { status.textContent = message; };
const imageUrl = path => `${config.url}/storage/v1/object/public/product-images/${path}`;
function clearDraft() { draft.forEach(item => { if (item.url) URL.revokeObjectURL(item.url); }); draft = []; }
function resetForm() { clearDraft(); editing = null; form.reset(); renderPhotos(); document.querySelector('#form-title').textContent = 'Agregar una prenda'; document.querySelector('#cancel').hidden = true; }
function busy(value) { document.querySelector('#product-fields').disabled = value; document.querySelector('#logout').disabled = value; output.querySelectorAll('button').forEach(button => { button.disabled = value || !ready; }); }
function renderPhotos() {
  previews.replaceChildren();
  draft.forEach((item, index) => {
    const box = document.createElement('div'), img = document.createElement('img'), caption = document.createElement('p');
    box.className = 'photo-preview'; img.src = item.url || imageUrl(item.path); img.alt = `Foto ${index + 1} de la prenda`;
    caption.textContent = index === 0 ? 'Portada' : `Foto ${index + 1}`;
    const remove = document.createElement('button'); remove.type = 'button'; remove.textContent = 'Quitar'; remove.setAttribute('aria-label', `Quitar foto ${index + 1}`);
    remove.onclick = () => { if (item.url) URL.revokeObjectURL(item.url); draft.splice(index, 1); renderPhotos(); };
    box.append(img, caption, remove);
    if (index > 0) { const cover = document.createElement('button'); cover.type = 'button'; cover.textContent = 'Usar de portada'; cover.onclick = () => { draft.splice(index, 1); draft.unshift(item); renderPhotos(); }; box.append(cover); }
    previews.append(box);
  });
}
form.elements.photo.addEventListener('change', () => {
  const files = [...form.elements.photo.files];
  try { validateFiles(files, draft.length); files.forEach(file => draft.push({ file, url: URL.createObjectURL(file) })); renderPhotos(); say('Fotos seleccionadas. Tocá Guardar prenda para publicarlas.'); } catch (error) { say(error.message); }
  form.elements.photo.value = '';
});
async function refresh() {
  const { data, error } = await client.from('products').select('*').order('created_at', { ascending: false });
  if (error) throw Error('No pudimos cargar las prendas. Actualizá la página para volver a intentar.');
  output.replaceChildren(); if (!data.length) output.textContent = 'Todavía no hay prendas cargadas.';
  data.forEach(p => {
    const row = document.createElement('div'); row.className = 'admin-row';
    const title = document.createElement('p'); title.textContent = `${p.name} · ${p.size} · $${p.price} · ${photoPaths(p).length} foto(s)`;
    const edit = document.createElement('button'); edit.type = 'button'; edit.textContent = 'Editar'; edit.disabled = !ready;
    edit.onclick = () => { resetForm(); editing = p; draft = photoPaths(p).map(path => ({ path })); renderPhotos(); for (const key of ['name', 'size', 'category', 'price']) form.elements[key].value = p[key]; document.querySelector('#form-title').textContent = 'Editar prenda'; document.querySelector('#cancel').hidden = false; form.scrollIntoView({ behavior: 'smooth' }); };
    const remove = document.createElement('button'); remove.type = 'button'; remove.textContent = 'Eliminar'; remove.disabled = !ready;
    remove.onclick = async () => {
      if (!confirm(`¿Eliminar ${p.name} y todas sus fotos del catálogo?`)) return;
      busy(true);
      try {
        const result = await client.from('products').delete().eq('id', p.id).select('id');
        if (result.error || !result.data?.length) throw Error('No se pudo eliminar la prenda.');
        if (editing?.id === p.id) resetForm();
        const paths = photoPaths(p); const deleted = paths.length ? await client.storage.from('product-images').remove(paths) : {};
        say(deleted.error ? 'Prenda eliminada; no se pudieron eliminar todas sus fotos del almacenamiento.' : 'Prenda eliminada.');
        await refresh();
      } catch (error) { say(error.message || 'Ocurrió un error al eliminar.'); } finally { busy(false); }
    };
    row.append(title, edit, remove); output.append(row);
  });
}
async function setSession(session) {
  login.hidden = !!session; panel.hidden = !session;
  if (!session) return;
  const check = await client.from('products').select('image_paths').limit(0);
  ready = !check.error; form.hidden = !ready;
  if (!ready) say('Falta completar la actualización de fotos en Supabase.');
  try { await refresh(); } catch (error) { say(error.message); }
}
if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(config.url) || !config.key) { say('La tienda todavía no está configurada.'); login.hidden = true; } else {
  client = createClient(config.url, config.key);
  try { const { data } = await client.auth.getSession(); await setSession(data.session); } catch { say('No pudimos conectar. Actualizá la página.'); }
  login.addEventListener('submit', async e => {
    e.preventDefault(); const button = login.querySelector('button'); button.disabled = true;
    try { const { data, error } = await client.auth.signInWithPassword({ email: login.elements.email.value.trim(), password: login.elements.password.value }); if (error) throw Error(); say('Sesión iniciada.'); await setSession(data.session); } catch { say('No pudimos ingresar. Revisá tus datos y la conexión.'); } finally { login.elements.password.value = ''; button.disabled = false; }
  });
  document.querySelector('#logout').onclick = async () => { const { error } = await client.auth.signOut(); if (error) { say('No pudimos cerrar la sesión. Intentá nuevamente.'); return; } resetForm(); await setSession(null); say('Sesión cerrada.'); };
  document.querySelector('#cancel').onclick = resetForm;
  form.addEventListener('submit', async e => {
    e.preventDefault(); if (!ready) return; busy(true); const uploaded = []; let committed = false;
    try {
      if (!draft.length) throw Error('Elegí al menos una foto para la prenda.');
      validateFiles(draft.filter(item => item.file).map(item => item.file), draft.filter(item => item.path).length);
      const values = { name: form.elements.name.value.trim(), size: form.elements.size.value.trim(), category: form.elements.category.value, price: Number(form.elements.price.value) };
      if (!values.name || !values.size) throw Error('Completá el nombre y el talle.');
      const paths = [];
      for (const item of draft) {
        if (item.path) { paths.push(item.path); continue; }
        say(`Subiendo foto ${paths.length + 1} de ${draft.length}…`);
        const path = `${crypto.randomUUID()}.${PHOTO_TYPES[item.file.type]}`;
        const result = await client.storage.from('product-images').upload(path, item.file, { contentType: item.file.type, upsert: false });
        if (result.error) throw Error('No pudimos subir una foto. Revisá tu conexión e intentá nuevamente.');
        uploaded.push(path); paths.push(path);
      }
      values.image_paths = paths; values.image_path = paths[0];
      const result = editing ? await client.from('products').update(values).eq('id', editing.id).select('id') : await client.from('products').insert(values).select('id');
      if (result.error || !result.data?.length) throw Error('No pudimos guardar la prenda. Verificá tu conexión y permisos.');
      committed = true;
      const removedPaths = editing ? photoPaths(editing).filter(path => !paths.includes(path)) : [];
      const cleanup = removedPaths.length ? await client.storage.from('product-images').remove(removedPaths) : {};
      resetForm(); say(cleanup.error ? 'Prenda guardada; no se pudieron eliminar algunas fotos anteriores del almacenamiento.' : 'Prenda guardada con todas sus fotos.');
      await refresh();
    } catch (error) {
      let cleanup;
      if (!committed && uploaded.length) cleanup = await client.storage.from('product-images').remove(uploaded);
      say((error.message || 'Ocurrió un error. Intentá nuevamente.') + (cleanup?.error ? ' No se pudieron limpiar algunas fotos subidas.' : ''));
    } finally { busy(false); }
  });
}
