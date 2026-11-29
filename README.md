# Roperito para Mimar

Tienda estática con código en GitHub y catálogo y administración en Supabase. Se prepara la migración del alojamiento a Netlify Free para el uso comercial. Antes de completar la migración, verificar permisos y funcionamiento en el nuevo dominio.

## Configuración inicial

1. Crear un proyecto Supabase y una cuenta para Jacky en Authentication > Users. Guardar su UUID. Desactivar el registro público en Authentication para evitar cuentas innecesarias.
2. Comprobar que el UUID en `supabase-setup.sql` corresponde a Jacky y ejecutar el archivo una sola vez en el SQL Editor del proyecto. El usuario debe existir primero. Este archivo crea tabla, reglas de acceso y contenedor público de fotos. Comprobar que se aplicó sin errores.
3. Completar `config.js` con la URL HTTPS del proyecto y la clave pública `anon` o `publishable`. Nunca colocar una clave `service_role`, secreta, contraseña o credenciales de base de datos en el repositorio.
4. Antes de publicar, verificar que un visitante anónimo pueda leer productos pero no crearlos, modificarlos, eliminarlos ni subir o borrar fotos; verificar también que un usuario autenticado distinto de Jacky tampoco pueda hacerlo. Probar las operaciones autorizadas de Jacky y que las fotos se muestran. No publicar si alguna prueba falla.
5. Importar el repositorio en Netlify Free y seleccionar `master` para producción. `netlify.toml` establece el directorio de publicación; no se necesita comando de compilación. Probar desde un teléfono el acceso, carga, edición y eliminación, catálogo y mensaje de WhatsApp antes de retirar la publicación anterior. Un carrito no reserva stock y el pedido se confirma por conversación.

## Correcciones críticas y guardados interrumpidos

El formulario de acceso inicia deshabilitado y el documento bloquea envíos HTML nativos con CSP. `admin-loader.js` registra la prevención de envíos y mantiene el acceso bloqueado si falla la carga del SDK. Las credenciales se envían mediante Supabase Auth, nunca mediante la URL del formulario. El panel verifica además `is_store_admin()` antes de habilitar cambios.

Antes de intentar guardar una prenda se conserva su identificador y los datos de la operación en `sessionStorage`, sin contraseñas ni tokens. Si se pierde la respuesta, el panel consulta el mismo identificador. Si no puede confirmar el resultado, conserva las fotos y muestra **Verificar guardado**. Se puede recuperar la comprobación al actualizar esa misma pestaña. Si la prenda aún no existe, el reintento utiliza el mismo identificador y las fotos ya subidas para evitar crear duplicados. Si hay datos diferentes, el panel permite continuar con la versión actual sin sobrescribirla ni borrar fotos del guardado interrumpido. Este mecanismo no sustituye un control de versiones para edición simultánea, pendiente de la auditoría.

`_headers` prepara las cabeceras CSP, anti-incrustación y caché del panel para Netlify; GitHub Pages no aplica ese archivo. La restricción de envíos nativos del panel también está en HTML para funcionar en el alojamiento actual.

Verificación local: `node --test tests/photos.test.mjs tests/product-save.test.mjs tests/admin-security.test.mjs`. Las pruebas de red se simulan sin modificar datos reales. Repetir una prueba de acceso y guardado desde el nuevo dominio antes de dar por finalizada la migración. Otros hallazgos importantes y menores de la auditoría siguen pendientes.

## Guía para Jacky

### Varias fotos por prenda

Antes de publicar esta actualización, ejecutar **una sola vez** `supabase-multiple-photos.sql` en el SQL Editor del proyecto. Se agrega una lista de fotos al producto sin borrar sus datos ni su foto actual; las reglas de acceso existentes se mantienen. Para instalaciones nuevas, ejecutar primero `supabase-setup.sql` y después esta actualización. Si el SQL falla, detenerse y revisar el mensaje antes de reintentar.

En el panel, **Agregar fotos** permite seleccionar varias imágenes juntas o agregarlas en varias selecciones, hasta 8 por prenda. Cada imagen debe pesar hasta 5 MB. Revisar las miniaturas, tocar **Usar de portada** si se desea cambiar la primera y **Guardar prenda** para publicar. Al editar se conservan las fotos actuales: se pueden sumar fotos o tocar **Quitar**, y los cambios se aplican recién al guardar. Cancelar la edición conserva lo publicado. El cliente ve la portada y puede recorrer las demás con **Anterior** y **Siguiente**. Eliminar una prenda elimina también sus fotos; si se informa un error de limpieza, revisar el almacenamiento.

Las fotos nuevas se optimizan automáticamente antes de subir: hasta 1600 píxeles de lado mayor y conversión a WebP cuando conviene. Para reducir fotos antiguas, abrir **Editar → Optimizar fotos de esta prenda → Guardar prenda**. La preparación ocurre en el dispositivo y no modifica el catálogo hasta guardar; las fotos originales se conservan hasta confirmar el guardado. Revisar las imágenes luego de guardar, especialmente detalles y etiquetas.

Al tocar una foto del catálogo se abre ampliada. Las flechas permiten recorrerlas. La ampliación espera a que la imagen esté descargada y decodificada para evitar mostrarla cortada durante la descarga. Se anticipa la foto siguiente cuando se interactúa con la galería, salvo si el navegador informa ahorro de datos o conexión muy lenta. Esta precarga también consume transferencia de Supabase.

La sintaxis y las validaciones tienen comprobaciones locales (`node --test tests/photos.test.mjs`). Luego de aplicar el SQL, verificar en el panel: cargar varias fotos, cambiar portada, editar sin cambiar fotos, quitar/agregar, cancelar y eliminar una prenda de prueba. Probar la galería desde un celular.

Desde la tienda, tocar **Administrar catálogo**, ingresar con el correo y contraseña asignados, completar nombre, talle, categoría y precio, elegir una foto y tocar **Guardar prenda**. En la lista de prendas se puede tocar **Editar** para actualizar los datos o **Eliminar** para quitarla. Al terminar, tocar **Cerrar sesión**. Las fotos admiten JPG, PNG o WebP de hasta 5 MB.

Los cambios aparecen en el catálogo al actualizar la página. El sistema no procesa pagos ni registra pedidos: el cliente envía el carrito por WhatsApp y se confirma disponibilidad con Jacky.
