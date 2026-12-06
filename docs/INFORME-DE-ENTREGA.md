# Informe de entrega V1

Consulta el [informe de entrega V2](INFORME-V2.md) para el rediseño comercial, las pruebas y el catálogo DEMO.

## Entorno

Pruebas ejecutadas en Windows con Node 26.13.0 y npm 11.20.0. El lockfile de npm se generó y sincronizó con los workspaces. Se conservó `assets/brand/logo-original.webp` y se verificó que las copias públicas coinciden con el derivado para web. El catálogo local se entrega vacío, con las categorías base y una cuenta inicial de desarrollo.

## Módulos entregados

- **Tienda.** Catálogo con búsqueda, variantes, precios PEN, carrito, cupones y consultas. Los pedidos recalculan precios y total en D1 y reservan el stock dentro de la transacción. La cancelación restituye existencias.
- **Servicio técnico y atención.** Formularios de reparación, garantía, cotización, renovación, disponibilidad y vendedor. Se registran solicitudes, preferencias y transiciones. Los adjuntos de atención requieren acceso administrativo.
- **Administrador.** Pantalla de acceso con logo, rejilla y entrada animadas, segundo factor configurable, sesiones revocables, auditoría, catálogo, inventario, solicitudes, promociones y mensajería. El backend controla los permisos de propietario y operador.
- **Mensajería.** Click to Chat para once temas, producto y carrito. Adaptador de Cloud API, cola persistente, proveedor simulado, registro de estados, webhook firmado, reintentos limitados y bajas por solicitud.
- **ZYRO UI y laboratorio.** Campos con feedback visual y textual, resumen navegable, check de validación, indicador de contraseña, pasos, contador, dropzone, vista previa, carga, cancelación, skeleton, reintento, diálogo y toast. Los temas y la reducción de movimiento forman parte de los tokens compartidos.

## Cambios principales

| Área | Archivos |
|---|---|
| Tienda | `apps/storefront/src/pages/index.astro`, `src/pages/privacidad.astro`, `src/features/catalog/Store.tsx`, `src/features/repairs/`, `src/store.css`, `astro.config.mjs` |
| Panel | `apps/admin/src/app/App.tsx`, `src/features/users/Auth.tsx`, `src/features/products/Products.tsx`, `src/features/settings/Operations.tsx`, `src/styles.css`, `vite.config.ts` |
| Backend | `apps/api/src/index.ts`, `src/core/`, `src/modules/auth/`, `catalog/`, `requests/`, `media/`, `messaging/`, `wrangler.jsonc`, `database/migrations/0001_platform.sql` |
| Diseño y reglas | `apps/lab/`, `packages/ui/src/components/Validation.tsx`, `packages/ui/src/services/api.ts`, `packages/ui/src/styles.css`, `packages/config/src/theme.css`, `packages/domain/src/{validation,whatsapp}.ts` |
| Herramientas | `scripts/local.mjs`, `package.json`, `package-lock.json`, `eslint.config.mjs`, `playwright.config.ts`, `tests/`, `*.cmd`, `.gitignore` |

Zod, libphonenumber-js, image-size y OTPAuth se incorporaron a la aplicación. Playwright y ESLint con typescript-eslint se usan para verificación. Astro y su integración React se actualizaron para resolver los avisos detectados en el scaffold. Consulta las alternativas, licencias y decisiones en [validación](VALIDATION-SYSTEM.md) e [integración WhatsApp](WHATSAPP-INTEGRATION.md).

## Verificación realizada

| Comando o prueba | Resultado |
|---|---|
| `npm install` y `npm audit` | Instalación exitosa, lockfile disponible, auditoría con 0 vulnerabilidades detectadas. |
| `npm run setup`, `db:seed`, `admin:create`, `admin:reset-password`, `doctor` | Migración y categorías aplicadas. Creación inicial, nuevo intento idempotente y rotación local comprobados. La credencial final devuelve HTTP 200 con cambio obligatorio. ACL de Windows con herencia deshabilitada. |
| `npm test` y `npm run test:whatsapp` | 6 pruebas rápidas exitosas, 4 de ellas ejecutadas también en el comando específico de WhatsApp. |
| `npm run test:e2e` | 7 escenarios exitosos en Chromium y API. Incluyen acceso directo, contraseñas incorrectas, sesión expirada, roles, revocación, TOTP y repetición de código, limitación de intentos, catálogo, transacción de stock, adjuntos, idempotencia, estados firmados, formulario móvil y navegación de teclado. |
| `npm run lint`, `npm run typecheck`, `npm run build` | Correctos. Rollup informó dos anotaciones de comentarios de Zod que retira como parte del build. |
| `npm run dev`, comandos individuales, `npm run preview` y `npm run stop` | Las tres interfaces y la API respondieron en desarrollo y en vista previa. Se probó el arranque individual y la liberación de puertos. Los servicios quedaron activos en desarrollo y abiertos en Chromium visible. |
| `npm run db:backup` y restauración local SQL | Copia de estado y exportación correctas. Una importación en otra ruta recuperó el esquema, un usuario y dos categorías. |
| Revisión visual | Chromium de escritorio y emulación de móvil en tema claro y oscuro, sin desborde horizontal ni datos de credenciales en las capturas. Las ocho combinaciones comprobadas de texto, botón principal, hover y error superaron 4,5:1. |
| Click to Chat real | HTTP 200 en la página oficial de WhatsApp para el número autorizado en Chromium de escritorio y móvil emulado. La página presentó el destinatario y texto de desarrollo. |

## Pendientes para operación externa

- Credenciales del emisor, plantillas y webhook HTTPS de Meta, prueba de entrega real, y activación autorizada. La bandeja de conversaciones de equipo queda fuera de la implementación actual.
- Configuración y prueba de Turnstile con el dominio real, responsable y procedimiento de recuperación de producción, dominios, recursos remotos, presupuesto de ejecución y publicación autorizada.
- Carga de productos, fotos, precios, stock y garantías aportados por el cliente. Los valores usados en Playwright existen solo en bases de prueba. Los listados de catálogo y solicitudes tienen límites iniciales de 75 y 100 elementos. La paginación queda pendiente.
- La entrega real quedó sin verificar. WhatsApp Web no habilitó una sesión de envío en el navegador aislado y el acceso a WhatsApp Desktop no estuvo disponible en la herramienta de control del equipo.
