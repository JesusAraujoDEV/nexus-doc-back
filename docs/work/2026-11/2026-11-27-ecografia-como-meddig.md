# 2026-11-27 — Ecografía igual al original de MedDig, récipe sin posología en R.p.

## Pedido
- El PDF de ecografía "está terriblemente mal": copiar el formato de MedDig (`eco2.pdf`) salvo el logo.
- Récipe: en R.p. solo el nombre del medicamento.
- Zunni Roque: sin IDx, sin edad, nombre "Zuni". Sugeil: el eco obstétrico no se parece al original.

## Causas
- PDF: formato propio + volcado "Datos adicionales" que, al pasar del alto de la hoja, hacía que pdfkit abriera una página por renglón (25 páginas).
- Datos: el import copió crudos campos con decimales implícitos (PESO-EST-FET 250000 = 2500,00; OV-DER-M3 tiene 3 decimales) y tomó DBP y CIR-ABD como medidas cuando son códigos de TAB-GENE ("300 mm - 34.1 sem").
- IDx: ya estaba en `diagnostic_impressions` (IDXS-X-C); el PDF no lo leía. FUM: está en la ficha de embarazo (`pregnancies.lmp_date`).
- "Zuni": editado a mano en NexusDoc el 2026-10-17; MedDig dice "Zunni". Se corrigió solo ese (otras 10 pacientes tienen nombre editado en NexusDoc distinto a MedDig; no se tocaron).

## Cambios
- `libs/pdf/ultrasound-pdf.js`, `ultrasound-layout.js`, `ultrasound-format.js`: formulario de MedDig (Tipo de Documento, Paciente/Antecedentes/Exámen físico, Exploración a dos columnas, cajas Doppler, IDx). Tres variantes: trimestres 2 y 3, primer trimestre, ginecológica. Edad, F.P.P. y edad gestacional calculadas desde FUM. Se borraron `ultrasound-sections.js` y `ultrasound-labels.js`.
- `prescription-pdf.js`: R.p. solo nombres; Indicaciones con posología.
- `scripts/fix-legacy-ultrasound-scale.js`: corrige una vez los 16.356 ecos importados (respaldo en `scripts/backups/`, ignorado por git; se niega a correr dos veces).
- data `19_extraer_ecografia_recipe.js`: decodifica con los decimales del header y resuelve DBP/CIR-ABD por catálogo; paquete de la laptop regenerado.

## Verificación
- Ensayo en seco: #7704 (Sugeil) queda D.B.P 85, Circ. Abd 300 mm - 34.1 sem, Circ. Cef 310, espesor 34, peso 2500 = original. #4903 OV-DER-M3 29.
- Extractor corregido sobre CONSULTA_2021_oct produce los mismos valores que la corrección en BD.

## Ajuste: sync falló por paciente creada a mano
- La carga del backup del 27-11 frenó en "Pacientes nuevas": Alejandra Urbina (legacy 3073) ya existía, creada en NexusDoc ese mismo día con la misma cédula (`patients_cedula_key`). No se escribió nada.
- `import-legacy-patients.js` solo miraba cédulas de pacientes importadas. Ahora, si la cédula ya está en una paciente creada en NexusDoc, le pone el `legacy_record_id` (no la duplica ni pisa sus datos) y sus consultas de VRunner caen en esa ficha. Ensayo: 0 nuevas, 1 enlazada.
