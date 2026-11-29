import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';
import { photoPaths, validateFiles, PHOTO_TYPES } from '../photos.mjs';
import { commitProductSave, verifyProductSave } from '../product-save.mjs';

test('el login falla cerrado incluso sin JavaScript o sin el SDK', () => {
  const html = readFileSync(new URL('../admin.html', import.meta.url), 'utf8');
  assert.match(html, /http-equiv="Content-Security-Policy"[^>]*form-action 'none'/);
  assert.match(html, /<form id="login" method="post">/);
  assert.match(html, /<fieldset id="login-fields" disabled>/);
  assert.match(html, /<fieldset id="product-fields" disabled>/);
  assert.ok(html.indexOf('form-action') < html.indexOf('<script'));
  assert.match(html, /admin-loader\.js/);
});

function element() {
  return { hidden: false, disabled: false, value: '', textContent: '', children: [], listeners: {},
    addEventListener(event, listener) { this.listeners[event] = listener; },
    append(...children) { this.children.push(...children); },
    replaceChildren(...children) { this.children = children; },
    setAttribute() {}, scrollIntoView() {}, reset() {}, querySelectorAll() { return []; },
    querySelector() { return this.button; },
  };
}
async function loadAdmin({ writeMode = 'lost', readAvailable = false, uploadFailure = false, admin = true, stored = null, seed = [] } = {}) {
  const ids = ['status','login','panel','product-form','admin-products','photo-previews','product-fields','login-fields','logout','pending-save','verify-save','retry-save','close-verification','cancel','form-title','optimize-photos'];
  const nodes = Object.fromEntries(ids.map(id => [id, element()]));
  nodes.login.button = element();
  nodes.login.elements = { email: { value: 'test@example.com' }, password: { value: 'test-password' } };
  nodes['product-form'].elements = { name: { value: 'Camisa' }, size: { value: 'M' }, category: { value: 'adultos' }, price: { value: '100' }, photo: { files: [], value: '', addEventListener(event, cb) { this.listener = cb; } } };
  const backend = { rows: new Map(seed.map(row => [row.id, row])), uploads: [], removes: [], writes: 0, writeMode, readAvailable, uploadFailure };
  const storage = new Map(stored || []);
  const client = {
    auth: { getSession: async () => ({ data: { session: { user: { id: 'admin-id' } } } }), signInWithPassword: async () => ({}), signOut: async () => ({}) },
    rpc: async () => ({ data: admin }),
    storage: { from: () => ({
      upload: async path => { if (backend.uploadFailure && backend.uploads.length === 1) return { error: {} }; backend.uploads.push(path); return {}; },
      remove: async paths => { backend.removes.push([...paths]); return {}; },
    }) },
    from: () => ({
      select: () => ({
        limit: async () => ({}), order: async () => ({ data: [...backend.rows.values()] }),
        eq: (field, id) => ({ maybeSingle: async () => backend.readAvailable ? { data: backend.rows.get(id) || null } : { error: {} } }),
      }),
      insert: values => ({ select: async () => {
        backend.writes++;
        if (backend.writeMode === 'rejected') return { error: {} };
        if (backend.rows.has(values.id)) return { error: { code: '23505' } };
        backend.rows.set(values.id, values);
        return backend.writeMode === 'lost' ? { error: {} } : { data: [{ id: values.id }] };
      } }),
      update: values => ({ eq: (field, id) => ({ select: async () => {
        backend.writes++;
        if (!backend.rows.has(id)) return { data: [] };
        backend.rows.set(id, { ...backend.rows.get(id), ...values });
        return backend.writeMode === 'lost' ? { error: {} } : { data: [{ id }] };
      } }) }),
    }),
  };
  const context = { window: { STORE_CONFIG: { url: 'https://test.supabase.co', key: 'public' } },
    document: { querySelector: selector => nodes[selector.slice(1)], createElement: element },
    createClient: () => client, photoPaths, validateFiles, PHOTO_TYPES, commitProductSave, verifyProductSave, optimizePhoto: async file => file,
    crypto: webcrypto, URL: { createObjectURL: () => 'blob:test', revokeObjectURL() {} },
    sessionStorage: { getItem: key => storage.get(key) || null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) },
  };
  const code = readFileSync(new URL('../admin.js', import.meta.url), 'utf8').replace(/^import .*;\r?\n/gm, '');
  await vm.runInNewContext(`(async () => { ${code}\n })()`, context);
  return { nodes, backend, storage, async submit() {
    const fileInput = nodes['product-form'].elements.photo;
    fileInput.files = [{ type: 'image/jpeg', size: 1024 }, { type: 'image/png', size: 1024 }];
    fileInput.listener();
    await nodes['product-form'].listeners.submit({ preventDefault() {} });
  } };
}

test('una respuesta perdida conserva fotos y bloquea nuevas altas hasta verificar', async () => {
  const app = await loadAdmin(); await app.submit();
  assert.equal(app.backend.writes, 1);
  assert.equal(app.backend.uploads.length, 2);
  assert.equal(app.backend.removes.length, 0);
  assert.equal(app.nodes['product-fields'].disabled, true);
  assert.equal(app.nodes['pending-save'].hidden, false);
  app.backend.readAvailable = true;
  await app.nodes['verify-save'].onclick();
  assert.equal(app.backend.writes, 1);
  assert.equal(app.backend.removes.length, 0);
  assert.equal(app.nodes['pending-save'].hidden, true);
  assert.equal(app.nodes['product-fields'].disabled, false);
  assert.match(app.nodes.status.textContent, /Prenda guardada/);
});
test('recupera el guardado pendiente después de recargar sin volver a escribir', async () => {
  const first = await loadAdmin(); await first.submit();
  const next = await loadAdmin({ stored: [...first.storage], readAvailable: true });
  next.backend.rows = first.backend.rows;
  assert.equal(next.nodes['pending-save'].hidden, false);
  assert.equal(next.nodes['product-fields'].disabled, true);
  await next.nodes['verify-save'].onclick();
  assert.equal(next.backend.writes, 0);
  assert.equal(next.backend.removes.length, 0);
  assert.equal(next.nodes['pending-save'].hidden, true);
});
test('reintenta una alta con el mismo ID y las mismas fotos', async () => {
  const app = await loadAdmin({ writeMode: 'rejected', readAvailable: true }); await app.submit();
  const operation = JSON.parse([...app.storage.values()][0]);
  assert.equal(app.nodes['retry-save'].hidden, false);
  app.backend.writeMode = 'success';
  await app.nodes['retry-save'].onclick();
  assert.equal(app.backend.rows.size, 1);
  assert.equal([...app.backend.rows.keys()][0], operation.id);
  assert.equal(app.backend.uploads.length, 2);
  assert.equal(app.backend.removes.length, 0);
});
test('un fallo de subida antes de escribir solo limpia sus fotos nuevas', async () => {
  const app = await loadAdmin({ uploadFailure: true }); await app.submit();
  assert.equal(app.backend.writes, 0);
  assert.deepEqual(app.backend.removes, [app.backend.uploads]);
  assert.equal(app.nodes['product-fields'].disabled, false);
});
test('una sesión sin permiso no habilita el formulario', async () => {
  const app = await loadAdmin({ admin: false });
  assert.equal(app.nodes['product-fields'].disabled, true);
  assert.equal(app.nodes['product-form'].hidden, true);
  assert.match(app.nodes.status.textContent, /no tiene permiso/);
});
test('editar con respuesta perdida no borra fotos y limpia las anteriores solo tras confirmar', async () => {
  const original = { id: '20000000-0000-4000-8000-000000000000', name: 'Camisa', size: 'M', category: 'adultos', price: 100, image_path: 'old.jpg', image_paths: ['old.jpg'] };
  const app = await loadAdmin({ seed: [original] });
  app.nodes['admin-products'].children[0].children[1].onclick();
  app.nodes['photo-previews'].children[0].children[2].onclick();
  await app.submit();
  assert.equal(app.backend.rows.size, 1);
  assert.equal(app.backend.removes.length, 0);
  assert.equal(app.nodes['pending-save'].hidden, false);
  app.backend.readAvailable = true;
  await app.nodes['verify-save'].onclick();
  assert.deepEqual(app.backend.removes, [['old.jpg']]);
  assert.deepEqual([...app.backend.rows.get(original.id).image_paths], app.backend.uploads);
  assert.equal(app.backend.writes, 1);
});
