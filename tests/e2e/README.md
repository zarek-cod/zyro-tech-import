# Pruebas funcionales

Instala Chromium con `npx playwright install chromium`. Detén el supervisor principal con `npm run stop` si está en ejecución y ejecuta `npm run test:e2e`.

La suite inicia las cuatro aplicaciones en puertos alternos con D1 y R2 aislados, cuenta de prueba y proveedor simulado. La contraseña aleatoria de las pruebas vive en memoria. El runner desactiva trazas, vídeo y captura automática de fallos para evitar registrar credenciales. Los directorios `.local/e2e-*` contienen únicamente datos de prueba y se pueden retirar cuando termine la suite.
