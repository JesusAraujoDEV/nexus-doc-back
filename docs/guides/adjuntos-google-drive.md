# Adjuntos de consulta en Google Drive

Fotos y archivos de cada consulta se guardan en una carpeta privada del Google Drive personal del administrador (OAuth 2.0 con scope `drive.file`, ver ADR 0004). Drive nunca se expone al navegador: el frontend pide cada archivo al backend con el JWT y el backend lo reenvía en streaming validando que pertenezca al doctor autenticado.

## Configurar (una sola vez)

### 1. Crear proyecto y habilitar Drive API en Google Cloud

1. Entrar a <https://console.cloud.google.com> con la cuenta de Google del administrador (donde están los 5 TB).
2. Crear un proyecto nuevo (por ejemplo `nexusdoc-adjuntos`) y seleccionarlo.
3. Ir a **APIs y servicios → Biblioteca**, buscar **Google Drive API** y pulsar **Habilitar**.

### 2. Configurar y publicar la pantalla de consentimiento OAuth

1. Ir a **APIs y servicios → Pantalla de consentimiento de OAuth** (o **Google Auth Platform → Público**).
2. Elegir tipo **Externo** (obligatorio para cuentas personales que no son Google Workspace).
3. Completar nombre de la aplicación (`NexusDoc Adjuntos`), correo de asistencia y correo de contacto del desarrollador.
4. En **Permisos (Scopes)**, agregar `https://www.googleapis.com/auth/drive.file` (la app solo puede ver la carpeta y los archivos que ella misma crea).
5. **Publicar la aplicación en producción** (botón **Publicar aplicación** en **Público / Audience**).
   - **Importante:** si queda en estado *Pruebas (Testing)*, Google vence el `refresh_token` automáticamente a los **7 días** y dejarán de funcionar las subidas y descargas. En producción el `refresh_token` no vence por tiempo.
   - No es necesario completar el proceso de verificación formal de Google si solo se autoriza la cuenta del administrador: al dar permiso aparecerá una advertencia de "app no verificada" que se acepta una única vez (**Configuración avanzada → Ir a NexusDoc Adjuntos**).

### 3. Crear el cliente OAuth (Aplicación de escritorio)

1. Ir a **APIs y servicios → Credenciales → Crear credenciales → ID de cliente de OAuth**.
2. En **Tipo de aplicación**, elegir **Aplicación de escritorio** (*Desktop app*).
   - Este tipo habilita automáticamente redirecciones a `http://localhost:<puerto>` sin tener que registrar puertos fijos.
3. Asignar un nombre (por ejemplo `NexusDoc Setup`) y crear.
4. Copiar el **ID de cliente** (`Client ID`) y el **Secreto de cliente** (`Client Secret`).

### 4. Obtener el refresh token y crear la carpeta con el script

Desde la PC del administrador, dentro de la carpeta `back/`:

```bash
node scripts/google-drive-setup.js "<CLIENT_ID>" "<CLIENT_SECRET>"
```

(También acepta `GOOGLE_DRIVE_CLIENT_ID` y `GOOGLE_DRIVE_CLIENT_SECRET` como variables de entorno.)

El script:

1. Levanta un servidor temporal en `http://localhost:<puerto>` e imprime una URL de autorización.
2. Al abrir la URL e iniciar sesión con la cuenta del administrador, aceptar el permiso (si aparece el aviso de app no verificada: **Configuración avanzada → Ir a NexusDoc Adjuntos**).
3. Intercambia el código por un `refresh_token` con scope `drive.file`.
4. Crea la carpeta **`NexusDoc - Adjuntos`** con esa misma app (requisito de `drive.file` para poder escribir dentro de ella).
5. Imprime las 4 variables listas para copiar.

### 5. Cargar variables en Dokploy (y `.env` local si aplica)

```env
GOOGLE_DRIVE_CLIENT_ID=<client id>
GOOGLE_DRIVE_CLIENT_SECRET=<client secret>
GOOGLE_DRIVE_REFRESH_TOKEN=<refresh token>
GOOGLE_DRIVE_FOLDER_ID=<folder id>
```

Sin estas 4 variables, subir o descargar un archivo responde `503` ("El almacenamiento de adjuntos no está configurado") y el resto de la app sigue funcionando con normalidad.

### 6. Compartir la carpeta con la doctora (solo lectura)

1. Abrir el enlace de la carpeta **`NexusDoc - Adjuntos`** que imprimió el script (o buscarla en Google Drive).
2. Pulsar **Compartir**, agregar la cuenta de Google de la doctora y asignar el rol **Lector** (*Viewer*).
3. Usar rol **Lector** (no Editor) para evitar borrados o renombres accidentales desde Drive que rompan referencias en la base de datos. Los archivos se guardan como `<uuid>.<ext>` sin nombres de pacientes.

## Cómo funciona

| Endpoint | Qué hace |
|----------|----------|
| `POST /api/files/record/:recordId` | Sube un archivo (`multipart/form-data`, campo `file`) a una consulta |
| `GET /api/files/record/:recordId` | Lista los adjuntos de una consulta |
| `GET /api/files/patient/:patientId` | Lista todos los adjuntos de una paciente |
| `GET /api/files/:id/content` | Devuelve el archivo en streaming (imagen y PDF se muestran, el resto se descarga) |
| `PATCH /api/files/:id` | Renombra (`{ fileName }`) |
| `DELETE /api/files/:id` | Borrado lógico (va a la papelera; el archivo sigue en Drive) |
| `GET /api/files/trash`, `POST /api/files/:id/restore` | Papelera |

- Tipos aceptados, detectados por los primeros bytes del archivo (no por la extensión): JPG, PNG, WEBP, PDF, Word `.docx`, Excel `.xlsx`.
- Límites: 15 MB por imagen, 25 MB por documento.
- Las fotos se re-codifican en el servidor: se aplica la rotación y se borran los metadatos EXIF (GPS, modelo del teléfono).
- HEIC del iPhone no se acepta: en el iPhone, Ajustes → Cámara → Formatos → "Más compatible". Safari suele convertir a JPG al subir desde la galería.
- En Google Drive cada archivo se nombra `<uuid>.<ext>` (no contiene datos de la paciente) y su `fileId` de Drive se guarda en `patient_files.storage_key` (excluido del `defaultScope`, nunca enviado al cliente).
- Cada acceso exige que el archivo sea del doctor autenticado (ver ADR 0002).

## Verificación local sin red ni base

```bash
node scripts/check-file-inspect.js
node scripts/check-drive-client.js
```
