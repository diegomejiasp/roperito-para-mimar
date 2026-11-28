import test from 'node:test';
import assert from 'node:assert/strict';
import { photoPaths, validateFiles } from '../photos.mjs';

test('conserva la foto de productos anteriores sin lista de fotos', () => {
  assert.deepEqual(photoPaths({ image_path: 'legacy.jpg' }), ['legacy.jpg']);
  assert.deepEqual(photoPaths({ image_path: 'legacy.jpg', image_paths: [] }), ['legacy.jpg']);
});
test('respeta la portada elegida y filtra rutas inseguras o duplicadas', () => {
  assert.deepEqual(photoPaths({ image_path: 'old.jpg', image_paths: ['new.webp', 'second.png', 'new.webp', '../x.jpg', 'https://example.com/x.jpg', null] }), ['new.webp', 'second.png']);
});
test('controla el total al añadir fotos y los tamaños y tipos admitidos', () => {
  const jpg = { type: 'image/jpeg', size: 1024 };
  assert.doesNotThrow(() => validateFiles([jpg, jpg], 6));
  assert.throws(() => validateFiles([jpg, jpg], 7), /8 fotos/);
  assert.throws(() => validateFiles([{ type: 'image/svg+xml', size: 1024 }], 0), /JPG/);
  assert.throws(() => validateFiles([{ type: 'image/png', size: 5242881 }], 0), /5 MB/);
  assert.throws(() => validateFiles([{ type: 'image/png', size: 0 }], 0), /5 MB/);
});
