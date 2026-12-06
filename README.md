# ZYRO TECH IMPORT V2

Monorepo npm con tienda Astro y React, administrador React y Vite, API Hono en Cloudflare Workers y ZYRO UI LAB. El entorno local usa D1 y R2 simulados por Wrangler y un proveedor simulado de WhatsApp.

## Capturas de la tienda

Capturas tomadas en Chromium con la aplicación en ejecución y el catálogo DEMO.

![Portada de la tienda ZYRO TECH IMPORT en escritorio](docs/visual-review/v2/tienda/hero-claro.jpg)

| Catálogo de escritorio | Portada móvil |
| --- | --- |
| [![Catálogo con filtros y cuadrícula de productos](docs/visual-review/baselines/catalogo-escritorio.png)](docs/visual-review/v2/tienda/catalogo-y-filtros.jpg) | [![Portada de la tienda en Android](docs/visual-review/v2/responsive/tienda-android.jpg)](docs/visual-review/v2/responsive/tienda-android.jpg) |

La [galería completa](docs/visual-review/README.md) incluye la ficha de producto, carrito, servicio técnico, panel, Theme Studio y comparaciones con V1.

## Ejecutar DEMO

El catálogo DEMO incluye 36 productos y una campaña navideña.

```powershell
npm ci
npm run dev:demo
```

| Servicio | URL local |
| --- | --- |
| Tienda | <http://127.0.0.1:4321/> |
| Catálogo | <http://127.0.0.1:4321/catalogo/> |
| Administrador | <http://127.0.0.1:5173/> |
| ZYRO UI LAB | <http://127.0.0.1:4322/> |

El primer inicio administrativo exige reemplazar la contraseña temporal. DEMO guarda sus datos y su cuenta en `.local/demo/`. Para iniciar el entorno normal, detén DEMO con `npm run stop` y ejecuta `npm run setup` seguido de `npm run dev`. Consulta la [guía de ejecución](docs/GUIA-DE-EJECUCION.md).

- [Arquitectura](docs/ARQUITECTURA.md)
- [WhatsApp y alternativas evaluadas](docs/WHATSAPP-INTEGRATION.md)
- [Autenticación](docs/AUTHENTICATION.md)
- [Validación y ZYRO UI](docs/VALIDATION-SYSTEM.md)
- [Pruebas y entrega V2](docs/INFORME-V2.md)
- [Evidencias y revisión visual V2](docs/visual-review/README.md)
