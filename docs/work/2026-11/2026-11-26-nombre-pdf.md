# PDFs con nombre legible

- **Fecha:** 2026-11-26
- **Pedido:** que los PDF se llamen por lo que son (`recipe-paciente-fecha`) y no con un código.
- **Cambio:**
  - `libs/pdf/pdf-filename.js` arma el nombre (`recipe-zuni-roque-2026-11-20.pdf`) y lo envía en `Content-Disposition`.
  - Los servicios de PDF devuelven `{ pdf, filename }`.
  - CORS expone `Content-Disposition` para que el frontend pueda leerlo.
- **Tipos de nombre:** recipe, ecografia, examenes, el `type` del informe y control-embarazo.
- **Verificado:** autoprueba del nombre (acentos y espacios) y carga de los módulos. Falta probarlo en vivo.

## Ajuste: sin barra azul

- La pestaña abre la URL del PDF directo del servidor con `?access=<token>`. Así Chrome usa el nombre de `Content-Disposition` también en su propio botón de descarga.
- `POST /api/auth/pdf-token` emite un JWT de 2 minutos con `scope: 'pdf'`.
- `authenticatePdf` lo acepta solo en las rutas de PDF. La estrategia JWT normal rechaza cualquier token con `scope`, así que no sirve como sesión.
- **Riesgo aceptado:** el token queda en la URL y en los registros del servidor, pero solo sirve 2 minutos y solo para PDFs.
