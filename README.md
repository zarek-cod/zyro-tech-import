# ZYRO TECH IMPORT V3

Monorepo npm con tienda Astro y React, administrador React y Vite, API Hono en Cloudflare Workers y ZYRO UI LAB. El entorno local usa D1 y R2 simulados por Wrangler y un proveedor simulado de WhatsApp.

## Capturas de la tienda

Capturas tomadas en Chromium con la aplicación en ejecución y el catálogo DEMO.

![Christmas Edition de ZYRO TECH IMPORT en Chromium](docs/visual-review/v3/tienda/navidad-y-contador.jpg)

| Catálogo de escritorio | Portada móvil |
| --- | --- |
| [![Catálogo con filtros y cuadrícula de productos](docs/visual-review/v3/tienda/catalogo.jpg)](docs/visual-review/v3/tienda/catalogo.jpg) | [![Promociones en Android](docs/visual-review/v3/responsive/navidad-android.jpg)](docs/visual-review/v3/responsive/navidad-android.jpg) |

La [galería V3](docs/visual-review/v3/README.md) incluye Navidad, el carrito, la compra directa y los módulos de Business Studio. Las [capturas de V1 y V2](docs/visual-review/README.md) permiten comparar las versiones anteriores.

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
| Christmas Edition | <http://127.0.0.1:4321/promociones/> |
| Administrador | <http://127.0.0.1:5173/> |
| Campaign Studio | <http://127.0.0.1:5173/campanas> |
| Coupon Studio | <http://127.0.0.1:5173/cupones> |
| ZYRO UI LAB | <http://127.0.0.1:4322/> |

El primer inicio administrativo exige reemplazar la contraseña temporal. DEMO guarda sus datos y su cuenta en `.local/demo/`. Para iniciar el entorno normal, detén DEMO con `npm run stop` y ejecuta `npm run setup` seguido de `npm run dev`. Consulta la [guía de ejecución](docs/GUIA-DE-EJECUCION.md).

- [Arquitectura](docs/ARQUITECTURA.md)
- [WhatsApp y alternativas evaluadas](docs/WHATSAPP-INTEGRATION.md)
- [Autenticación](docs/AUTHENTICATION.md)
- [Validación y ZYRO UI](docs/VALIDATION-SYSTEM.md)
- [Entrega V3](docs/INFORME-V3.md)
- [Reglas comerciales y migraciones](docs/COMERCIO-V3.md)
- [Desarrollo de temáticas](docs/CAMPAIGN-THEME-DEVELOPMENT.md)
