export const MAX_PHOTOS = 8;
export const PHOTO_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
export const validPath = path => typeof path === 'string' && /^[a-zA-Z0-9-]+\.(jpg|png|webp)$/.test(path);
export function photoPaths(product) {
  const paths = Array.isArray(product.image_paths) && product.image_paths.length ? product.image_paths : [product.image_path];
  return [...new Set(paths.filter(validPath))].slice(0, MAX_PHOTOS);
}
export function validateFiles(files, currentCount) {
  if (currentCount + files.length > MAX_PHOTOS) throw Error(`Podés cargar hasta ${MAX_PHOTOS} fotos por prenda.`);
  if (files.some(file => !PHOTO_TYPES[file.type] || file.size <= 0 || file.size > 5 * 1024 * 1024)) throw Error('Cada foto debe ser JPG, PNG o WebP y pesar hasta 5 MB.');
}
