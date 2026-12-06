# Revisión visual de ZYRO TECH IMPORT V2

Las capturas se hicieron en Chromium con el catálogo DEMO y temas claro y oscuro. Las pantallas autenticadas usan una cuenta de revisión exclusiva de DEMO. Las pruebas funcionales usan otra base aislada. La ruta de salud sigue respondiendo con JSON.

## Comparaciones

| Pantalla | V1 | V2 |
|---|---|---|
| Portada | [Portada anterior](v1/tienda-escritorio.png) | [Inicio completo](v2/tienda/inicio-claro.jpg) · [Hero](v2/tienda/hero-claro.jpg) · [Oscuro](v2/tienda/inicio-oscuro.jpg) |
| Acceso | [Acceso anterior](v1/admin-escritorio.png) | [Acceso V2](v2/admin/login-claro.jpg) · [Configuración inicial](v2/admin/configuracion-inicial.jpg) |
| Laboratorio | [Laboratorio anterior](v1/lab-escritorio.png) | [Galería clara](v2/lab/galeria-clara.jpg) · [Formularios oscuros](v2/lab/formularios-oscuro.jpg) · [Animaciones](v2/lab/animaciones-oscuro.jpg) |
| Móvil | [Tienda anterior](v1/tienda-movil-oscuro.png) | [Android](v2/responsive/tienda-android.jpg) · [iPhone](v2/responsive/tienda-iphone.jpg) · [Acceso iPhone](v2/responsive/login-iphone.jpg) |

- **Tienda.** [Catálogo y filtros](v2/tienda/catalogo-y-filtros.jpg), [ficha](v2/tienda/ficha-de-producto.jpg), [seminuevo](v2/tienda/ficha-seminuevo.jpg), [carrito lateral](v2/tienda/carrito-lateral.jpg), [resumen](v2/tienda/carrito-resumen.jpg), [servicio técnico](v2/tienda/servicio-tecnico.jpg), [seguimiento](v2/tienda/seguimiento-demo.jpg) y [Navidad](v2/tienda/campana-navidad.jpg).
- **Panel.** [Dashboard](v2/admin/dashboard.jpg), [gestión de productos](v2/admin/gestion-de-productos.jpg), [editor de productos](v2/admin/editor-de-productos.jpg), [Theme Studio claro](v2/admin/theme-studio.jpg) y [Theme Studio oscuro](v2/admin/theme-studio-oscuro.jpg).
- **Pantallas grandes.** [Tienda 2560 × 1440](v2/responsive/tienda-2560x1440.jpg), [tienda 1920 × 1080](v2/responsive/tienda-1920x1080.jpg), [login 2560 × 1440](v2/responsive/login-2560x1440.jpg), [login 1920 × 1080](v2/responsive/login-1920x1080.jpg) y [tablet](v2/responsive/tienda-tablet.jpg).

## Hallazgos y correcciones

- La franja a la derecha tenía dos causas observables. En varias capturas el lienzo renderizado terminaba cerca de 1440 px mientras la ventana seguía. El navegador de V1 se abrió con un viewport emulado fijo de 1440 × 940. Además el panel V1 limitaba su columna principal a 1200 px dentro del grid. V2 ocupa la columna restante y el login cubre toda la ventana. El inicio separa el fondo a sangrado de los contenedores de contenido centrados.
- El logo V1 competía con el hero y aparecía dentro de un fondo blanco. V2 usa un lockup horizontal y un isotipo recortados de la marca original, con variantes para ambos temas. La portada da el primer plano a los equipos. El login integra el símbolo en la escena lateral.
- Los formularios estaban demasiado presentes en el inicio. V2 distribuye catálogo, fichas, atención, seguimiento y compra en rutas independientes. Los enlaces comerciales se organizan mediante controles con iconos, una cabecera contextual y un acceso a WhatsApp.
- En la primera revisión V2, el encuadre ultrawide recortaba los equipos, el acceso móvil dedicaba demasiado alto a la imagen y se veía la barra de desarrollo de Astro. Se cambió el ajuste de imagen en ultrawide, se acortó la escena móvil y se ocultó la barra de desarrollo. Se repitieron las capturas y las verificaciones de ancho.

## Referencias visuales y recursos

Se abrieron las referencias en Chromium. Nothing y DJI mostraron el valor de dedicar superficie a una fotografía de producto con texto breve y contraste deliberado. Samsung Perú mostró categorías visuales y una cabecera móvil con acciones compactas. Stripe y Vercel Design guiaron la separación entre una composición expresiva y formularios sobrios. Shopify Theme Store, Awwwards, React Bits y Storybook aportaron referencias para densidad visual, navegación de ejemplos y estados interactivos. Apple Store y Linear respondieron, pero sus capturas parciales no se usaron como evidencia para decidir el layout.

[Nothing](https://nothing.tech/) · [DJI Store](https://store.dji.com/) · [Samsung Perú](https://www.samsung.com/pe/smartphones/) · [Stripe](https://stripe.com/payments) · [Vercel Design](https://vercel.com/design) · [Shopify Theme Store](https://themes.shopify.com/) · [Awwwards E-commerce](https://www.awwwards.com/websites/e-commerce/) · [React Bits](https://reactbits.dev/) · [Storybook](https://storybook.js.org/)

| Referencias de código | Decisión aplicada |
|---|---|
| [Next.js Commerce](https://github.com/vercel/commerce), [Medusa](https://medusajs.com/nextjs-commerce), [Saleor Storefront](https://github.com/saleor/storefront), [Hydrogen](https://github.com/Shopify/hydrogen) | Separar búsqueda, colecciones, detalle y checkout. Conservar Astro, React y Hono y evitar un segundo motor comercial. |
| [React Bits](https://github.com/DavidHDev/react-bits), [Magic UI](https://github.com/magicuidesign/magicui), [Motion Primitives](https://github.com/timc1/motion-primitives), [Embla](https://github.com/davidjerleke/embla-carousel) | Revisar entradas, rellenos, máscara y carrusel. Implementar transiciones y controles propios en CSS y React. |
| [Storybook](https://github.com/storybookjs/storybook), [Ladle](https://github.com/tajo/ladle), [WAI Dialog](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/) | Organizar el laboratorio en categorías con demos e instrucciones. Reusar el diálogo nativo y su comportamiento de foco. |

Se incorporaron Lucide React (ISC) para un set coherente de iconos y las fuentes variables Manrope y Space Grotesk (OFL-1.1) autohospedadas con Fontsource. Los ejemplos de otros repositorios se usaron como referencias. Consulta la [procedencia de las imágenes](RECURSOS.md).

## Comprobaciones visuales

- La matriz de revisión comprueba ancho y desborde en portada, ficha, acceso y laboratorio a 2560 × 1440, 1920 × 1080, 1440 × 900, 1366 × 768, 1280 × 720, tablet, iPhone 14 emulado, Pixel 7 emulado y 320 px. Playwright verifica las interacciones del formulario, filtros, carrito, estados de carga y modal.
- Las pruebas de regresión comparan cuatro referencias de píxeles en Chromium. Se fijaron en Windows y están en [baselines](baselines/).
- El laboratorio ofrece 27 ejemplos en seis grupos. Incluye avisos, stepper, fotos, modales, drawers, estados, barras, carrusel, aurora, brillo, inclinación 3D, parallax, línea de tiempo, contador y transición compartida. La vista de acceso del laboratorio se identifica como una demostración visual.
- Las pruebas móviles usan emulación de Chromium. La interacción física con teclado virtual y gestos de dispositivos reales queda pendiente. La ficha usa datos dinámicos en una ruta estática con identificador. La etiqueta de título y descripción se actualiza al cargar. Falta prerenderizado individual para bots que no ejecuten JavaScript.
