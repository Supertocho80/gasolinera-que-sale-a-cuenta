# App para Android

## Qué es

La aplicación de Android es una **Trusted Web Activity (TWA)** que envuelve la web en vivo (`https://gasolinera.foo.ng/`).

- Se actualiza sola cada vez que cambia la web, sin necesidad de descargar nada nuevo.
- Solo hace falta reinstalar el APK si cambia el propio envoltorio de Android (permisos, icono, configuración de TWA, etc.).

## Requisitos

- **Android 7.0** (API 24) o superior.
- **Chrome** u otro navegador compatible con TWA actualizado.

## Instalación

1. Descarga `gasolinera-1.1.1.apk` en tu móvil desde la sección **Releases** del repositorio en GitHub.
2. Abre el archivo descargado desde las notificaciones o el gestor de archivos.
3. Si Android lo solicita, activa **«Instalar apps desconocidas»** para el navegador (o gestor de archivos) desde el que lo abres.
4. Pulsa **Instalar**. Es normal que aparezca un aviso de **Play Protect** porque el APK se distribuye fuera de Google Play; acepta para continuar.
5. Al abrir la app por primera vez, la propia app te pedirá permiso de **ubicación** para mostrar las gasolineras cercanas. Si lo deniegas, te mostrará un aviso con acceso directo a los ajustes de Android (*Ajustes > Aplicaciones > Gasolinera > Permisos > Ubicación > «Permitir solo mientras se usa la app»*) o la opción de seguir sin ubicación.

## Solución de problemas

- Si la web dice «Ubicación denegada» aunque el permiso esté concedido, fuerza la detención de Chrome (*Ajustes > Aplicaciones > Chrome*) y vuelve a abrir la app.

## Desinstalación

Desinstálala como cualquier otra aplicación: mantén pulsado el icono en el escritorio y selecciona **Desinstalar**, o hazlo desde *Ajustes → Aplicaciones*.

## Para mantenedores

### Compilar el APK de release

Requisitos: **JDK 17** y **Gradle 8.14**.

1. Sube `versionCode` (y `versionName` si procede) en `android/app/build.gradle`.
2. Exporta las variables de entorno de firma:
   - `GQ_KEYSTORE`: ruta al keystore.
   - `GQ_STORE_PASSWORD`: contraseña del keystore.
   - `GQ_KEY_ALIAS`: alias de la clave.
   - `GQ_KEY_PASSWORD`: contraseña de la clave.
3. Compila el APK firmado desde el directorio `android/`:

```bash
gradle assembleRelease
```

### Clave de firma

La clave de firma vive fuera del repositorio, en `~/.android-keys/gasolinera/`. **Mantén siempre una copia de seguridad**: sin esa clave no se puede firmar ninguna actualización compatible con la app ya instalada en los dispositivos.
