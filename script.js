import { photoPaths } from './photos.mjs';
const config = window.STORE_CONFIG;
const list = document.querySelector('#products');
const dialog = document.querySelector('#cart');
const money = n => new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(n);
const el = (tag, text, className) => { const node = document.createElement(tag); if (text != null) node.textContent = text; if (className) node.className = className; return node; };
let products = [], cart = [];
const photoViewer = document.querySelector('#photo-viewer');
const largeImage = document.querySelector('#photo-viewer-image');
let expandedPhoto = null;
let photoRequest = 0;
const photoLoads = new Map();
const photoUrl = path => `${config.url}/storage/v1/object/public/product-images/${path}`;
function loadPhoto(path, priority = 'high') {
  const existing = photoLoads.get(path);
  if (existing) { if (priority === 'high') existing.image.fetchPriority = 'high'; return existing.promise; }
  const image = new Image(); image.loading = 'eager'; image.decoding = 'async'; image.fetchPriority = priority;
  image.src = photoUrl(path);
  const promise = image.decode().then(() => image.src).catch(error => { if (photoLoads.get(path)?.image === image) photoLoads.delete(path); throw error; });
  photoLoads.set(path, { image, promise });
  if (photoLoads.size > 3) photoLoads.delete(photoLoads.keys().next().value);
  return promise;
}
function warmNextPhoto(paths, index) {
  const connection = navigator.connection;
  if (paths.length < 2 || connection?.saveData || ['slow-2g', '2g'].includes(connection?.effectiveType)) return;
  loadPhoto(paths[(index + 1) % paths.length], 'low').catch(() => {});
}
async function showExpandedPhoto() {
  const request = ++photoRequest;
  const { product, paths, index } = expandedPhoto;
  document.querySelector('#photo-viewer-title').textContent = product.name;
  document.querySelector('#photo-viewer-counter').textContent = `${index + 1} / ${paths.length}`;
  document.querySelector('#previous-photo').hidden = paths.length < 2;
  document.querySelector('#next-photo').hidden = paths.length < 2;
  const status = document.querySelector('#photo-viewer-status');
  document.querySelector('#retry-photo').hidden = true;
  photoViewer.setAttribute('aria-busy', 'true'); status.textContent = `Cargando foto ${index + 1}…`;
  try {
    const url = await loadPhoto(paths[index]);
    if (request !== photoRequest || !expandedPhoto) return;
    largeImage.src = url; largeImage.alt = `${product.name}, foto ${index + 1} de ${paths.length}`;
    largeImage.hidden = false; status.textContent = ''; warmNextPhoto(paths, index);
  } catch {
    if (request !== photoRequest || !expandedPhoto) return;
    status.textContent = 'No pudimos cargar esta foto. Revisá la conexión e intentá nuevamente.';
    document.querySelector('#retry-photo').hidden = false;
  } finally { if (request === photoRequest) photoViewer.setAttribute('aria-busy', 'false'); }
}
function moveExpandedPhoto(step) {
  if (!expandedPhoto || expandedPhoto.paths.length < 2) return;
  expandedPhoto.index = (expandedPhoto.index + step + expandedPhoto.paths.length) % expandedPhoto.paths.length;
  showExpandedPhoto(); expandedPhoto.onChange(expandedPhoto.index);
}
function openExpandedPhoto(product, paths, index, onChange) {
  expandedPhoto = { product, paths, index, onChange }; largeImage.hidden = true;
  photoViewer.showModal(); showExpandedPhoto();
}
document.querySelector('#close-photo-viewer').addEventListener('click', () => photoViewer.close());
document.querySelector('#previous-photo').addEventListener('click', () => moveExpandedPhoto(-1));
document.querySelector('#next-photo').addEventListener('click', () => moveExpandedPhoto(1));
document.querySelector('#retry-photo').addEventListener('click', () => { if (expandedPhoto) showExpandedPhoto(); });
photoViewer.addEventListener('keydown', event => {
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); moveExpandedPhoto(event.key === 'ArrowLeft' ? -1 : 1); }
});
photoViewer.addEventListener('close', () => { ++photoRequest; expandedPhoto = null; largeImage.hidden = true; largeImage.removeAttribute('src'); document.querySelector('#photo-viewer-status').textContent = ''; photoViewer.setAttribute('aria-busy', 'false'); });
photoViewer.addEventListener('click', event => {
  if (event.target !== photoViewer) return;
  const box = photoViewer.getBoundingClientRect();
  if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) photoViewer.close();
});
function renderProducts() {
  const selected = document.querySelector('#filter').value;
  const shown = products.filter(p => selected === 'todos' || p.category === selected);
  list.replaceChildren();
  if (!shown.length) list.append(el('p', 'Todavía no hay prendas en esta categoría.'));
  for (const [productIndex, p] of shown.entries()) {
    const card = el('article', null, 'product'), picture = el('div', null, 'product-image');
    const paths = photoPaths(p);
    if (paths.length) {
      const img = el('img'); img.loading = productIndex < 4 ? 'eager' : 'lazy'; img.decoding = 'async'; let current = 0;
      const counter = el('span', '', 'photo-counter'); counter.setAttribute('aria-live', 'polite');
      const show = () => { img.src = photoUrl(paths[current]); img.alt = `${p.name}, foto ${current + 1} de ${paths.length}`; counter.textContent = `${current + 1} / ${paths.length}`; };
      const enlarge = el('button', null, 'photo-enlarge'); enlarge.type = 'button';
      enlarge.setAttribute('aria-label', `Ampliar foto de ${p.name}`);
      enlarge.setAttribute('aria-haspopup', 'dialog'); enlarge.setAttribute('aria-controls', 'photo-viewer');
      for (const event of ['pointerenter', 'focus']) enlarge.addEventListener(event, () => warmNextPhoto(paths, current));
      enlarge.onclick = () => openExpandedPhoto(p, paths, current, index => { current = index; show(); });
      enlarge.append(img); show(); picture.append(enlarge);
      if (paths.length > 1) {
        const controls = el('div', null, 'photo-controls');
        for (const [label, symbol, step] of [['Anterior', '‹', -1], ['Siguiente', '›', 1]]) { const button = el('button'); const icon = el('span', symbol); icon.setAttribute('aria-hidden', 'true'); button.append(icon); button.type = 'button'; button.setAttribute('aria-label', `${label}: fotos de ${p.name}`); button.onclick = () => { current = (current + step + paths.length) % paths.length; img.loading = 'eager'; show(); warmNextPhoto(paths, current); }; controls.append(button); }
        picture.append(counter, controls);
      }
    } else picture.append(el('span', '✿'));
    const add = el('button', 'Agregar a la bolsa'); add.type = 'button'; add.onclick = () => { if (!cart.some(item => item.id === p.id)) cart.push(p); renderCart(); dialog.showModal(); };
    card.append(picture, el('h3', p.name), el('p', p.size), el('strong', money(p.price)), el('br'), add); list.append(card);
  }
}
function renderCart() {
  document.querySelector('#cart-count').textContent = cart.length;
  const items = document.querySelector('#cart-items'); items.replaceChildren();
  if (!cart.length) items.append(el('p', 'Tu bolsa está vacía. ¡Encontrá algo especial en el roperito!'));
  for (const p of cart) { const row = el('div', null, 'cart-row'), remove = el('button', 'Quitar'); remove.type = 'button'; remove.setAttribute('aria-label', `Quitar ${p.name}`); remove.onclick = () => { cart = cart.filter(item => item.id !== p.id); renderCart(); }; row.append(el('span', `${p.name} · ${p.size} · ${money(p.price)}`), remove); items.append(row); }
  document.querySelector('#cart-total').textContent = money(cart.reduce((s, p) => s + Number(p.price), 0));
  document.querySelector('#checkout-message').textContent = '';
}
async function loadProducts() {
  list.replaceChildren(el('p', 'Cargando prendas…'));
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(config.url) || !config.key) { list.replaceChildren(el('p', 'El catálogo estará disponible próximamente.')); return; }
  try { const response = await fetch(`${config.url}/rest/v1/products?select=*&order=created_at.desc`, { headers: { apikey: config.key } }); if (!response.ok) throw Error(); products = await response.json(); renderProducts(); } catch { list.replaceChildren(el('p', 'No pudimos cargar el catálogo. Intentá nuevamente más tarde.')); }
}
document.querySelector('#filter').addEventListener('change', renderProducts);
document.querySelector('#open-cart').addEventListener('click', () => { renderCart(); dialog.showModal(); });
document.querySelector('#close-cart').addEventListener('click', () => dialog.close());
document.querySelector('#checkout').addEventListener('click', () => { if (!cart.length) { document.querySelector('#checkout-message').textContent = 'Agregá una prenda para continuar.'; return; } const lines = cart.map(p => `• ${p.name} (${p.size}) — ${money(p.price)}`); const text = `¡Hola! Me interesan estas prendas:\n\n${lines.join('\n')}\n\nTotal estimado: ${money(cart.reduce((s,p) => s + Number(p.price), 0))}\n\n¿Me confirmás disponibilidad y opciones de entrega?`; window.open(`https://wa.me/5491134531730?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer'); });
loadProducts(); renderCart();
