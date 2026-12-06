# Sistema de diseño y catálogo de patrones

Identidad inicial: blanco, azul eléctrico, azul profundo, gris frío. Acentos semánticos verde/ámbar/rojo. Tipografía de sistema con Inter como preferencia si se instala legalmente. Logo oscuro sobre superficie blanca también en tema oscuro. Tokens CSS en `packages/config`.

| Patrón | Estado | Uso |
|---|---|---|
| Liquid fill | Base | Botón destacado |
| Glow border | Base | Botón secundario |
| Loading spinner | Implementado | Formularios y acciones HTTP |
| Morph to loader | Pendiente | Transición de botón a carga y resultado |
| Curved / pill buttons | Pendiente | Variantes de forma |
| Sidebar responsive | Base simple | Navegación admin |
| Theme toggle | Base | Claro/oscuro persistente |
| Stepper | Implementado | Solicitudes y laboratorio |
| Product card | Implementado | Fichas con variantes y stock |
| Cart drawer | Pendiente | Carrito lateral, focus trap |
| Sticky add to cart | Pendiente | Compra móvil |
| Breadcrumbs | Pendiente | Navegación y SEO |
| Toast / snackbar | Laboratorio | Confirmación accesible |
| Modal / alert dialog | Laboratorio | Confirmación con diálogo nativo |
| Tooltip / popover | Pendiente | Ayuda contextual |
| Badge / chip | Pendiente | Estado, filtros |
| Skeleton / shimmer | Laboratorio | Estado de carga |
| Mega menu / command palette | Pendiente | Navegación y búsqueda |
| Carousel / gallery / zoom | Pendiente | Productos y campañas |
| Accordion / tabs | Pendiente | Especificaciones |
| Comparison table | Pendiente | Comparador |
| Empty / error states | Implementado | Módulos, reintento y laboratorio |
| Scroll reveal / stagger | Pendiente | Entrada sutil |
| Animated counters / charts | Pendiente | Dashboard con datos reales |
| Combobox / select / pagination | Pendiente | Catálogo y administración |
| Dropzone | Implementado | Fotos, adjuntos y vista previa |
| Data table / bulk actions | Pendiente | Administración |

Candidatos para evaluación (no instalados): Motion (animación), Radix UI (primitivas accesibles), shadcn/ui (componentes personalizables), Lucide (iconos). Verificar repositorio y licencia vigente antes de integrar. No instalar varias bibliotecas que resuelven el mismo problema. Priorizar accesibilidad y rendimiento sobre cantidad de efectos. Evitar animaciones que interfieran con compra, scroll o lectura.
