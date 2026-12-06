# Entrega de ZYRO TECH IMPORT V3

## Funcionalidades

- **Navidad.** Página comercial independiente en `/promociones/`. Hero en azul profundo, nieve y destellos en Canvas, iluminación, contador sincronizado, filtros, combos, cupones, relámpagos y estado finalizado. El único tema estacional implementado es Navidad. La campaña DEMO empieza el 5 de diciembre de 2026 a las 00:00 y su instante de fin exclusivo es el 26 de diciembre de 2026 a las 00:00 en Lima.
- **Comercio.** Cupones privados o públicos, permanentes, periódicos o programados hasta el minuto o segundo. Reglas por importe, cantidad, variante, categoría, marca y condición. Descuentos de porcentaje, fijo, precio objetivo, por niveles y compra y recibe. El tope global, el presupuesto, las unidades y el límite por teléfono se comprueban al registrar pedidos. Los códigos de V2 siguen consultables y editables.
- **Compra.** Botones visibles, selector de variantes, carrito con artículos guardados, deshacer, desglose, comprobación de precios, cupones y progreso. Comprar ahora usa una selección de sesión independiente. El registro mantiene el flujo por WhatsApp y el proveedor simulado en DEMO.
- **Panel.** Business Studio, Campaign Studio, Coupon Studio, editor de descuentos, combos y relámpagos. Calendario de mes, semana y día, historial de reglas, generación de códigos, CSV, simulador y guía interactiva. El editor de productos enlaza a las reglas aplicables. Theme Studio sigue administrando la identidad general y sus recursos editoriales.
- **Laboratorio.** Ejemplos interactivos de campaña y contador, intensidad de nieve, vigencia, validación y progreso de cupones y confirmación de compra de combo. Las escenas usan el mismo paquete interno que la tienda.

## Revisión y ejecución

- [Guía de ejecución](GUIA-DE-EJECUCION.md) · [Galería V3](visual-review/v3/README.md) · [Investigación](INVESTIGACION-V3.md)
- [Reglas y migraciones](COMERCIO-V3.md) · [Desarrollo de futuras temáticas](CAMPAIGN-THEME-DEVELOPMENT.md)

Desde la raíz, ejecuta `npm ci` y `npm run dev:demo`. En Windows también puedes usar `INICIAR-ZYRO.cmd demo`. El acceso administrativo local conserva `administrador` y la ubicación `.local/demo/ACCESO-ADMIN-DEMO.txt` para su contraseña temporal. La base de trabajo normal y la cuenta de revisión visual se guardan aparte.

| Vista | Dirección local |
| --- | --- |
| Navidad | <http://127.0.0.1:4321/promociones/> |
| Catálogo | <http://127.0.0.1:4321/catalogo/> |
| Compra directa | El botón **Comprar ahora** abre <http://127.0.0.1:4321/comprar/> con la variante elegida. |
| Campaign Studio | <http://127.0.0.1:5173/campanas> |
| Coupon Studio | <http://127.0.0.1:5173/cupones> |
| Calendario | <http://127.0.0.1:5173/calendario> |
| ZYRO UI LAB | <http://127.0.0.1:4322/> |

Cupones de demostración. `CINCO20` permite probar la cantidad mínima con cinco accesorios elegibles. `REGALO15` usa un importe mínimo y un canje por teléfono declarado. `ZYROSIEMPRE` sigue vigente fuera de Navidad. `VENCIDO26`, `PROGRAMADO26` y `AGOTADO26` muestran los otros estados mientras se usa el reloj de la temporada inicial.

## Verificación

| Comando | Resultado |
| --- | --- |
| `npm ci` | Instalación completada. npm informó cero vulnerabilidades y avisos de scripts de paquetes y de una dependencia en desuso. |
| `npm test` | 10 pruebas aprobadas. Cubren los límites de la ventana, horarios en Lima, cantidades, descuentos y compatibilidad anterior. |
| `npm run test:e2e` | 10 pruebas aprobadas. Incluyen permisos, último canje concurrente, última unidad, cancelación y caducidad de reservas, cambio de precio y compra directa con carrito separado. |
| `npm run test:visual` | 3 casos aprobados contra 5 referencias V3. |
| `npm run review:v3` | 29 capturas en Chromium. Se comprobó el ancho en escritorio, tablet, iPhone y Android emulados y una vista de 320 px. |
| `npm run lint`, `npm run typecheck`, `npm run build` | Completados. El empaquetado emitió avisos de anotaciones de dependencias. El Worker se compiló con `--dry-run`. |
| `npm run setup`, `npm run db:migrate`, `npm run dev`, `npm run doctor` | Migraciones aditivas aplicadas y cuatro servicios locales comprobados. El entorno normal respondió con `demo=false`. |
| `npm run db:reset:demo`, `npm run db:seed:demo`, `npm run dev:demo` | DEMO anterior archivado. Se creó un entorno aislado con 36 productos y 27 conjuntos de imágenes, con siembra idempotente. |
| `npm run preview` y `INICIAR-ZYRO.cmd demo` | La vista compilada respondió por HTTP. El comando de Windows inició la instancia DEMO que quedó abierta en diez pestañas. |

Antes de modificar V2 se creó un respaldo local del código con Git y de D1/R2 con exportación SQL. `main` conserva la V2 publicada. Los cambios de V3 se prepararon en `desarrollo/v3`. El logo original conserva el SHA-256 de V2. Gitleaks revisó el historial y los cambios preparados.

La revisión corrigió el contraste de las acciones del panel oscuro, la pérdida de selección al iniciar compra directa y el recuento de reservas liberadas. D1 incluía los cambios de los disparadores en el total. La operación ahora cuenta los pedidos que devuelve la actualización.

## Pendientes

- Verificación comercial de identidad, segmentación fiable de clientes y límites independientes para cada producto de una misma regla.
- Media Studio, QR de cupones, importaciones, precios mayoristas, reseñas y tarjetas de regalo. El panel actual evita ofrecer accesos a estas ampliaciones.
- Edición masiva de fichas, historial especializado de cambios de precio y cálculo de margen con costos registrados. El editor actual gestiona las variantes, stock, fotos y publicación de cada ficha.
- Prueba física en teléfonos y configuración externa de Turnstile, cron del Worker y WhatsApp Cloud con credenciales autorizadas. Las capturas y los resultados corresponden al entorno local.
