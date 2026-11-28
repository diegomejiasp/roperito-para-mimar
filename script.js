import { photoPaths } from './photos.mjs';
const config = window.STORE_CONFIG;
const list = document.querySelector('#products');
const dialog = document.querySelector('#cart');
const money = n => new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(n);
const el = (tag, text, className) => { const node = document.createElement(tag); if (text != null) node.textContent = text; if (className) node.className = className; return node; };
let products = [], cart = [];
function renderProducts() {
  const selected = document.querySelector('#filter').value;
  const shown = products.filter(p => selected === 'todos' || p.category === selected);
  list.replaceChildren();
  if (!shown.length) list.append(el('p', 'Todavía no hay prendas en esta categoría.'));
  for (const p of shown) {
    const card = el('article', null, 'product'), picture = el('div', null, 'product-image');
    const paths = photoPaths(p);
    if (paths.length) {
      const img = el('img'); img.loading = 'lazy'; let current = 0;
      const counter = el('span', '', 'photo-counter'); counter.setAttribute('aria-live', 'polite');
      const show = () => { img.src = `${config.url}/storage/v1/object/public/product-images/${paths[current]}`; img.alt = `${p.name}, foto ${current + 1} de ${paths.length}`; counter.textContent = `${current + 1} / ${paths.length}`; };
      show(); picture.append(img);
      if (paths.length > 1) {
        const controls = el('div', null, 'photo-controls');
        for (const [label, step] of [['Anterior', -1], ['Siguiente', 1]]) { const button = el('button', label); button.type = 'button'; button.setAttribute('aria-label', `${label}: fotos de ${p.name}`); button.onclick = () => { current = (current + step + paths.length) % paths.length; show(); }; controls.append(button); }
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
