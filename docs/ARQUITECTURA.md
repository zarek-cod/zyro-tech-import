# Arquitectura

```text
Tienda Astro + React       Admin React + Vite       ZYRO UI LAB
          \                     /                         /
                 @zyro/ui + @zyro/config + @zyro/domain
                        API Hono /api/v1
          autenticación · catálogo · solicitudes · mensajería
                         D1 + R2 privado
```

Los esquemas compartidos generan errores por campo. La API agrega verificaciones de rol, referencias, inventario, precios, cupones, archivos y estados. Catálogo guarda precios en céntimos PEN. Una transacción D1 registra el pedido, sus líneas, el ajuste de inventario y los avisos en cola. Los triggers revalidan existencias y precio, y restituyen stock al cancelar. Los borradores y las fotos de productos no publicados quedan fuera del catálogo público.

El panel y la tienda consumen `/api/v1` en su propio origen. Los proxies de Vite y Astro apuntan al Worker local. En producción se requiere el mismo enrutamiento por HTTPS para conservar la cookie de sesión en el dominio administrativo. El origen administrativo puede estar separado del comercial.

R2 queda privado. La API transmite las fotos de fichas publicadas y verifica sesión y rol antes de entregar un adjunto de una solicitud. D1 guarda referencias y metadatos. Las fotos y los adjuntos se incluyen en un respaldo integral del estado local.

La cola D1 reserva cada envío antes de despacharlo. La aplicación conserva su estado aunque el Worker se reinicie. El cliente puede retirar el consentimiento por solicitud. Los webhooks firman el cuerpo HTTP sin transformar y actualizan por identificador de proveedor.

## Cambios en V2

- Astro genera las rutas comerciales. React administra el estado del carrito, favoritos y comparación en el navegador. La API pagina y filtra el catálogo, resuelve variantes y vuelve a calcular en céntimos al cotizar o registrar pedidos.
- El seguimiento consulta una solicitud mediante un token y devuelve su estado público. El acceso a los adjuntos y el detalle administrativo conservan autorización en el Worker.
- Theme Studio conserva borradores y publicaciones en D1. La tienda consume la última publicación y aplica sus tokens. Los banners se filtran por la ventana activa de campaña.
- DEMO usa su propia persistencia D1, R2 y cuenta administrativa bajo `.local/demo/`. Las pruebas de extremo a extremo crean otro estado aislado con sus propios puertos.

[Workers con Hono](https://hono.dev/docs/getting-started/cloudflare-workers) · [Transacciones por lote D1](https://developers.cloudflare.com/d1/worker-api/d1-database/) · [Cloudflare R2](https://developers.cloudflare.com/r2/)
