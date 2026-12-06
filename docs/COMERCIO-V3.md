# Motor comercial V3

## Datos y cálculo

- `0004_commercial_studio.sql` crea campañas, ofertas, versiones y el historial de beneficios por pedido. `0005_order_reservations.sql` registra el vencimiento de reservas recientes, controla cambios de ficha durante el pedido y protege el límite por teléfono declarado. Las tablas anteriores se conservan y los códigos anteriores usan sus reglas originales.
- Un pedido conserva precios base por variante y el desglose de descuentos al momento de registrarse. El motor trabaja con céntimos y puntos básicos. Redondea el importe hacia abajo y reparte el ahorro por `$discount × base acumulada / base total`, con aritmética entera. El resultado nunca supera la base elegible.
- En el alcance, los valores de un mismo grupo se unen y los grupos de inclusión se intersectan. Cualquier exclusión prevalece. Las reglas por tramo procesan unidades ordenadas de mayor a menor precio. Compra y recibe descuenta las unidades más económicas del grupo que cumple la regla. Los combos verifican cada variante y cantidad obligatoria.
- El catálogo anuncia precios para una unidad aplicando reglas automáticas compatibles. La cotización evalúa la cesta completa, incluidos cupón, cantidades, límites y combinaciones. Cuando hay cupones explícitos, se evalúan primero. Las reglas automáticas se ordenan por prioridad descendente, ahorro descendente y clave estable. Los beneficios solo se acumulan si todas las reglas involucradas lo permiten.
- La API acepta hasta tres códigos nuevos por pedido. Un código privado queda fuera de la lista pública. El código actúa como condición de acceso al beneficio. El teléfono declarado llega con el formulario final y es un dato diferente de una identidad verificada. El Worker calcula una referencia HMAC con el secreto del servidor para conservar el límite por teléfono al retirar los datos de contacto. Mantén la clave del entorno al migrarlo y documenta cualquier rotación planificada.

## Tiempo y reservas

Navidad DEMO comienza el **5 de diciembre de 2026 a las 00:00:00** y termina comercialmente el **25 de diciembre de 2026 a las 23:59:59**, hora de Lima. El límite exclusivo es **26 de diciembre, 00:00:00 UTC−05:00**, equivalente a **05:00:00 UTC**. Campaign Studio edita los instantes y los vuelve a publicar. El reloj DEMO ofrece escenarios previos, activos y finalizados. El reloj comercial de producción usa la hora del servidor.

El checkout vuelve a calcular el pedido y envía a D1 el registro, el stock y los beneficios en un solo `batch`. Los triggers comprueban disponibilidad, precio base, versión de ficha y de oferta, vigencia, canjes, límite diario, presupuesto y unidades promocionales antes de confirmar. Una cotización no reserva nada. Un pedido recibido reserva las unidades y el canje. Al atenderlo, el canje pasa a consumido. Si el pedido se cancela, el stock y el canje se liberan en la misma transacción. Un plazo configurable en Campaign Studio permite liberar automáticamente pedidos recibidos que vencieron. Aplica a pedidos futuros y vale 24 horas por defecto. La ruta de administración permite ejecutar la liberación manual y el Worker ejecuta el mismo proceso cuando se programa su cron.

Los pedidos cerrados conservan el snapshot comercial durante el mantenimiento. Después de 180 días se retiran los campos de contacto, la descripción y los avisos. La referencia protegida de un canje limitado queda en la base con acceso de servidor. Los límites por cliente identificados mediante verificación quedan pendientes de un mecanismo de identidad comercial.

[Transacciones de Cloudflare D1](https://developers.cloudflare.com/d1/worker-api/d1-database/) · [SQL de D1](https://developers.cloudflare.com/d1/sql-api/sql-statements/)
