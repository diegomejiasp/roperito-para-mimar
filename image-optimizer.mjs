import { PHOTO_TYPES } from './photos.mjs';
const optimizedFiles = new WeakSet();

export function fitDimensions(width, height, maxSide = 1600) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) throw Error('La foto no tiene dimensiones válidas.');
  const scale = Math.min(1, maxSide / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

async function decodePhoto(file) {
  if (typeof createImageBitmap === 'function') return createImageBitmap(file);
  const image = new Image(), url = URL.createObjectURL(file);
  try {
    await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = () => reject(Error('No pudimos leer la foto.')); image.src = url; });
    return image;
  } finally { URL.revokeObjectURL(url); }
}

export async function optimizePhoto(file, {
  decode = decodePhoto,
  makeCanvas = () => document.createElement('canvas'),
  makeFile = (parts, name, options) => new File(parts, name, options),
} = {}) {
  if (!Object.hasOwn(PHOTO_TYPES, file.type)) throw Error('La foto debe ser JPG, PNG o WebP.');
  if (optimizedFiles.has(file)) return file;
  const image = await decode(file);
  try {
    const width = image.width || image.naturalWidth, height = image.height || image.naturalHeight;
    const fitted = fitDimensions(width, height);
    if (file.type === 'image/webp' && file.size <= 350000 && fitted.width === width && fitted.height === height) { optimizedFiles.add(file); return file; }
    const canvas = makeCanvas(); canvas.width = fitted.width; canvas.height = fitted.height;
    const context = canvas.getContext('2d');
    if (!context) throw Error('Este navegador no pudo preparar la foto. Probá con otro navegador actualizado.');
    context.drawImage(image, 0, 0, fitted.width, fitted.height);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', 0.82));
    if (!blob || !Object.hasOwn(PHOTO_TYPES, blob.type)) throw Error('No pudimos optimizar la foto. Intentá nuevamente.');
    if (fitted.width === width && fitted.height === height && blob.size >= file.size) { optimizedFiles.add(file); return file; }
    const result = makeFile([blob], `foto.${PHOTO_TYPES[blob.type]}`, { type: blob.type });
    optimizedFiles.add(result); return result;
  } finally { image.close?.(); }
}
