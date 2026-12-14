# Asistencia y cumplimiento de horas en Arando

**Arando 1.1 · Informe de la sesión de trabajo del 12 de diciembre de 2026**

La institución recibe al grupo y cada estudiante conserva su lugar de procedencia. El docente registra una sola respuesta por persona, Presente o Ausente. Arando reconoce la duración real de cada clase y permite a coordinación distinguir cuánto se programó, cuánto cumplió cada matrícula y cuánto falta para terminar el ciclo.

## Reglas académicas acordadas

| CLEI | Máximo semanal | Meta del ciclo | Distribución posible |
|---|---|---|---|
| 1, 2, 3 y 4 | 17 horas | 400 horas | 5 + 5 + 5 + 2 horas |
| 5 y 6 | 8 horas | 220 horas | 4 h 30 min + 3 h 30 min |

El máximo limita la programación del grupo de lunes a domingo, en hora de Bogotá. Si una semana se programan 12 horas y un estudiante cumple 10, su faltante es de 2 horas, aunque el máximo del CLEI sea 17.

## Historias de usuario y criterios de aceptación

**HU 01 · Procedencia.** Como coordinador quiero reunir en una institución a estudiantes captados en lugares distintos. Acepto el cambio si puedo consultar el punto focal de cada persona aunque comparta aula con las demás.

**HU 02 · Toma de asistencia.** Como docente quiero marcar una opción por estudiante sin abrir un desplegable. El formulario debe exigir una única respuesta y conservar la correspondencia entre cada pregunta y su estudiante.

**HU 03 · Programación.** Como administrador quiero distribuir la semana en varias clases. Debo poder consultar, programar, reprogramar y cancelar sesiones, conservar los motivos de cambio y evitar horarios incompatibles.

**HU 04 · Horas reconocidas.** Como responsable académico quiero saber cuánto avanzó cada matrícula. Una asistencia presente o una ausencia aprobada debe aportar la duración efectiva de la clase una sola vez.

**HU 05 · Seguimiento.** Como responsable del acompañamiento quiero detectar faltantes al cierre semanal y al finalizar el ciclo. La consulta debe mostrar por separado las horas pendientes de la semana y las que faltan para completar el ciclo.

---

## Casos de uso

### CU 01  Registrar una clase con distintas procedencias

**Participan el docente y la API de recepción.** El aula tiene una asignación docente vigente y dos matrículas activas. Cada pregunta de Kobo corresponde a un estudiante. El docente elige la institución y el aula, registra el horario y marca una respuesta por persona.

| Ejemplo de una clase de 08:00 a 10:00 | Marca | Horas iniciales |
|---|---|---|
| Estudiante de prueba Z1-01-1 | Presente | 2 |
| Estudiante de prueba Z1-01-2 | Ausente | 0 |

Los dos estudiantes conservan su punto focal en la base. El docente no tiene que introducirlo. Si falta una marca o aparece una pregunta de otra aula, Arando rechaza el envío completo. Repetir un envío ya aceptado conserva la misma sesión y sus marcas.

### CU 02  Programar y confirmar una semana

**El administrador** distribuye 17 horas de CLEI 1 en cuatro clases de 5, 5, 5 y 2 horas. Arando confirma una clase al recibir el envío de Kobo si coinciden grupo, docente, fecha e intervalo. La clase pasa a realizada sin añadir otra reserva. Un minuto adicional en esa semana supera el máximo y se rechaza.

En CLEI 5, dos sesiones de 4 h 30 min y 3 h 30 min completaron el máximo semanal de 8 horas. Un tercer envío de un minuto se rechazó sin crear sesión, marcas ni recibo.

### CU 03  Cambiar una clase programada

**El administrador** consulta la clase y registra el motivo del cambio. Al reprogramar, la original queda vinculada a su reemplazo. Si el nuevo horario entra en conflicto, la operación se revierte y la original sigue programada. Cancelar libera las horas de la reserva. Una clase realizada queda protegida frente a ambas operaciones.

### CU 04  Revisar una ausencia y cerrar el período

**La persona operadora** aprueba una ausencia justificada de dos horas en el ejemplo de la primera clase. El reporte conserva la marca Ausente y reconoce las dos horas. Si así se completa lo programado, desaparece el faltante semanal. Al finalizar la matrícula, coordinación compara el acumulado con la meta del ciclo.

---

## Código fundamental y cambios aplicados

### Procedencia individual y recepción

La migración [004](../db/004_procedencia.sql) añadió `estudiante.punto_focal`. La API utiliza primero ese dato y, si falta, consulta la habilitación SIMAT. Sin ninguna fuente devuelve `null`. La institución receptora se obtiene por la matrícula, el grupo y el aula. La sede reportada como origen se conserva por separado.

```sql
COALESCE(NULLIF(btrim(e.punto_focal), ''),
         NULLIF(btrim(h.punto_focal), '')) AS punto_focal
```

En la [consulta de envíos](../db/consultar_envios_kobo.sql), `e` representa al estudiante y `h` su registro SIMAT. La misma regla se utiliza en las consultas de riesgo, casos y reportes. La [recepción](../src/modules/asistencia/recepcion.js) cruza cada pregunta con su estudiante mediante `campo_asistencia_kobo`. Los envíos anteriores que traen un punto focal común siguen admitiéndose sin sobrescribir la procedencia individual.

### Presentación de la encuesta

La función [presentarAsistencia](../scripts/presentacion-asistencia.js) identifica las preguntas individuales en la hoja `survey` y cambia su apariencia. Las listas de institución, docente y aula mantienen sus controles originales.

```js
if (fila[tipo] === 'select_one estado' &&
    fila[nombre]?.startsWith('asistencia_')) {
  fila[apariencia] = 'likert';
}
```

La apariencia [Likert de Kobo](https://support.kobotoolbox.org/appearances_xls.html) conserva la selección única. Los códigos que recibe la API siguen siendo `PRESENTE` y `AUSENTE`. La presentación cambia sin alterar filtros, nombres de pregunta ni requisitos de respuesta.

### Cálculo de horas y concurrencia

La migración [005](../db/005_horas.sql) asigna las reglas por CLEI. El disparador `sesion_comprobar_horario` serializa las escrituras por grupo, detecta solapamientos y suma en segundos las sesiones programadas y realizadas. Una cancelación o reprogramación libera el intervalo original.

```sql
least(coalesce(segundos_registrados, 0),
      meta.segundos_semanales) AS segundos_cumplidos
```

La vista `v_horas_matricula` aplica ese límite a cada semana antes de acumular el ciclo. Así conserva el exceso histórico para consulta sin trasladarlo a otra semana. En los seis CLEI se sustituyó la asignación fija de cinco horas por la duración entre inicio y fin.

En el demo, `DEMO-Z1` usa las reglas del CLEI 1. Para los códigos históricos sin una regla reconocida se conserva el cálculo anterior.

---

## Administración y verificación final

### Gestión de sesiones desde la API

La migración [006](../db/006_sesiones.sql) guarda el enlace con la sesión anterior y el motivo del cambio. El [repositorio de sesiones](../src/modules/sesiones/sesiones.repository.js) bloquea la fila antes de modificarla y confirma en una transacción la reprogramación y su reemplazo. El acceso requiere la credencial exclusiva `ARANDO_ADMIN_TOKEN`.

| Operación bajo `/api/admin/sesiones` | Resultado |
|---|---|
| `GET /asignaciones?fecha=2026-12-14` | Grupos vigentes y máximo semanal del CLEI. |
| `GET /` y `GET /{id}` | Listado filtrable y detalle con historial. |
| `POST /` | Nueva clase programada en un horario válido. |
| `POST /{id}/reprogramar` | Reemplazo con fecha, horario y motivo. |
| `POST /{id}/cancelar` | Cancelación motivada sin borrar la clase. |

### Evidencia de la sesión

**Base local.** Se respaldó el esquema antes de aplicar las migraciones. Se conservaron 80 estudiantes, 2 sesiones, 4 marcas y 2 recibos. Los 80 estudiantes tienen un punto focal registrado que coincide con el de su pregunta en el catálogo de Kobo. Las 40 aulas de las 10 instituciones del demo reúnen dos procedencias distintas por aula.

**Formularios.** Los cinco XLSForm se convirtieron a XForm sin advertencias. Se verificaron 232 preguntas con apariencia Likert, contando las dos variantes de Zona 1. El piloto conserva sus 80 preguntas y usa la versión 2026121204. Las cuatro plantillas zonales usan la versión 2026121203.

**Pruebas.** Pasaron 52 pruebas unitarias y de contrato y 18 de integración en PostgreSQL 9.5.25. También pasaron ESLint y Prettier. Una verificación adicional con datos temporales confirmó los cierres exactos de 400 horas en 24 semanas y 220 horas en 28 semanas.

### Alcance y próxima fase

La consulta `GET /api/matriculas/{id}/horas` devuelve `alerta_semanal` al cerrar una semana con faltantes y `meta_pendiente_al_cierre` al terminar el ciclo. La entrega automática de avisos queda para la fase de alertas. Los formularios están verificados localmente y pendientes de publicación en Kobo. La recepción configurada corresponde al piloto de Zona 1.

