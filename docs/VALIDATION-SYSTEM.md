# Validación y estados de interfaz

`@zyro/domain` concentra esquemas de contacto, reparaciones, catálogo, carrito, contraseñas y WhatsApp. La API aplica los mismos esquemas con errores por campo y valida reglas que dependen de D1. Los teléfonos resultantes están normalizados a E.164. La verificación de formato no acredita uso, titularidad ni consentimiento.

| Flujo | Reglas principales |
|---|---|
| Producto | Nombre, categoría, marca, modelo relacionado, descripción, garantía, especificaciones, foto y variantes al publicar. SKU único, combinaciones de variantes únicas, stock entero, precios en céntimos y rango de batería, compatibilidad y precio regular mayor que cero al publicar. Se pueden guardar borradores incompletos. |
| Solicitud | Nombre, correo opcional, contacto normalizado, longitudes, descripción y consentimiento. Para reparaciones se exige marca, modelo y tipo de inconveniente. |
| Adjuntos | Hasta tres fotos de 3 MB por solicitud. JPEG, PNG y WebP con lectura de firma, estructura, dimensiones y coincidencia de MIME. El control lee la cabecera y el contenedor. Una operación de producción puede añadir reencodificación o análisis de malware según su política. |
| Pedido | Variantes activas, cantidades, inventario, descuento vigente, cupón, total reconfirmado y stock transaccional. Pantalla de error y reintento cuando cambian valores. |
| Duplicados | Clave de idempotencia para repetir la misma intención y huella de solicitud por ventana de 10 minutos. El servidor conserva la clave por un día. |
| Abuso | Límite temporal de formularios y acceso. Turnstile es obligatorio en producción y su validación incluye acción y hostname. |

## Decisiones y referencias

- Elegimos Zod y libphonenumber-js por sus esquemas compartidos y sus reglas de teléfonos internacionales. Licencias MIT en las versiones instaladas. Evaluamos Valibot MIT como alternativa modular, React Hook Form MIT y TanStack Form MIT para manejar formularios complejos. Los formularios actuales usan React, validación compartida y atributos nativos. [Zod](https://github.com/colinhacks/zod) · [libphonenumber-js](https://github.com/catamphetamine/libphonenumber-js) · [Valibot](https://github.com/open-circle/valibot) · [React Hook Form](https://github.com/react-hook-form/react-hook-form) · [TanStack Form](https://github.com/tanstack/form)
- Usamos image-size para inspeccionar dimensiones y el tipo inicial de las imágenes y OTPAuth para TOTP. Las dos versiones instaladas usan licencia MIT. [image-size](https://github.com/image-size/image-size) · [OTPAuth](https://github.com/hectorm/otpauth)
- El diseño usa componentes propios, formularios nativos y `dialog` con retorno de foco. Contrastamos el patrón con las pautas de WAI y Radix. El código y las animaciones son propios. [WAI](https://www.w3.org/WAI/tutorials/forms/notifications/) · [Radix Dialog](https://www.radix-ui.com/primitives/docs/components/dialog)

## Biblioteca y laboratorio

ZYRO UI incluye `Field`, `FormErrors`, `Feedback`, `PasswordRules`, `Stepper`, `PhotoInput` y el botón con carga. El laboratorio permite probar errores navegables, confirmación en línea, contador, progreso de formulario, cancelación de carga simulada, skeleton, caída/reintento, adjuntos con vista previa, diálogo con Escape y toast. Los estados incluyen texto e indicadores y respetan `prefers-reduced-motion`.

El login usa el logo de marca, rejilla animada, degradados, panel translúcido, brillo, anillos en movimiento y entrada CSS. La indicación de conexión refleja el endpoint de salud. El diseño conserva botones Liquid Fill y Glow Border del scaffold. La tienda usa la misma semántica visual en sus formularios.
