import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { photoPaths } from '../photos.mjs';

function element(tag = 'div') {
  return { tag, children: [], attrs: {}, listeners: {}, value: 'todos', open: false,
    append(...nodes) { this.children.push(...nodes); },
    replaceChildren(...nodes) { this.children = nodes; },
    setAttribute(name, value) { this.attrs[name] = value; },
    removeAttribute(name) { delete this[name]; },
    addEventListener(event, callback) { this.listeners[event] = callback; },
    showModal() { this.open = true; },
    close() { this.open = false; this.listeners.close?.(); },
    getBoundingClientRect() { return { left: 0, right: 100, top: 0, bottom: 100 }; },
  };
}
const settle = () => new Promise(resolve => setImmediate(resolve));
async function gallery(paths = ['front.jpg', 'back.jpg'], decode = async () => {}) {
  const ids = ['products','cart','filter','photo-viewer','photo-viewer-image','photo-viewer-title','photo-viewer-counter','photo-viewer-status','retry-photo','previous-photo','next-photo','close-photo-viewer','cart-count','cart-items','cart-total','checkout-message','open-cart','close-cart','checkout'];
  const nodes = Object.fromEntries(ids.map(id => [id, element()]));
  const product = { id: 'prenda', name: 'Camisa', size: 'M', category: 'adultos', price: 100, image_paths: paths };
  const source = readFileSync(new URL('../script.js', import.meta.url), 'utf8').replace(/^import .*;\r?\n/gm, '');
  vm.runInNewContext(source, {
    photoPaths, Intl, navigator: {}, Image: class { decode() { return decode(this.src); } },
    window: { STORE_CONFIG: { url: 'https://test.supabase.co', key: 'public' } },
    document: { querySelector: selector => nodes[selector.slice(1)], createElement: element },
    fetch: async () => ({ ok: true, json: async () => [product] }),
  });
  await new Promise(resolve => setImmediate(resolve));
  return { nodes, picture: nodes.products.children[0].children[0] };
}

test('tocar la foto abre un diálogo con esa imagen y un nombre accesible', async () => {
  const { nodes, picture } = await gallery();
  const enlarge = picture.children[0];
  assert.equal(enlarge.tag, 'button');
  assert.equal(enlarge.attrs['aria-haspopup'], 'dialog');
  enlarge.onclick();
  await settle();
  assert.equal(nodes['photo-viewer'].open, true);
  assert.match(nodes['photo-viewer-image'].src, /front\.jpg$/);
  assert.match(nodes['photo-viewer-image'].alt, /Camisa, foto 1 de 2/);
});
test('las flechas de la tarjeta cambian la foto sin abrir el diálogo', async () => {
  const { nodes, picture } = await gallery();
  const next = picture.children[2].children[1];
  assert.equal(next.children[0].textContent, '›');
  assert.match(next.attrs['aria-label'], /Siguiente/);
  next.onclick();
  assert.equal(nodes['photo-viewer'].open, false);
  assert.match(picture.children[0].children[0].src, /back\.jpg$/);
  picture.children[0].onclick();
  await settle();
  assert.match(nodes['photo-viewer-image'].src, /back\.jpg$/);
});
test('el diálogo recorre las fotos y sincroniza la imagen de la tarjeta', async () => {
  const { nodes, picture } = await gallery(); picture.children[0].onclick(); await settle();
  nodes['next-photo'].listeners.click();
  await settle();
  assert.match(nodes['photo-viewer-image'].src, /back\.jpg$/);
  assert.match(picture.children[0].children[0].src, /back\.jpg$/);
  nodes['photo-viewer'].listeners.keydown({ key: 'ArrowRight', preventDefault() {} });
  await settle();
  assert.match(nodes['photo-viewer-image'].src, /front\.jpg$/);
  nodes['close-photo-viewer'].listeners.click();
  assert.equal(nodes['photo-viewer'].open, false);
  assert.equal(nodes['photo-viewer-image'].src, undefined);
});
test('una prenda con una sola foto permite ampliar y oculta las flechas', async () => {
  const { nodes, picture } = await gallery(['front.jpg']);
  assert.equal(picture.children.length, 1);
  picture.children[0].onclick();
  assert.equal(nodes['previous-photo'].hidden, true);
  assert.equal(nodes['next-photo'].hidden, true);
});
test('no muestra una descarga parcial y descarta respuestas de una foto anterior', async () => {
  const waiting = new Map();
  const { nodes, picture } = await gallery(undefined, url => new Promise(resolve => waiting.set(url, resolve)));
  picture.children[0].onclick();
  assert.equal(nodes['photo-viewer-image'].hidden, true);
  assert.match(nodes['photo-viewer-status'].textContent, /Cargando/);
  nodes['next-photo'].listeners.click();
  const front = [...waiting.keys()].find(url => url.endsWith('front.jpg'));
  const back = [...waiting.keys()].find(url => url.endsWith('back.jpg'));
  waiting.get(back)(); await settle();
  assert.match(nodes['photo-viewer-image'].src, /back\.jpg$/);
  waiting.get(front)(); await settle();
  assert.match(nodes['photo-viewer-image'].src, /back\.jpg$/);
});
test('una descarga fallida permite reintentar sin volver a abrir el diálogo', async () => {
  let fails = true;
  const { nodes, picture } = await gallery(['front.jpg'], async () => { if (fails) throw Error('offline'); });
  picture.children[0].onclick(); await settle();
  assert.equal(nodes['retry-photo'].hidden, false);
  assert.match(nodes['photo-viewer-status'].textContent, /No pudimos/);
  fails = false; nodes['retry-photo'].listeners.click(); await settle();
  assert.equal(nodes['retry-photo'].hidden, true);
  assert.equal(nodes['photo-viewer-image'].hidden, false);
});
