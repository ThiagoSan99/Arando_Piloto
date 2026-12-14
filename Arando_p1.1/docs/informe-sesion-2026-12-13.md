# Zona 1 · Cambio de formulario y aceptación institucional

**13 de diciembre de 2026 · Arando_p1.1 · PostgreSQL 9.5**

El [formulario publicado](https://ee.kobotoolbox.org/LYqEnz23) corresponde al UID `aofCKP5PkJKQ9Zoio73iGq`. Al verificar la publicación, la versión `vrG4dtHPHditLVwgngfKm5` ya coincidía con el borrador y contenía una sola pregunta obligatoria de aceptación. Se comprobó la versión publicada sin volver a implementarla.

## Historias de usuario

- Como docente, quiero responder una sola pregunta de aceptación institucional y registrar presente o ausente para cada estudiante de mi aula.
- Como responsable de coordinación, quiero que la API guarde la asistencia únicamente cuando el docente haya aceptado las condiciones institucionales y que el rechazo de un envío permita procesar los siguientes.
- Como administrador, quiero cambiar de formulario conservando el historial, las asignaciones docentes, las matrículas y el punto focal individual.

## Casos de uso verificados

| Situación | Resultado |
| --- | --- |
| «Sí» institucional y dos marcas válidas de la misma aula | La API registra un recibo y dos marcas. Reenviar el mismo registro conserva el resultado. |
| «No», respuesta ausente o únicamente la aceptación de prueba anterior | La API rechaza el envío antes de guardar la asistencia. Kobo puede conservar la respuesta original. |
| Tres envíos inválidos seguidos de uno válido | Se rechazan tres y se procesa el cuarto. Solo el cuarto genera registros. |
| Migración con origen o destino incompleto | La operación se revierte. Repetir una migración correcta conserva la configuración. |
| Mismo número de envío en dos formularios | Cada recibo conserva su UID de origen y se distingue en la consulta histórica. |

## Código y cambios aplicados

En [formulario.js](../src/modules/asistencia/formulario.js), `normalizarEnvio` exige que la respuesta incluya el campo propio `codigo_institucion_001_001` con el valor exacto `INST-PRUEBA-001` («Sí»). El valor `INST-PRUEBA-002` significa «No». El antiguo campo `codigo_institucion_001` carece de efecto. La [sincronización](../src/integrations/sincronizacion.js) contabiliza el rechazo y sigue con la siguiente respuesta.

La [migración 007](../db/007_relevo_kobo_z1.sql) copia las asociaciones de aula y pregunta en una transacción y desactiva las configuraciones de `ajALNif5LjuRGAP8jo2run`. Se actualizó el UID de la API local, la plantilla de entorno y el [preparador del piloto](../scripts/preparar-demo.js). La [consulta de pgAdmin](../db/consultar_envios_kobo.sql) identifica ambos formularios. La ruta `GET /api/kobo/envios` consulta el UID configurado.

## Pruebas y alcance

- Pasaron 53 pruebas unitarias y de contrato, 20 de integración y los controles de ESLint y Prettier.
- En PostgreSQL temporal se simularon 40 aulas y 80 marcas. Repetir los envíos conservó 40 recibos nuevos sin duplicar las marcas.
- En la base local se verificaron los 2 recibos y las 4 marcas anteriores. Por HTTP se comprobaron 40 configuraciones nuevas activas, 40 anteriores inactivas y 80 matrículas vigentes con su punto focal.
- La API consultó Kobo con el UID nuevo. En el momento de la revisión había cero envíos. No se enviaron respuestas ficticias al formulario publicado. La primera respuesta real permitirá comprobar el recorrido completo desde el dispositivo docente hasta la base local.
