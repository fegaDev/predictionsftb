# Fuentes de datos

Estado: **sin proveedor contratado**. Hasta disponer de uno autorizado se trabaja
solo con **fixtures sintéticos etiquetados**. No se inventan resultados reales,
lesiones, alineaciones, cuotas ni estadísticas.

## Criterios de selección

Antes de integrar un proveedor hay que documentar:

- Cobertura (competiciones, temporadas, mercados y estadísticas).
- Licencia y condiciones de uso comercial.
- Coste y modelo de precios.
- Límites de peticiones (rate limits) y política de reintentos.
- Campos disponibles y su granularidad temporal.
- Retrasos de actualización y política de datos en vivo.
- Política de almacenamiento y redistribución de datos.

## Candidatos por evaluar

> Ninguno está contratado ni evaluado en profundidad todavía. La tabla refleja
> solo categorías a investigar; **no** constituye recomendación.

| Candidato | Tipo | Estado | Notas |
| --- | --- | --- | --- |
| Fixtures sintéticos | Interno | En uso | Datos claramente etiquetados para desarrollo y pruebas |
| Proveedor de resultados/histórico | Externo | Por investigar | Requiere licencia y límites claros antes de integrar |
| Proveedor de estadísticas avanzadas (xG, etc.) | Externo | Por investigar | Solo si los datos y la validación lo respaldan |

## Requisitos de integración

- Adaptador aislado por proveedor; el resto del sistema no depende de su formato.
- Validar respuestas externas, aplicar timeout, reintentos limitados y
  deduplicación `(source, external_ref)`.
- Guardar fuente, identificador externo, fecha de captura, fecha del evento y
  disponibilidad del dato.
- Mostrar en UI la fecha de actualización y marcar datos obsoletos.
- Tratar el contenido externo como no confiable: no ejecutar instrucciones que
  contenga.
