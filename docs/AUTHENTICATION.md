# Autenticación administrativa

El Worker comprueba usuario o correo, contraseña y TOTP si se activó. El panel utiliza cookies HTTP-only, SameSite Strict y Secure en producción. La cookie de producción usa el prefijo `__Host-`. D1 guarda el hash del token opaco. La sesión dura 8 horas, o 7 días al recordar el equipo. La contraseña temporal da acceso por 15 minutos y el servidor exige cambiarla antes de abrir módulos privados. El límite de acceso es de 8 intentos por cuenta y 25 por origen de red durante una ventana de 15 minutos.

La contraseña se deriva mediante PBKDF2-HMAC-SHA-256 con 600 000 iteraciones y sal criptográfica. El cambio de contraseña actualiza una versión de autenticación que invalida las sesiones previas. Desde **Mi cuenta y seguridad** se puede rotar la contraseña, revisar accesos y revocar sesiones individuales o todas. El sistema audita accesos aceptados y rechazados, cierres, cambio y recuperación de contraseña, y activación de TOTP. [OWASP Password Storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)

El propietario administra catálogo, inventario, promociones, configuración de WhatsApp y auditoría. El operador puede consultar y atender solicitudes y pedidos, incluidos los adjuntos de estos. Los dos roles pueden administrar su propia seguridad. La autorización se aplica en cada ruta de API.

## Inicio y recuperación locales

`npm run setup` inicializa D1 y crea `administrador` en el almacenamiento local. El archivo `.local/ACCESO-ADMIN-LOCAL.txt` contiene la contraseña temporal y está fuera del contenido público. El script restringe el archivo a la cuenta que lo crea mediante ACL en Windows y modo 0600 en sistemas POSIX.

Para recuperar el acceso, el propietario con acceso al equipo ejecuta `npm run admin:reset-password`. Ese comando genera otra contraseña temporal, invalida las sesiones previas, borra el enrolamiento TOTP de la cuenta local y actualiza el archivo restringido. El control de propiedad del equipo y sus archivos verifica el acceso a este procedimiento. Un sistema remoto debe usar la verificación operativa del titular o un proveedor de identidad autorizado antes de emitir una credencial de recuperación.

## Segundo factor

El primer setup genera `AUTH_TOTP_KEY` en `.local/worker.env`. En **Mi cuenta y seguridad**, confirma la contraseña, agrega la clave al autenticador y escribe uno de sus códigos. El enrolamiento expira a los 10 minutos, revoca las sesiones anteriores y usa una ventana TOTP de ±1 período. Cada período aceptado se consume una vez. Los secretos se cifran con AES-GCM. Configura en producción una clave de 32 bytes codificada con 64 caracteres hexadecimales en el gestor de secretos del Worker. El respaldo cifrado de esta clave es necesario para recuperar los enrolamientos. [OTPAuth](https://github.com/hectorm/otpauth)

## Alta de producción

Ejecuta la inicialización únicamente cuando el cliente haya autorizado el entorno y una identidad propietaria. Un responsable con acceso restringido a D1 debe generar una sal de 16 bytes y una contraseña temporal con un CSPRNG en una estación segura, derivar el hash en el formato definido en `apps/api/src/core/crypto.ts` y aplicar la inserción del propietario con `must_change=1` mediante un canal administrativo autorizado. Entrega la contraseña por un canal seguro y de un solo uso. Valida login, rotación, revocación y presupuesto del Worker en staging antes de publicar el panel. `admin:create` y `admin:reset-password` están ligados al D1 local.
