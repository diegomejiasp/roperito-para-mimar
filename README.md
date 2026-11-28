# Roperito para Mimar

Tienda estática para GitHub Pages con catálogo y administración en Supabase. Proyecto en preparación: no publicar hasta completar la configuración y verificar permisos y funcionamiento.

## Configuración inicial

1. Crear un proyecto Supabase y una cuenta para Jacky en Authentication > Users. Guardar su UUID. Desactivar el registro público en Authentication para evitar cuentas innecesarias.
2. Comprobar que el UUID en `supabase-setup.sql` corresponde a Jacky y ejecutar el archivo una sola vez en el SQL Editor del proyecto. El usuario debe existir primero. Este archivo crea tabla, reglas de acceso y contenedor público de fotos. Comprobar que se aplicó sin errores.
3. Completar `config.js` con la URL HTTPS del proyecto y la clave pública `anon` o `publishable`. Nunca colocar una clave `service_role`, secreta, contraseña o credenciales de base de datos en el repositorio.
4. Antes de publicar, verificar que un visitante anónimo pueda leer productos pero no crearlos, modificarlos, eliminarlos ni subir o borrar fotos; verificar también que un usuario autenticado distinto de Jacky tampoco pueda hacerlo. Probar las operaciones autorizadas de Jacky y que las fotos se muestran. No publicar si alguna prueba falla.
5. Publicar el repositorio en GitHub Pages y probar desde un teléfono el acceso, carga, edición y eliminación, catálogo y mensaje de WhatsApp. Un carrito no reserva stock y el pedido se confirma por conversación.

## Guía para Jacky

### Varias fotos por prenda

Antes de publicar esta actualización, ejecutar **una sola vez** `supabase-multiple-photos.sql` en el SQL Editor del proyecto. Se agrega una lista de fotos al producto sin borrar sus datos ni su foto actual; las reglas de acceso existentes se mantienen. Para instalaciones nuevas, ejecutar primero `supabase-setup.sql` y después esta actualización. Si el SQL falla, detenerse y revisar el mensaje antes de reintentar.

En el panel, **Agregar fotos** permite seleccionar varias imágenes juntas o agregarlas en varias selecciones, hasta 8 por prenda. Cada imagen debe pesar hasta 5 MB. Revisar las miniaturas, tocar **Usar de portada** si se desea cambiar la primera y **Guardar prenda** para publicar. Al editar se conservan las fotos actuales: se pueden sumar fotos o tocar **Quitar**, y los cambios se aplican recién al guardar. Cancelar la edición conserva lo publicado. El cliente ve la portada y puede recorrer las demás con **Anterior** y **Siguiente**. Eliminar una prenda elimina también sus fotos; si se informa un error de limpieza, revisar el almacenamiento.

La sintaxis y las validaciones tienen comprobaciones locales (`node --test tests/photos.test.mjs`). Luego de aplicar el SQL, verificar en el panel: cargar varias fotos, cambiar portada, editar sin cambiar fotos, quitar/agregar, cancelar y eliminar una prenda de prueba. Probar la galería desde un celular.

Desde la tienda, tocar **Administrar catálogo**, ingresar con el correo y contraseña asignados, completar nombre, talle, categoría y precio, elegir una foto y tocar **Guardar prenda**. En la lista de prendas se puede tocar **Editar** para actualizar los datos o **Eliminar** para quitarla. Al terminar, tocar **Cerrar sesión**. Las fotos admiten JPG, PNG o WebP de hasta 5 MB.

Los cambios aparecen en el catálogo al actualizar la página. El sistema no procesa pagos ni registra pedidos: el cliente envía el carrito por WhatsApp y se confirma disponibilidad con Jacky.
