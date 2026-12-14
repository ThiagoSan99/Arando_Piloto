# Administración de clases y cumplimiento por matrícula

## Actualización de la base

En una instalación nueva aplica [001](../db/001_base.sql), [003](../db/003_actuaciones_caso.sql), [004](../db/004_procedencia.sql), [005](../db/005_horas.sql) y [006](../db/006_sesiones.sql) en ese orden. El [README](../README.md) incluye los comandos de instalación. Si la base ya contiene `arando.actuacion_caso`, comienza en 004. Haz un respaldo del esquema antes de actualizarlo y ejecuta cada migración una sola vez.

La migración 005 recrea `v_horas_matricula` para admitir fracciones de hora. Si hay consumidores con permisos explícitos sobre la vista, vuelve a concederlos. En el demo de Zona 1, ejecuta `npm run demo:preparar` después de migrar para completar las procedencias ficticias. Usa `npm start` para leer los cambios de configuración al iniciar la API.

Para cambiar de formulario en una base que ya usaba el UID anterior de Zona 1, aplica [007](../db/007_relevo_kobo_z1.sql) con la API detenida. Configura `KOBO_FORM_UID=aofCKP5PkJKQ9Zoio73iGq` antes de reiniciar. La [consulta de envíos](../db/consultar_envios_kobo.sql) permite distinguir el histórico del formulario nuevo por la columna `uid_formulario`.

## Institución y procedencia

La matrícula identifica el grupo, el aula y la institución que recibe al estudiante. El campo `estudiante.punto_focal` describe dónde se localizó a esa persona para estudiar. Si está vacío, la API utiliza el dato original de `habilitacion_simat.punto_focal`. Si se desconocen ambos, devuelve `null`. La sede informada en SIMAT se conserva como dato de origen.

En el [piloto de Zona 1](../outputs/01a26bde-0110-7ce3-a153-35fcf5ac0542/Asistencia_Zona_1_piloto.xlsx), el docente elige departamento, municipio, institución y aula. Cada estudiante conserva su procedencia aunque comparta clase con personas de otros lugares. Los formularios anteriores que enviaban un punto focal común siguen siendo legibles. Ese valor se ignora al validar el aula. El servidor resuelve el CLEI a partir del grupo autorizado.

El [directorio de XLSForm](../outputs/01a26bde-0110-7ce3-a153-35fcf5ac0542/) contiene el piloto y las cuatro plantillas zonales. El piloto conserva los 40 códigos de aula y las 80 preguntas. Para el flujo de recepción actual usa la variante **Zona 1 piloto**. La API de recepción sigue configurada para Zona 1. Las demás plantillas requieren sus propios catálogos y asignaciones antes de incorporarlas. La publicación de una nueva versión en Kobo es una operación independiente.

### Respuesta de asistencia en Kobo

La versión local del piloto `2026121204` y las cuatro plantillas zonales `2026121203` usan [apariencia Likert](https://support.kobotoolbox.org/appearances_xls.html). El docente elige **Presente** o **Ausente** para cada estudiante. En la hoja `survey`, las preguntas `asistencia_*` mantienen el tipo `select_one estado`, su nombre técnico y el filtro de aula. Solo cambia su apariencia de `minimal` a `likert`. La lista `estado` conserva los valores `PRESENTE` y `AUSENTE`.

El punto focal se puede consultar en `GET /api/estudiantes/{codigo}/contexto?fecha=AAAA-MM-DD` y en `campos[].punto_focal` del contexto de formulario. La pregunta de asistencia se vincula al estudiante en `arando.campo_asistencia_kobo`. El docente no tiene que informar la procedencia en cada sesión.

## Cómo se distribuyen las horas

| CLEI | Máximo por semana del grupo | Meta individual del ciclo | Ejemplo de distribución semanal |
|---|---:|---:|---|
| 1, 2, 3 y 4 | 17 h | 400 h | 5 + 5 + 5 + 2 |
| 5 y 6 | 8 h | 220 h | 4 + 4 |

Las semanas van de lunes a domingo en Bogotá. Se admiten intervalos de distinta duración dentro de un mismo día. Cada clase programada o realizada ocupa una vez su intervalo. La confirmación de una clase por Kobo debe coincidir en grupo, docente, fecha, inicio y fin. Una sesión cancelada o reemplazada deja libre su duración. Una nueva clase que se solape con otra del grupo o supere el máximo revierte la operación entera, incluidas las marcas del envío. En Kobo, el control local descarta clases de más de 17 horas. La base comprueba el límite concreto del ciclo y todo lo que ya se registró esa semana.

`DEMO-Z1` utiliza las reglas del CLEI 1. Se reconocen códigos numéricos y romanos, con o sin prefijo CLEI. Los ciclos históricos sin una regla conocida mantienen la equivalencia anterior de cinco horas por sesión. En los seis CLEI la duración reconocida sale de la diferencia entre fin e inicio de las sesiones realizadas, con asistencia presente o ausencia aprobada. Una revalidación conserva la marca original. Los excesos históricos se muestran aparte y no se trasladan de una semana a otra.

## Faltantes y cierre

Con la credencial de lectura, `GET /api/matriculas/{id}/horas` devuelve el avance y el arreglo `semanas`. Las duraciones decimales viajan como cadenas. Cada semana considera las clases programadas y realizadas del grupo dentro de la vigencia de la matrícula. Una clase creada directamente por Kobo también cuenta en esa programación.

- Si se programaron 12 horas y el estudiante cumplió 10, quedan 2 pendientes. Al cerrar esa semana se activa `alerta_semanal`. Sin clases programadas ni realizadas el faltante semanal es cero.
- Durante una semana abierta se puede consultar el saldo. El indicador de alerta permanece apagado hasta el cierre. Al revalidar una ausencia se recalcula.
- Cuando vence la fecha final inclusiva o la matrícula sale de `EN_CURSO`, `meta_pendiente_al_cierre` señala si quedaron horas por cumplir. La meta se alcanza al igualar o superar 400 o 220 horas.

Estos indicadores se calculan al consultar y se mantienen separados de los expedientes de inasistencia. En la fase de avisos, el proceso de entrega deberá distinguir una alerta por matrícula y semana de una alerta por cierre de ciclo, evitar duplicados y volver a comprobar el saldo tras revalidaciones. Todavía no se envían correos por estos faltantes.

## Operación de la API administrativa

Configura `ARANDO_ADMIN_TOKEN` en el archivo local `.env` con una clave exclusiva, diferente de las de consulta, reportes y revalidaciones. Si se omite, las rutas administrativas quedan inhabilitadas. Los cambios requieren `Content-Type: application/json`. El [contrato OpenAPI](openapi.yaml) detalla los campos.

| Método y ruta bajo `/api/admin/sesiones` | Uso |
|---|---|
| `GET /asignaciones?fecha=2026-12-14` | Buscar el `grupo_docente_id` y el máximo del CLEI para esa fecha. |
| `GET /` | Consultar clases. Se puede filtrar por `grupo_docente_id`, `docente_id`, `estado`, `desde` y `hasta`, con paginación por `limit` y `offset`. |
| `GET /{id}` | Ver detalle y cadena de reprogramaciones. |
| `POST /` | Programar una sesión con grupo docente, fecha, hora inicial y hora final. |
| `POST /{id}/reprogramar` | Enviar nueva fecha, horas y `motivo`. La original queda `REPROGRAMADA` y la nueva queda vinculada. |
| `POST /{id}/cancelar` | Enviar `motivo` para cancelar una clase programada. |

Ejemplo de programación desde PowerShell, sustituyendo el identificador por el del grupo elegido en la consulta.

```powershell
$base = 'http://127.0.0.1:3000/api/admin/sesiones'
$clave = node --env-file=.env -p "process.env.ARANDO_ADMIN_TOKEN"
$headers = @{ Authorization = "Bearer $clave" }
Invoke-RestMethod "$base/asignaciones?fecha=2026-12-14" -Headers $headers
$datos = @{ grupo_docente_id = '1'; fecha = '2026-12-14'; hora_inicio = '08:00'; hora_fin = '10:30' }
Invoke-RestMethod $base -Method Post -Headers $headers -ContentType 'application/json' -Body ($datos | ConvertTo-Json)
```

Solo una sesión programada sin marcas se puede cancelar o reprogramar. Si falla el reemplazo, se conserva la original. Las sesiones realizadas y las marcas se mantienen para consulta. Un conflicto de horario, vigencia o cupo horario devuelve HTTP 409.
