# Guía de ejecución de ZYRO TECH IMPORT

Ejecuta los comandos desde la carpeta raíz que contiene `package.json`.

## Primer arranque

Usa Windows PowerShell, Node.js 22.23.4 o posterior y npm. El entorno se verificó con Node 26.13.0 y npm 11.20.0. El archivo `package-lock.json` fija las versiones de Astro, React, Vite, Hono, Wrangler, Zod, libphonenumber-js, image-size, OTPAuth, Playwright y ESLint.

```powershell
npm install
npm run setup
npm run dev
```

También puedes usar `INSTALAR-ZYRO.cmd` y `INICIAR-ZYRO.cmd`. Setup aplica migraciones a `.local/state`, prepara las variables del Worker local y crea la cuenta inicial si falta. El supervisor comprueba los puertos, publica el estado y las direcciones y ejecuta el Worker local con D1 y R2 simulados. Usa `npm run stop`, `DETENER-ZYRO.cmd` o Ctrl+C en la terminal del supervisor para detener los procesos de ese arranque.

| Servicio | Dirección |
|---|---|
| Tienda | [127.0.0.1:4321](http://127.0.0.1:4321/) |
| Administrador | [127.0.0.1:5173](http://127.0.0.1:5173/) |
| Backend | [127.0.0.1:8787/api/v1/health](http://127.0.0.1:8787/api/v1/health) |
| ZYRO UI LAB | [127.0.0.1:4322](http://127.0.0.1:4322/) |

Usa las direcciones `127.0.0.1` de manera consistente. Accede con `administrador` y la contraseña de `.local/ACCESO-ADMIN-LOCAL.txt`. Completa el cambio obligatorio al ingresar. El panel permite cambiar la contraseña de nuevo en **Mi cuenta y seguridad**. Conserva la nueva contraseña en un gestor y elimina el archivo temporal cuando ya no lo necesites.

## Comandos desde la raíz

Levantamiento de V3 con datos de demostración.

```powershell
npm run stop
npm run dev:demo
```

También puedes ejecutar `INICIAR-ZYRO.cmd demo`. El modo DEMO usa los mismos puertos con estado separado en `.local/demo/state`. Su usuario es `administrador` y su clave inicial se guarda en `.local/demo/ACCESO-ADMIN-DEMO.txt`. La cuenta de desarrollo normal sigue usando `.local/ACCESO-ADMIN-LOCAL.txt`. El proveedor de WhatsApp de DEMO está configurado como simulado.

| Comando | Resultado |
|---|---|
| `npm run dev:store` | Tienda de desarrollo. Para datos necesita la API en 8787. |
| `npm run dev:admin` | Administrador de desarrollo. Para iniciar sesión necesita la API en 8787. |
| `npm run dev:api` | Worker local con D1, R2 y tareas programadas. |
| `npm run dev:lab` | Laboratorio visual independiente. |
| `npm run db:migrate` o `npm run db:seed` | Aplica el esquema y las categorías base. Es idempotente. |
| `npm run db:seed:demo` | Inicializa de forma idempotente 36 fichas, 27 referencias de imágenes, variantes, cupón y campaña navideña. |
| `npm run db:reset:demo` | Con los servicios detenidos, archiva la carpeta DEMO anterior bajo `.local` y vuelve a crear las muestras. |
| `npm run review:prepare` | Prepara una cuenta exclusiva de revisión en la base DEMO con los servicios detenidos. |
| `npm run review:visual` | Captura pantallas y recorre la matriz de tamaños con DEMO en ejecución. |
| `npm run test:visual` | Compara las referencias en Chromium con DEMO en ejecución. |
| `npm run admin:create` | Inicializa la cuenta local sin sustituir una existente. |
| `npm run admin:reset-password` | Rota la credencial local, obliga a cambiarla y revoca las sesiones y el segundo factor anterior. |
| `npm run doctor` | Informa la versión de Node, el estado HTTP y de puertos y la existencia del archivo de acceso. |
| `npm test` | Pruebas rápidas del repositorio, esquemas y mensajería. |
| `npm run test:whatsapp` | Pruebas del enlace, textos y respuestas de Graph con transporte simulado. |
| `npm run test:e2e` | Pruebas API y Chromium con base y archivos aislados. Ejecuta primero `npx playwright install chromium`. Detén el supervisor antes, porque Astro permite un servidor de desarrollo por proyecto. |
| `npm run lint` | Revisión estática de JavaScript y TypeScript con ESLint. |
| `npm run check` o `npm run typecheck` | Comprobación TypeScript de los cuatro servicios. |
| `npm run build` | Compila las interfaces y empaqueta el Worker en modo dry run. |
| `npm run preview` | Sirve los artefactos compilados tras `npm run build` con los puertos habituales y el Worker local. Detén primero el entorno de desarrollo. |
| `npm run db:backup` | Copia D1 y R2 a una carpeta de respaldo y exporta un SQL local. |

`PROBAR-ZYRO.cmd` ejecuta las pruebas rápidas, TypeScript y Playwright después de instalar Chromium.

## WhatsApp

En el panel abre **WhatsApp** para cambiar el número comercial y el destinatario administrativo. El valor inicial es `+51906170574`. La tienda abre enlaces con mensajes prerrellenados. En desarrollo el registro muestra **Simulado** para envíos procesados por el proveedor local. Consulta la [configuración oficial y el procedimiento de prueba](WHATSAPP-INTEGRATION.md) antes de conectar Cloud API.

## Fallos frecuentes

- **Puerto ocupado.** Ejecuta `npm run doctor` y detén el supervisor con `npm run stop` si pertenece a este proyecto. Si el ocupante es otro programa, ciérralo tú o conserva ese programa y libera los puertos después.
- **La tienda o el panel no conectan.** Comprueba el endpoint de salud y la compilación. Si falta el esquema, ejecuta `npm run db:migrate` antes de arrancar.
- **Archivo de acceso inválido tras un cambio.** La contraseña temporal queda obsoleta al cambiarla. Para recuperar el acceso usa `npm run admin:reset-password` exclusivamente en el entorno local.
- **Playwright no encuentra Chromium.** Ejecuta `npx playwright install chromium`. La suite usa los puertos 14321, 15173, 18787 y 14322 y crea un estado aislado bajo `.local/e2e-*`.
- **Turnstile rechaza el envío.** Renueva el reto. En producción revisa el hostname, las claves de servidor y cliente y que `STORE_URL` identifique el origen registrado.

## Copia y recuperación

Detén el entorno y ejecuta `npm run db:backup`. El comando copia D1 y R2 a `.local/respaldo-*/.wrangler/state` y genera `database.sql` en la misma carpeta de respaldo. Guarda la copia en almacenamiento restringido. Mantén las claves de TOTP en un respaldo cifrado y separado. Comprueba la restauración en otra ruta y con un entorno aislado antes de reemplazar el estado usado.

Para recuperar el entorno, detén ZYRO, respalda el estado vigente y restaura el contenido de la carpeta `.wrangler/state` del respaldo en `.local/state`. Arranca el entorno y verifica salud, acceso y fotos. Para comprobar una exportación SQL, abre `apps/api` y usa la ruta a una carpeta vacía.

```powershell
npm exec -- wrangler d1 execute DB --local --persist-to ../../.local/restauracion --file ../../.local/respaldo-AAAA/database.sql
npm exec -- wrangler d1 execute DB --local --persist-to ../../.local/restauracion --command "SELECT count(*) FROM products"
```

Un respaldo SQL solo recupera los metadatos de fotos. La recuperación de R2 necesita los objetos de la copia integral.

## Despliegue autorizado

1. Compila y ejecuta las pruebas. Define los dominios HTTPS, el responsable del entorno, la política de datos y los recursos Cloudflare del cliente.
2. Prepara una configuración separada con el ID real de D1, un bucket R2 privado, `APP_ENV=production`, `ALLOWED_ORIGINS` con los dos orígenes, `ADMIN_URL`, `STORE_URL` y un cron para el Worker. Conserva `workers_dev: false` y conecta únicamente los dominios autorizados.
3. Carga `TURNSTILE_SECRET` y `AUTH_TOTP_KEY` como secretos de Cloudflare. Publica `TURNSTILE_SITE_KEY` en las variables del Worker y registra el dominio de tienda en Turnstile. Crea el propietario de producción con la operación restringida descrita en [autenticación](AUTHENTICATION.md).
4. Aplica migraciones al D1 autorizado. Despliega el Worker en las rutas HTTPS `/api/v1/*` y sirve los directorios `apps/storefront/dist` y `apps/admin/dist` en sus respectivos orígenes. En el administrador configura el fallback del HTML para rutas de React. Excluye `.local` y los archivos de entorno de todos los despliegues.
5. Verifica en staging el proxy, los encabezados, los permisos, el comportamiento real de Turnstile y el presupuesto de CPU del hash. Mantén `WA_MODE=disabled` hasta la aprobación y prueba autorizada de Cloud API.

[Cloudflare D1](https://developers.cloudflare.com/d1/) · [Validación de Turnstile](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/)
