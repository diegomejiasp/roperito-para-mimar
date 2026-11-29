import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.8/+esm';
import { photoPaths, validateFiles, PHOTO_TYPES } from './photos.mjs';
import { commitProductSave, verifyProductSave } from './product-save.mjs';
import { optimizePhoto } from './image-optimizer.mjs';
const config = window.STORE_CONFIG;
const status = document.querySelector('#status'), login = document.querySelector('#login'), panel = document.querySelector('#panel'), form = document.querySelector('#product-form'), output = document.querySelector('#admin-products');
const previews = document.querySelector('#photo-previews');
let client, editing = null, draft = [], ready = false, working = false, pending = null, sessionUserId = null;
const pendingKey = `roperito-pending-save:${config.url}`;
const say = message => { status.textContent = message; };
const imageUrl = path => `${config.url}/storage/v1/object/public/product-images/${path}`;
function clearDraft() { draft.forEach(item => { if (item.url) URL.revokeObjectURL(item.url); }); draft = []; }
function resetForm() { clearDraft(); editing = null; form.reset(); renderPhotos(); document.querySelector('#form-title').textContent = 'Agregar una prenda'; document.querySelector('#cancel').hidden = true; }
function updateControls() {
  const blocked = working || !!pending || !ready;
  document.querySelector('#product-fields').disabled = blocked;
  document.querySelector('#logout').disabled = working;
  document.querySelector('#optimize-photos').disabled = blocked;
  output.querySelectorAll('button').forEach(button => { button.disabled = blocked; });
  document.querySelector('#pending-save').hidden = !pending;
  for (const id of ['verify-save', 'retry-save', 'close-verification']) document.querySelector(`#${id}`).disabled = working || !ready;
}
function busy(value) { working = value; updateControls(); }
function rememberOperation(operation) {
  // Guardar antes de escribir: permite recuperar el mismo ID después de actualizar.
  sessionStorage.setItem(pendingKey, JSON.stringify(operation));
  pending = operation; updateControls();
}
function forgetOperation() {
  try { sessionStorage.removeItem(pendingKey); pending = null; updateControls(); return true; }
  catch { say('La prenda está guardada, pero no pudimos cerrar la comprobación. Verificá nuevamente antes de cargar otra.'); return false; }
}
async function finishSave(operation) {
  // Llegar aquí requiere confirmación de la escritura o lectura del mismo producto.
  if (!forgetOperation()) return;
  resetForm(); let message = 'Prenda guardada con todas sus fotos.';
  const removedPaths = operation.previousPaths.filter(path => !operation.values.image_paths.includes(path));
  if (removedPaths.length) {
    try { const result = await client.storage.from('product-images').remove(removedPaths); if (result.error) throw result.error; }
    catch { message += ' No se pudieron limpiar algunas fotos anteriores del almacenamiento.'; }
  }
  try { await refresh(); } catch { message += ' No pudimos actualizar la lista; recargá la página.'; }
  say(message);
}
async function showSaveResult(operation, result) {
  document.querySelector('#retry-save').hidden = result.state !== 'absent';
  document.querySelector('#close-verification').hidden = result.state !== 'different';
  if (result.state === 'confirmed') { await finishSave(operation); return; }
  if (result.state === 'different') say('La prenda existe con otros datos. No sobrescribimos los cambios ni borramos las fotos. Revisá el catálogo y continuá con su versión actual.');
  else if (result.state === 'absent') say('Todavía no encontramos la prenda. Podés reintentar el mismo guardado: se usará el mismo identificador para evitar duplicados. Conservamos las fotos.');
  else say('No pudimos confirmar el guardado. Conservamos las fotos. Cuando vuelva la conexión, tocá Verificar guardado antes de cargar otra vez la prenda.');
}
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
    const edit = document.createElement('button'); edit.type = 'button'; edit.textContent = 'Editar'; edit.disabled = working || !!pending || !ready;
    edit.onclick = () => { resetForm(); editing = p; draft = photoPaths(p).map(path => ({ path })); renderPhotos(); for (const key of ['name', 'size', 'category', 'price']) form.elements[key].value = p[key]; document.querySelector('#form-title').textContent = 'Editar prenda'; document.querySelector('#cancel').hidden = false; form.scrollIntoView({ behavior: 'smooth' }); };
    const remove = document.createElement('button'); remove.type = 'button'; remove.textContent = 'Eliminar'; remove.disabled = working || !!pending || !ready;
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
  ready = false; updateControls();
  login.hidden = !!session; panel.hidden = !session;
  if (!session) { sessionUserId = null; pending = null; output.replaceChildren(); resetForm(); updateControls(); return; }
  sessionUserId = session.user.id;
  form.hidden = true;
  const access = await client.rpc('is_store_admin');
  if (access.error || access.data !== true) { output.replaceChildren(); say(access.error ? 'No pudimos verificar los permisos. Revisá tu conexión y volvé a ingresar.' : 'Esta cuenta no tiene permiso para administrar el catálogo.'); return; }
  const check = await client.from('products').select('image_paths').limit(0);
  ready = !check.error; form.hidden = !ready;
  if (!ready) { say('No pudimos preparar el catálogo. Revisá la conexión y la actualización de fotos en Supabase.'); return; }
  try {
    const record = sessionStorage.getItem(pendingKey);
    const operation = record ? JSON.parse(record) : null;
    pending = operation?.userId === sessionUserId ? operation : null;
  } catch { ready = false; say('No pudimos leer el estado de guardado. Habilitá el almacenamiento del navegador y actualizá la página.'); }
  updateControls();
  if (pending) { document.querySelector('#retry-save').hidden = true; document.querySelector('#close-verification').hidden = true; say('Hay un guardado pendiente de confirmación. Tocá Verificar guardado.'); }
  try { await refresh(); } catch (error) { say(error.message); }
}
if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(config.url) || !config.key) { say('La tienda todavía no está configurada.'); login.hidden = true; } else {
  client = createClient(config.url, config.key);
  login.addEventListener('submit', async e => {
    e.preventDefault(); const button = login.querySelector('button'); button.disabled = true;
    try { const { data, error } = await client.auth.signInWithPassword({ email: login.elements.email.value.trim(), password: login.elements.password.value }); if (error) throw Error(); say('Sesión iniciada.'); await setSession(data.session); } catch { say('No pudimos ingresar. Revisá tus datos y la conexión.'); } finally { login.elements.password.value = ''; button.disabled = false; }
  });
  document.querySelector('#logout').onclick = async () => { const { error } = await client.auth.signOut(); if (error) { say('No pudimos cerrar la sesión. Intentá nuevamente.'); return; } resetForm(); await setSession(null); say('Sesión cerrada.'); };
  document.querySelector('#cancel').onclick = resetForm;
  document.querySelector('#optimize-photos').onclick = async () => {
    if (!ready || working || pending || !draft.length) return;
    busy(true); const replacements = [];
    try {
      for (const [index, item] of draft.entries()) {
        say(`Optimizando foto ${index + 1} de ${draft.length}…`);
        let file = item.file;
        if (!file) {
          const response = await fetch(imageUrl(item.path));
          if (!response.ok) throw Error('No pudimos descargar una foto para optimizarla.');
          const blob = await response.blob(); file = new File([blob], item.path, { type: blob.type });
        }
        const optimized = await optimizePhoto(file);
        if (optimized === file) continue;
        replacements.push({ index, item, replacement: { file: optimized, url: URL.createObjectURL(optimized) } });
      }
      for (const { index, item, replacement } of replacements) { if (item.url) URL.revokeObjectURL(item.url); draft[index] = replacement; }
      renderPhotos(); say(replacements.length ? 'Fotos optimizadas. Tocá Guardar prenda para publicarlas. Las originales se conservan hasta confirmar el guardado.' : 'Estas fotos ya tienen un tamaño adecuado.');
    } catch (error) { replacements.forEach(({ replacement }) => URL.revokeObjectURL(replacement.url)); say(error.message || 'No pudimos optimizar las fotos. No cambiamos lo publicado.'); }
    finally { busy(false); }
  };
  document.querySelector('#verify-save').onclick = async () => {
    if (!pending || working || !ready) return; busy(true); const operation = pending;
    try { await showSaveResult(operation, await verifyProductSave(client, operation)); }
    catch { say('No pudimos verificar el guardado. Conservamos las fotos; intentá nuevamente.'); }
    finally { busy(false); }
  };
  document.querySelector('#retry-save').onclick = async () => {
    if (!pending || working || !ready) return; busy(true); const operation = pending;
    try { const check = await verifyProductSave(client, operation); await showSaveResult(operation, check.state === 'absent' ? await commitProductSave(client, operation) : check); }
    catch { say('No pudimos confirmar el reintento. Conservamos las fotos y el mismo identificador.'); }
    finally { busy(false); }
  };
  document.querySelector('#close-verification').onclick = async () => {
    if (!pending || working || !ready) return;
    if (forgetOperation()) { resetForm(); say('Continuamos con el catálogo actual. No se borraron fotos del guardado interrumpido.'); try { await refresh(); } catch (error) { say(error.message); } }
  };
  form.addEventListener('submit', async e => {
    e.preventDefault(); if (!ready || working || pending) return; busy(true); const uploaded = []; let writeAttempted = false;
    try {
      if (!draft.length) throw Error('Elegí al menos una foto para la prenda.');
      validateFiles(draft.filter(item => item.file).map(item => item.file), draft.filter(item => item.path).length);
      const values = { name: form.elements.name.value.trim(), size: form.elements.size.value.trim(), category: form.elements.category.value, price: Number(form.elements.price.value) };
      if (!values.name || values.name.length > 120 || !values.size || values.size.length > 80) throw Error('Revisá el nombre y el talle de la prenda.');
      if (!['bebé', 'niños', 'adultos'].includes(values.category) || !Number.isInteger(values.price) || values.price < 0 || values.price > 100000000) throw Error('Revisá la categoría y el precio en pesos enteros.');
      const paths = [];
      for (const item of draft) {
        if (item.path) { paths.push(item.path); continue; }
        say(`Subiendo foto ${paths.length + 1} de ${draft.length}…`);
        const file = await optimizePhoto(item.file);
        const path = `${crypto.randomUUID()}.${PHOTO_TYPES[file.type]}`;
        const result = await client.storage.from('product-images').upload(path, file, { contentType: file.type, upsert: false });
        if (result.error) throw Error('No pudimos subir una foto. Revisá tu conexión e intentá nuevamente.');
        uploaded.push(path); paths.push(path);
      }
      values.image_paths = paths; values.image_path = paths[0];
      const operation = { id: editing?.id || crypto.randomUUID(), kind: editing ? 'update' : 'insert', userId: sessionUserId, values, previousPaths: editing ? photoPaths(editing) : [] };
      rememberOperation(operation);
      writeAttempted = true;
      await showSaveResult(operation, await commitProductSave(client, operation));
    } catch (error) {
      let cleanup;
      // Solo limpiar antes de intentar escribir. Después puede existir una fila
      // guardada cuya respuesta no llegó: sus fotos nunca se borran a ciegas.
      if (!writeAttempted && uploaded.length) {
        try { cleanup = await client.storage.from('product-images').remove(uploaded); }
        catch { cleanup = { error: true }; }
      }
      say((error.message || 'Ocurrió un error. Intentá nuevamente.') + (cleanup?.error ? ' No se pudieron limpiar algunas fotos subidas.' : ''));
    } finally { busy(false); }
  });
  // Ambos formularios ya tienen manejadores; recién ahora se habilita el acceso.
  try { const { data, error } = await client.auth.getSession(); if (error) throw error; await setSession(data.session); if (!data.session) say('Ingresá con tu cuenta para administrar el catálogo.'); }
  catch { ready = false; updateControls(); say('No pudimos restaurar la sesión. Volvé a ingresar para intentar nuevamente.'); }
  document.querySelector('#login-fields').disabled = false;
}
