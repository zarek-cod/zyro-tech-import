# Integración WhatsApp

**Destinatario inicial autorizado** · `+51 906 170 574` en Perú, `+51906170574` en E.164 y [enlace directo](https://wa.me/51906170574). El panel permite cambiar los destinos comercial y administrativo por separado. El emisor de Cloud API es un número registrado por Meta y lo identifica `WA_PHONE_NUMBER_ID` en el servidor. El WABA ID identifica la cuenta comercial y se usa para suscripciones y administración.

## Opciones consideradas

| Opción | Aplicación al proyecto |
|---|---|
| Click to Chat | Acceso directo sin proveedor de envíos. La conversación y el envío se confirman en WhatsApp. [WhatsApp Help Center](https://faq.whatsapp.com/5913398998672934/) |
| WhatsApp Business | Atención manual, enlaces cortos y catálogo de la app. Puede complementar la tienda. [Enlaces de WhatsApp Business](https://faq.whatsapp.com/502291734918768) |
| Cloud API directa | Opción oficial seleccionada para automatización. El adaptador usa HTTPS y `fetch`. Consulta tarifas vigentes por categoría y destino antes de activar. [Meta Cloud API](https://developers.facebook.com/documentation/business-messaging/whatsapp/overview) · [Precios](https://business.whatsapp.com/products/platform-pricing) |
| SDK y ejemplos | Se revisaron el SDK oficial de Node archivado, ejemplos de Meta bajo licencia Meta Platform Policy y el SDK comunitario meta-cloud-api. Se implementó un adaptador pequeño con el contrato HTTP de Meta. [SDK archivado](https://github.com/WhatsApp/WhatsApp-Nodejs-SDK) · [Ejemplos](https://github.com/fbsamples/whatsapp-api-examples) · [SDK comunitario](https://github.com/froggy1014/meta-cloud-api) |
| Bandeja de equipo | Chatwoot ofrece un canal oficial y plantillas para atención compartida. Su instalación y licencia de edición se deben evaluar para operación multiagente. [Repositorio](https://github.com/chatwoot/chatwoot) · [Canal WhatsApp](https://app.chatwoot.com/hc/user-guide/articles/1677832735-how-to-setup-a-whats_app-channel) |
| BSP | Twilio ofrece pago por uso con un cargo de plataforma adicional. 360dialog ofrece planes por número. Se conservan como alternativas si el cliente requiere que un proveedor gestione soporte o alta. [Twilio](https://www.twilio.com/en-us/whatsapp/pricing) · [360dialog](https://360dialog.com/pricing) |

## Configuración oficial

1. En Meta for Developers crea una app empresarial, añade el producto/caso de uso de WhatsApp y abre **API Setup**. En el remitente toma el **Phone Number ID**. Anota el **WhatsApp Business Account ID** en el inventario de la integración. Para la prueba selecciona el emisor de prueba de Meta y añade y verifica solo `+51906170574` como destinatario del entorno de pruebas.
2. Usa el token temporal de **API Setup** para el sandbox. Para operación continua, en **Business Settings → Users → System Users** crea un usuario de sistema, asigna la app y el WABA, y genera un token para esa app con `whatsapp_business_messaging`. La administración de plantillas/WABA requiere también `whatsapp_business_management`. Introduce el token mediante el gestor de secretos. En **App Settings → Basic** obtén el **App Secret**. Genera el **Verify Token** de webhook por tu cuenta con aleatoriedad criptográfica.
3. En **WhatsApp Manager → Message templates**, solicita aprobación de plantillas transaccionales para avisos de operación y de clientes. Define cuatro parámetros posicionales de cuerpo, en el orden título, código, fecha de Lima y enlace. El idioma configurado debe coincidir con el idioma aprobado. En el entorno de prueba incluye en el contenido aprobado el encabezado de desarrollo si Meta exige declararlo en el texto fijo. La geografía, finalidad y categoría influyen en elegibilidad y cobro. Mantén registros de opt-in y opt-out. [Inicio con Cloud API](https://developers.facebook.com/documentation/business-messaging/whatsapp/get-started) · [Política comercial](https://business.whatsapp.com/policy)
4. Configura el callback HTTPS `/api/v1/webhooks/whatsapp` con el token de verificación y suscribe el campo `messages` del WABA a la app. El Worker verifica el desafío, firma HMAC SHA-256 sobre el cuerpo original y filtra por Phone Number ID. Permite el callback del proveedor en el proxy y exclúyelo de la autenticación de navegador.
5. Valida dominios y permisos, revisión/verificación comercial cuando aplique, plantillas aprobadas y coste. El responsable solo debe habilitar un modo con envío real tras autorizar el uso.

| Variable de servidor | Contenido |
|---|---|
| `WA_MODE` | `mock` en local, `disabled` sin operación, `cloud-test` solo en desarrollo/pruebas, `cloud` solo en producción. |
| `WA_GRAPH_VERSION` | Versión activa de Graph API que muestra Meta al configurar el producto. |
| `WA_PHONE_NUMBER_ID` | ID numérico del emisor, copiado de API Setup. |
| `WA_TOKEN`, `WA_APP_SECRET`, `WA_VERIFY_TOKEN` | Secretos del servidor. |
| `WA_TEMPLATES` | JSON que asigna evento a `{ "name": "nombre_aprobado", "language": "es" }`. Claves específicas como `customer.diagnosis` o `admin.repair`, con fallback por audiencia `customer` o `admin`. |
| `WA_ADMIN_OPT_IN` | Número administrativo en E.164 cuyo consentimiento debe documentarse. Debe coincidir con la configuración del panel al operar en producción. |
| `ADMIN_URL`, `STORE_URL` | Orígenes HTTPS de los enlaces. El enlace administrativo exige sesión y acceso a la solicitud. |

## Operación y verificación

Los enlaces comerciales cubren once temas y el carrito completo. Los mensajes de producto usan la variante seleccionada. La cola notifica nuevas solicitudes y pedidos, cambios de estado, niveles de stock, pendientes y errores internos agrupados. El cuerpo que sale por Cloud API usa un código, fecha de Lima y enlace. Los datos del cliente, problema y adjuntos se consultan en el panel.

Los estados esperados son **En cola**, **Simulado**, **Aceptado por Meta**, **Enviado por Meta**, **Entregado**, **Leído**, **Fallido**, **Reintento programado**, **Sin consentimiento** y **Entrega sin confirmar**. Tras HTTP 429 se reintenta con espera creciente y un máximo de cuatro intentos. Una caída de red o respuesta ambigua se envía a revisión para evitar duplicados. Los estados avanzan mediante webhooks idempotentes. El límite por destino es de 12 intentos/hora en la cola.

Para una prueba manual sin credenciales, verifica texto, teléfono y enlace prellenado en Click to Chat y usa el encabezado `[ZYRO TECH IMPORT — PRUEBA DE DESARROLLO]` si vas a enviar un mensaje de prueba. Para la prueba de Cloud API, configura una base local nueva con `cloud-test`, un emisor de prueba y plantillas aprobadas. El código limita el envío real de ese modo al número autorizado y agrega el encabezado al título. Usa una solicitud de prueba y verifica el progreso de **Aceptado** a **Entregado** en el registro. El webhook requiere un callback HTTPS autorizado y alcanzable por Meta. Las pruebas integradas usan un webhook firmado local sin exponer el equipo.

La bandeja de conversaciones completa y la respuesta manual desde el panel quedan pendientes. El webhook gestiona estados y mensajes de baja exactos como **BAJA** o **STOP**. La tienda también ofrece un enlace privado para revocar avisos por solicitud. El sistema registra exclusivamente avisos transaccionales.
