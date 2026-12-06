# Evidencia visual de ZYRO TECH IMPORT V3

Las 29 capturas muestran la aplicación local en ejecución en Chromium. Los precios, pedidos, promociones, inventario e imágenes de producto corresponden al entorno DEMO. La revisión autentica una cuenta de demostración para capturar el panel. Para reproducirla, prepara esa cuenta con `npm run review:prepare`, inicia DEMO y ejecuta `npm run review:v3`.

## Tienda y compra

| Pantalla | Evidencia |
| --- | --- |
| Inicio y catálogo | [Inicio](tienda/inicio.jpg) · [Catálogo](tienda/catalogo.jpg) · [Tarjeta de producto](tienda/tarjeta-de-producto.jpg) · [Ficha](tienda/ficha-de-producto.jpg) |
| Christmas Edition | [Nieve y contador](tienda/navidad-y-contador.jpg) · [Campaña finalizada](tienda/campana-finalizada.jpg) |
| Beneficios | [Combos](tienda/combos.jpg) · [Oferta relámpago](tienda/ofertas-relampago.jpg) · [Cupones públicos](tienda/cupones-publicos.jpg) |
| Pedido | [Carrito lateral](tienda/carrito-lateral.jpg) · [Compra directa](tienda/compra-directa.jpg) · [Cupón aplicado](tienda/cupon-aplicado.jpg) · [Cupón rechazado](tienda/cupon-rechazado.jpg) · [Progreso](tienda/progreso-del-beneficio.jpg) · [Detalle del progreso](tienda/progreso-detalle.jpg) |

## Business Studio y UI Lab

- [Dashboard](admin/business-studio.jpg) · [Campaign Studio](admin/campaign-studio.jpg) · [Nieve al 25](admin/particulas-bajas.jpg) · [Nieve al 92](admin/particulas-altas.jpg)
- [Coupon Studio](admin/coupon-studio.jpg) · [Programación exacta](admin/programacion-de-cupon.jpg) · [Calendario](admin/calendario-comercial.jpg)
- [Editor de productos](admin/editor-de-productos.jpg) · [Theme Studio](admin/theme-studio.jpg) · [Comercio y campañas en UI Lab](lab/campanas-y-cupones.jpg)

## Anchos y temas

- [iPhone emulado en oscuro](responsive/navidad-iphone.jpg) · [Android emulado](responsive/navidad-android.jpg) · [Tablet](responsive/navidad-tablet.jpg) · [320 px](responsive/navidad-320px.jpg)
- La revisión comprobó el ancho del catálogo y de la campaña en esos tamaños. Se corrigió el contraste de las acciones principales de Marketing después de revisar el tema oscuro. El tema de Navidad conserva la legibilidad del reloj y la navegación inferior en móvil.
- Las [referencias de regresión V3](baselines/) se comparan con `npm run test:visual`. Las [capturas anteriores](../README.md) mantienen los cambios de V1 a V2.
