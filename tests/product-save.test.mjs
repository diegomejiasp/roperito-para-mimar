import test from 'node:test';
import assert from 'node:assert/strict';
import { commitProductSave, verifyProductSave } from '../product-save.mjs';

const operation = { id: '10000000-0000-4000-8000-000000000000', kind: 'insert', values: { name: 'Camisa', size: 'M', category: 'adultos', price: 100, image_path: 'cover.jpg', image_paths: ['cover.jpg', 'back.jpg'] } };
const product = () => ({ id: operation.id, ...operation.values });
function fakeClient(write, read) {
  return { from: () => ({
    insert(values) { return { select: () => write(values) }; },
    update(values) { return { eq: (field, id) => ({ select: () => write({ id, ...values }) }) }; },
    select: () => ({ eq: () => ({ maybeSingle: read }) }),
  }) };
}

test('confirma una escritura normal sin lecturas adicionales', async () => {
  const client = fakeClient(async () => ({ data: [{ id: operation.id }] }), () => assert.fail('Lectura innecesaria'));
  assert.equal((await commitProductSave(client, operation)).state, 'confirmed');
});
test('recupera una respuesta perdida después de guardar', async () => {
  const client = fakeClient(async () => ({ error: { message: 'Network error' } }), async () => ({ data: product() }));
  assert.equal((await commitProductSave(client, operation)).state, 'confirmed');
});
test('recupera también una excepción de transporte después de guardar', async () => {
  const client = fakeClient(async () => { throw Error('Connection lost'); }, async () => ({ data: product() }));
  assert.equal((await commitProductSave(client, operation)).state, 'confirmed');
});
test('no confunde un fallo de lectura con una escritura rechazada', async () => {
  const client = fakeClient(async () => ({ error: {} }), async () => ({ error: {} }));
  assert.equal((await commitProductSave(client, operation)).state, 'unknown');
});
test('el reintento usa el mismo ID aunque la primera escritura termine tarde', async () => {
  const rows = new Map(); let calls = 0;
  const client = fakeClient(async values => {
    calls++;
    if (calls === 1) return { error: {} };
    assert.equal(values.id, operation.id);
    if (rows.has(values.id)) return { error: { code: '23505' } };
    rows.set(values.id, values); return { data: [{ id: values.id }] };
  }, async () => ({ data: rows.get(operation.id) || null }));
  assert.equal((await commitProductSave(client, operation)).state, 'absent');
  rows.set(operation.id, product()); // El primer request termina tras la lectura.
  assert.equal((await commitProductSave(client, operation)).state, 'confirmed');
  assert.equal(rows.size, 1);
});
test('no confirma por ID una actualización cuyos datos no coinciden', async () => {
  const client = fakeClient(async () => ({ error: {} }), async () => ({ data: { ...product(), price: 200 } }));
  assert.equal((await commitProductSave(client, { ...operation, kind: 'update' })).state, 'different');
});
test('la verificación exige el mismo orden de portada y fotos', async () => {
  const client = fakeClient(null, async () => ({ data: { ...product(), image_paths: ['back.jpg', 'cover.jpg'] } }));
  assert.equal((await verifyProductSave(client, operation)).state, 'different');
});
