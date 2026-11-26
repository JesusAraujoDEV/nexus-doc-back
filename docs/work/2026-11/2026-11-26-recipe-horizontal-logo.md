# Récipe horizontal y logo más grande

- **Fecha:** 2026-11-26
- **Pedido:** el récipe en A4 horizontal, con R.p. e Indicaciones lado a lado, y el logo de la doctora más grande.
- **Cambio:**
  - `libs/pdf/prescription-pdf.js`: el récipe pasa a A4 horizontal con dos columnas de 361 pt y una línea punteada de corte en el medio.
  - `libs/pdf/letterhead.js`: el logo se recorta a su franja útil (x 6–94 %, y 37–66 %). Se ve unas 3 veces más ancho en todos los PDF y ocupa unos 14 pt menos de alto.
- **Verificado:** generé un récipe de prueba con 8 medicamentos y entra completo con margen. No hay test automatizado.
- **Límite conocido:** caben unos 10 medicamentos con indicaciones cortas antes de chocar con la firma. Si hace falta más espacio, hay que pasar a una segunda página.
