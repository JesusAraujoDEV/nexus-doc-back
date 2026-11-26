# 2026-11-26 — Agenda de próximas citas, fecha al imprimir, recordatorios WhatsApp y adjuntos en Google Drive

## What changed
Nuevo `GET /clinical-records/upcoming` (próximas citas por día). Los endpoints PDF aceptan `?fecha=YYYY-MM-DD` opcional, que solo cambia la fecha impresa. Recordatorios por WhatsApp (Evolution API) la noche anterior a la consulta, apagados por defecto. Los adjuntos pasan de Cloudflare R2 (nunca configurado, sin archivos) a Google Drive con OAuth `drive.file`.

## Why
Pedidos de la doctora: ver qué pacientes le tocan cada día, poder imprimir documentos con otra fecha, y recordar las consultas a las pacientes. El administrador prefirió guardar las fotos en su Drive (5 TB) en vez de R2.

## How
- Próximas citas: dos fuentes, el `next_appointment_date` del último registro de cada paciente y `appointments` no canceladas, deduplicadas por paciente+día (`services/upcoming_schedule_service.js`).
- PDF: `schemas/pdf_query_schema.js`; los generadores de `libs/pdf/` usan `fecha || visitDate`.
- WhatsApp: `services/whatsapp/`; programador con `setInterval` en el proceso, ventana 20:00–22:00 hora de Caracas; tabla `appointment_reminders` con índice único (paciente, fecha). La fila se reserva como `enviando` antes de enviar, para que un corte a mitad nunca duplique el mensaje.
- Drive: `libs/storage/drive-client.js` (REST v3 con `fetch`, sin dependencias); `scripts/google-drive-setup.js` obtiene el refresh token y crea la carpeta.
- Implementado con Antigravity CLI en ramas separadas; revisado y fusionado a mano.

## Promoted knowledge
- `docs/guides/adjuntos-google-drive.md` (reemplaza `adjuntos-r2.md`), ADR `docs/decisions/0004-adjuntos-en-google-drive-oauth.md`.
- Variables nuevas documentadas en `.env.example`.

## Follow-ups
- [ ] Correr la migración `20261126090000-appointment-reminders` en producción.
- [ ] Configurar Google Drive (cliente OAuth + `scripts/google-drive-setup.js`) y cargar las 4 variables en Dokploy; mover la carpeta creada dentro de la carpeta destino del administrador.
- [ ] Elegir el número de WhatsApp (instancia de Evolution) y activar `WHATSAPP_REMINDERS_ENABLED`, después de probar con `scripts/whatsapp-reminders-preview.js` y `scripts/whatsapp-send-test.js`.
- [ ] `back/` no tiene configuración de ESLint (`npm run lint` falla): el estándar asume que existe.
