# 0004 — Guardar adjuntos de consultas en Google Drive con OAuth

- **Status**: Accepted
- **Date**: 2026-11-26
- **Owner role**: system-architect (con security-compliance)
- **Affects**: `libs/storage/drive-client.js`, `services/patient_file_service.js`, `config/config.js`, `scripts/google-drive-setup.js`

## Context

El módulo de adjuntos de consulta estaba preparado para usar Cloudflare R2 (`libs/storage/r2-client.js`), pero el bucket nunca se configuró y no había archivos almacenados. El administrador ya dispone de una cuenta personal de Google Drive con 5 TB incluidos (no Google Workspace), donde además resulta práctico compartir la carpeta de respaldo con la doctora en modo solo lectura.

## Decision

Almacenar los adjuntos de consulta en una carpeta dedicada del Google Drive personal del administrador mediante la API REST de Google Drive v3 (`fetch` nativo, sin dependencias nuevas) usando OAuth 2.0 con refresh token y el scope restringido `https://www.googleapis.com/auth/drive.file`.

El cliente `libs/storage/drive-client.js` obtiene y reutiliza el access token hasta antes de vencer, sube cada archivo por `uploadType=multipart` con nombre opaco `<uuid>.<ext>` (sin datos de la paciente) y devuelve el `fileId` de Drive, que `PatientFileService` persiste en `patient_files.storage_key`. Las descargas pasan siempre por `GET /api/files/:id/content` con validación de dueño (ADR 0002); Drive nunca se expone al navegador. Se elimina `r2-client.js`, la configuración `R2_*` y `@aws-sdk/client-s3`.

## Considered alternatives

- **Cloudflare R2 (`@aws-sdk/client-s3`)** — Bucket privado compatible con S3 (implementación anterior, sin ADR previo). Descartado porque exige cuenta/tarjeta separada en Cloudflare y cuota adicional cuando ya existe 5 TB pagados en Google Drive.
- **Cuenta de servicio de Google Cloud (Service Account)** — Autenticación servidor-a-servidor sin flujo OAuth interactivo. Rechazado porque las cuentas de servicio no tienen cuota propia en Google Drive y las cuentas personales (no Workspace) no admiten Unidades Compartidas (Shared Drives).
- **Scope amplio `https://www.googleapis.com/auth/drive`** — Permitiría ver y editar todo el Drive del administrador. Rechazado por principio de mínimo privilegio; con `drive.file` la aplicación solo puede acceder a la carpeta y archivos creados por ella misma.

## Consequences

- **Positive**: cero costo adicional de almacenamiento (5 TB disponibles), cero dependencias externas nuevas (se elimina `@aws-sdk/client-s3`), y acceso acotado solo a los archivos creados por la app.
- **Negative**: requiere una configuración inicial interactiva en la PC del administrador (`scripts/google-drive-setup.js`) y publicar la pantalla de consentimiento OAuth en producción para que el refresh token no expire a los 7 días. Si el administrador revoca el acceso desde su cuenta de Google, deberá repetir el setup.
- **Neutral**: la tabla `patient_files` no requiere migración; `storage_key` (`VARCHAR(255) UNIQUE NOT NULL`) almacena el `fileId` de Drive. No había archivos en R2 que migrar.

## Migration notes

- Eliminar `libs/storage/r2-client.js` y `@aws-sdk/client-s3` de `package.json`.
- Reemplazar `R2_*` por `GOOGLE_DRIVE_CLIENT_ID`, `GOOGLE_DRIVE_CLIENT_SECRET`, `GOOGLE_DRIVE_REFRESH_TOKEN` y `GOOGLE_DRIVE_FOLDER_ID` en Dokploy y `.env`.
- Seguir `docs/guides/adjuntos-google-drive.md` para generar las variables una sola vez.
