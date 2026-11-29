import test from 'node:test';
import assert from 'node:assert/strict';
import { fitDimensions, optimizePhoto } from '../image-optimizer.mjs';

test('reduce fotos grandes conservando proporciones y no amplía las chicas', () => {
  assert.deepEqual(fitDimensions(4000, 3000), { width: 1600, height: 1200 });
  assert.deepEqual(fitDimensions(3000, 4000), { width: 1200, height: 1600 });
  assert.deepEqual(fitDimensions(800, 600), { width: 800, height: 600 });
  assert.throws(() => fitDimensions(0, 100));
});
function encoder(width, height, blob) {
  const state = { closed: false, canvas: null };
  return { state, options: {
    decode: async () => ({ width, height, close() { state.closed = true; } }),
    makeCanvas: () => (state.canvas = { getContext: () => ({ drawImage() {} }), toBlob(callback) { callback(blob); } }),
    makeFile: (parts, name, options) => ({ name, size: parts[0].size, type: options.type }),
  } };
}
test('convierte una foto pesada y evita recomprimir el resultado al guardarlo', async () => {
  const { options, state } = encoder(4000, 3000, { type: 'image/webp', size: 200000 });
  const original = { name: 'original.png', type: 'image/png', size: 2600000 };
  const result = await optimizePhoto(original, options);
  assert.equal(result.type, 'image/webp'); assert.equal(result.size, 200000);
  assert.equal(state.canvas.width, 1600); assert.equal(state.closed, true);
  assert.equal(await optimizePhoto(result, { decode: () => assert.fail('No debe recomprimir') }), result);
});
test('conserva una foto chica si la conversión aumentaría su peso', async () => {
  const { options, state } = encoder(800, 600, { type: 'image/webp', size: 300000 });
  const original = { type: 'image/jpeg', size: 100000 };
  assert.equal(await optimizePhoto(original, options), original);
  assert.equal(state.closed, true);
});
test('un error al codificar libera la imagen y no devuelve un archivo inválido', async () => {
  const { options, state } = encoder(4000, 3000, null);
  await assert.rejects(optimizePhoto({ type: 'image/png', size: 2000000 }, options), /No pudimos optimizar/);
  assert.equal(state.closed, true);
});
