const fields = ['name', 'size', 'category', 'price', 'image_path'];

export function matchesOperation(product, operation) {
  if (!product || product.id !== operation.id) return false;
  if (!fields.every(field => product[field] === operation.values[field])) return false;
  return JSON.stringify(product.image_paths) === JSON.stringify(operation.values.image_paths);
}

// Esta lectura no decide eliminar fotos. Una escritura con respuesta perdida podría
// seguir ejecutándose incluso cuando todavía no encontramos la fila.
export async function verifyProductSave(client, operation) {
  try {
    const { data, error } = await client.from('products')
      .select('id,name,size,category,price,image_path,image_paths')
      .eq('id', operation.id).maybeSingle();
    if (error) return { state: 'unknown' };
    if (!data) return { state: 'absent' };
    return { state: matchesOperation(data, operation) ? 'confirmed' : 'different' };
  } catch {
    return { state: 'unknown' };
  }
}

export async function commitProductSave(client, operation) {
  try {
    const query = operation.kind === 'update'
      ? client.from('products').update(operation.values).eq('id', operation.id)
      : client.from('products').insert({ id: operation.id, ...operation.values });
    const { data, error } = await query.select('id');
    if (!error && data?.some(row => row.id === operation.id)) return { state: 'confirmed' };
  } catch {
    // Nunca interpretar una respuesta perdida como una escritura que no ocurrió.
  }
  return verifyProductSave(client, operation);
}
