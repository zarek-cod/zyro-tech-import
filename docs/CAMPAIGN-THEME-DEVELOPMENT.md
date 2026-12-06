# Desarrollo de una temática de campaña

El workspace `@zyro/campaigns` distingue el contrato de campaña, el motor de ofertas y las escenas de temporada. Navidad es la temática estacional implementada. Las campañas genéricas usan la presentación habitual de la tienda.

| Ubicación | Responsabilidad |
| --- | --- |
| `packages/campaigns/src/model.ts` | Contrato, validación de campañas y ofertas y estados de publicación. |
| `packages/campaigns/src/engine.ts` | Elegibilidad, calendario y cálculo independiente de la presentación. |
| `packages/campaigns/src/clock.ts` | Conversión de formularios en UTC−05:00 y reloj monotónico sincronizado con el Worker. |
| `packages/campaigns/src/themes/registry.ts` | Cargadores dinámicos de las escenas. |
| `packages/campaigns/src/themes/christmas/` | Manifiesto, escena, nieve y estilos aislados de Christmas Edition. |
| `apps/storefront/src/features/promotions` | Resuelve la escena con la publicación recibida de la API y muestra los beneficios vigentes. |
| `apps/admin/src/features/promotions/CampaignStudio.tsx` | Editor, fechas, configuración visual, vista previa y publicación autenticada. |

## Agregar un tema autorizado

1. Crea una carpeta propia dentro de `themes/` con manifiesto, escena, estilos y los componentes o efectos que necesite. El manifiesto define el identificador estable, el nombre público y las rutas de recursos. Usa los tokens tipográficos y de interacción compartidos. Los colores de campaña quedan dentro de su escena para conservar ambos temas de interfaz.
2. Añade un cargador en `themeRegistry` mediante `import()` y extiende el contrato de tema en `model.ts`. Si necesita controles visuales propios, define su esquema y valores predeterminados. Adapta también el `CHECK` de temas de `seasonal_campaigns` con una migración aditiva para las bases existentes y valida que las campañas históricas se sigan leyendo.
3. Añade el recurso autorizado a `assets/editorial/`, o crea una carpeta estacional si el volumen lo requiere. Sincroniza las copias que usa cada aplicación, registra procedencia y licencia, y optimiza imágenes antes de incluirlas. Gestiona artículos, disponibilidad y precios con los módulos comerciales.
4. Conecta el componente al render de la ruta de promociones y a la vista previa del editor. La escena recibe la publicación validada y la hora del servidor. La vista previa administrativa puede usar un estado temporal sin modificar la tienda.
5. Condiciona la carga a la fase activa o a la edición. Para efectos que ejecuten un bucle, comprueba `prefers-reduced-motion`, visibilidad y presencia en pantalla. Cancela cuadros, observadores y eventos al cerrar la vista. Mantén decoraciones fuera del orden de foco y usa `pointer-events: none`.
6. Prueba el primer y último instante, el desmontaje de la escena, los contrastes y la compra con el flujo normal. Documenta los límites de las reglas vinculadas y captura las vistas localmente con datos DEMO.

El registro no contiene un tema siguiente automático. Las reglas con `campaignId` necesitan una campaña publicada dentro de su intervalo `[inicio, fin)` y su propia vigencia. Las reglas independientes siguen su propia configuración.
