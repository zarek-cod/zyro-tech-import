# Entrega local de ZYRO TECH IMPORT V2

La tienda, el panel y ZYRO UI LAB conservan la arquitectura npm, Astro, React, TypeScript y Hono. Antes de cambiar V1 se respaldaron el código en `.local/v1-source-20261205-124446` y el estado D1/R2, con exportación SQL, en `.local/respaldo-2026-12-05T17-44-44-738Z`. El logo original pasó la comparación SHA-256 con el respaldo.

## Cambios por área

| Área | Resultado | Archivos principales |
|---|---|---|
| Tienda | Portada comercial, mega menú, búsqueda con sugerencias, catálogo paginado, filtros, fichas con variantes, galería y zoom, favoritos, comparación, carrito, servicio, seguimiento y páginas informativas. El build genera 20 rutas, incluidas la portada y privacidad. | `apps/storefront/src/pages`, `apps/storefront/src/features`, `apps/storefront/src/store.css` |
| Panel | Acceso a pantalla completa, cambio inicial de contraseña, navegación agrupada, búsqueda de secciones y productos, actividad reciente, dashboard, tablas y editor de catálogo, campañas y Theme Studio. | `apps/admin/src/app/App.tsx`, `apps/admin/src/features` |
| Laboratorio | 27 ejemplos en seis grupos, con variantes, estados, interacciones, notas de accesibilidad y snippets cuando ayudan. | `apps/lab/src` |
| API | Búsqueda paginada, opciones del catálogo, consulta de estado mediante token, resumen de actividad, configuración versionada y metadatos adicionales de producto. Se conservaron las transacciones de stock, los roles, las sesiones, la cola de WhatsApp y el endpoint de salud. | `apps/api/src`, `database/migrations/0002_commerce_v2.sql`, `database/migrations/0003_product_content.sql`, `packages/domain/src` |
| Identidad y recursos | Logo original preservado, derivados horizontal, vertical y símbolo, variantes para ambos temas, favicon y tarjeta social. Lucide React y fuentes variables locales Manrope y Space Grotesk. | `assets/brand`, `assets/editorial`, `assets/demo`, `packages/config`, `packages/ui`, `package-lock.json` |
| Operación y verificación | Catálogo DEMO aislado, respaldo, arranque, capturas y regresión visual en Chromium. | `INICIAR-ZYRO.cmd`, `scripts/demo.mjs`, `scripts/local.mjs`, `scripts/visual-review.mjs`, `tests` |

El DEMO incluye 36 productos, 27 conjuntos de imágenes de referencia, la campaña navideña con nieve y cuenta regresiva, solicitudes, pedidos de ejemplo y un cupón. La tienda identifica ese entorno y los recursos generados. El arranque normal conserva la base original.

## Ejecución

Desde la raíz del proyecto, ejecuta `npm run dev:demo` o `INICIAR-ZYRO.cmd demo`. En el panel usa `administrador` y lee la contraseña temporal en `.local/demo/ACCESO-ADMIN-DEMO.txt`. La cuenta de desarrollo normal tiene su propio archivo `.local/ACCESO-ADMIN-LOCAL.txt`.

| Servicio | URL local |
|---|---|
| Inicio | <http://127.0.0.1:4321/> |
| Catálogo | <http://127.0.0.1:4321/catalogo/> |
| Ficha DEMO · iPhone 16 Pro | <http://127.0.0.1:4321/producto/?id=eb650ebd-42b0-493a-84b2-25d4c7518680> |
| Administrador | <http://127.0.0.1:5173/> |
| ZYRO UI LAB | <http://127.0.0.1:4322/> |
| Salud de la API | <http://127.0.0.1:8787/api/v1/health> |

Consulta los pasos de instalación, respaldo y configuración en la [guía de ejecución](GUIA-DE-EJECUCION.md). El [informe visual](visual-review/README.md) enlaza las capturas antes y después, las referencias de navegador y de código, y las licencias.

## Verificación del 5 de diciembre de 2026

| Comando | Resultado |
|---|---|
| `npm install` y `npm audit` | Lockfile actualizado. La auditoría reportó 0 vulnerabilidades. |
| `npm test` | 6 pruebas aprobadas. |
| `npm run test:e2e` | 8 pruebas aprobadas. Incluyen autenticación y segundo factor, permisos, precios y stock, adjuntos privados, navegación móvil, teclado y Theme Studio. |
| `npm run test:visual` | 2 casos aprobados contra 4 capturas de referencia. |
| `npm run review:visual` | 30 capturas V2 y comprobación de ancho en 9 tamaños. Hay 6 capturas V1 para comparar. |
| `npm run lint` y `npm run typecheck` | Completados sin errores. |
| `npm run build` | Compilaron los workspaces. Vite y Rollup emitieron avisos sobre anotaciones de dependencias. El Worker se compiló con `--dry-run`. |
| `npm run dev`, `npm run dev:demo` y `npm run doctor` | Los cuatro servicios respondieron en ambos modos. El arranque normal reportó `demo=false`. DEMO reportó `demo=true` y 36 fichas. |

Se abrió una ventana Chromium maximizada, con un ancho real de 1920 px y cinco pestañas. Incluye inicio, catálogo, ficha, administrador en la pantalla de acceso y laboratorio.

## Alcance y pendientes

- Las fichas tienen títulos, descripciones y datos comerciales dinámicos. Queda pendiente prerenderizar cada producto para indexadores que no ejecutan JavaScript.
- Theme Studio configura la identidad, la densidad y el orden de campañas. La estructura general de las secciones, el header y el footer sigue definida en componentes. Para banners se seleccionan recursos de la biblioteca editorial incorporada.
- La verificación móvil se hizo con emulación de Chromium. Quedan por verificar el teclado virtual y los gestos en dispositivos físicos.
- La conexión de WhatsApp Cloud y Turnstile con credenciales reales, la carga de stock y fotos comerciales propias y la publicación quedan sujetas a la configuración del entorno real.
