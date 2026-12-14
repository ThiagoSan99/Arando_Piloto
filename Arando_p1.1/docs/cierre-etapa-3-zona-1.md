# Cierre de la etapa 3 · Recepción de asistencia de Zona 1

La etapa se aceptó para el formulario zonal publicado en KoboToolbox, versión `2026120703`, con 40 aulas y dos preguntas de asistencia por aula. Cada respuesta válida identifica una clase y registra las dos marcas explícitas. La compatibilidad con el formulario individual histórico y el grupal configurable queda pendiente.

## Del formulario a PostgreSQL

1. El docente selecciona el aula, registra fecha y horas, marca la asistencia de cada estudiante y envía la respuesta. El proyecto de Kobo tiene el UID `ajALNif5LjuRGAP8jo2run`. [Formulario publicado](https://ee.kobotoolbox.org/qDBUaYFC)
2. Al ejecutar `npm start` con las credenciales de Kobo configuradas, Node consulta la API v2 por páginas. Espera 60 segundos desde el fin de cada ciclo para iniciar el siguiente. Un rechazo de validación se registra con su motivo y el procesamiento continúa con la siguiente respuesta. [Sincronización](../src/integrations/sincronizacion.js)
3. El receptor valida la aceptación del formulario, la correspondencia entre aula, territorio y docente, las dos preguntas autorizadas, la fecha y el intervalo horario. En PostgreSQL comprueba que el formulario esté activo y que la asignación docente y las matrículas sean vigentes para la fecha de clase. [Validador zonal](../src/modules/asistencia/formulario.js)
4. Sequelize abre una transacción. El receptor identifica el envío por la pareja UID de Kobo y número de envío. Crea o reutiliza la sesión, registra una marca por estudiante, guarda el recibo en `arando.importacion_kobo` y vincula las marcas con sus preguntas en `arando.detalle_kobo`. Cada ausencia nueva actualiza el caso y deja un aviso pendiente por destinatario configurado. Un conflicto revierte el envío completo. [Recepción transaccional](../src/modules/asistencia/recepcion.js)
5. La herramienta consulta los recibos mediante `GET /api/kobo/envios` con el token de lectura. En pgAdmin se puede consultar cada marca con su número de envío, sesión, aula y estudiante. [Consulta para pgAdmin](../db/consultar_envios_kobo.sql)

## Evidencia del cierre

La verificación con Kobo usó el envío real `930239902`. En PostgreSQL se observó la sesión `1` del aula `z1_aula_6`, con dos presentes. La segunda lectura reconoció el recibo existente. Para reproducir los escenarios de rechazo, concurrencia y ausencias se usaron datos ficticios, páginas de Kobo simuladas y clústeres temporales de PostgreSQL 9.5.

| Escenario probado | Resultado observado |
|---|---|
| Catálogo y mapeo | Se validaron las 40 aulas y sus 80 preguntas. Un tercer estudiante matriculado en el aula de prueba, sin pregunta asignada, quedó con cero marcas y cero ausencias. |
| Dos conexiones reciben el mismo envío | La prueba observó a ambas conexiones esperando el mismo bloqueo en PostgreSQL. Al liberarlo, ambas obtuvieron el mismo recibo y la misma sesión. Se guardaron dos marcas. |
| Otro envío repite o contradice la asistencia | Un ID nuevo con las mismas respuestas añadió procedencia a las marcas existentes. Una edición contradictoria del mismo ID y una marca contradictoria con ID nuevo fueron rechazadas. |
| Vigencia y reversión | Se rechazaron una matrícula vencida, una asignación vencida y un formulario inactivo. Un fallo introducido al escribir el segundo detalle revirtió las escrituras de ese envío, incluida la actualización del caso. |
| Sincronización por páginas | El receptor procesó dos envíos válidos y rechazó uno incompleto. Al repetir el ciclo, los dos válidos se reconocieron como existentes. |
| Cuatro ausencias en clases distintas | El riesgo consultado por la API pasó por temprana, amarilla, roja y roja. Se conservó un caso abierto y quedaron cuatro avisos pendientes por cada destinatario. |

OpenCode preparó diez pruebas unitarias del formulario. Se revisaron, se integraron en el repositorio y se ejecutaron junto con las pruebas de contrato. La suite de integración comprueba los efectos en PostgreSQL y las respuestas de la API. [Pruebas unitarias](../test/unit/formulario.test.js) · [Pruebas de integración zonal](../test/integracion/recepcion-zonal.test.js)

## Cómo reproducir la verificación

Desde `Arando_p1.1`, con las dependencias instaladas, ejecutar en PowerShell:

```powershell
npm test
npm run test:integration
npm run lint
```

En la ejecución de cierre pasaron **39 pruebas unitarias y de contrato**. El runner de integración informó **7 pruebas aprobadas**, contando la prueba contenedora zonal, sus cinco subpruebas y la prueba de consultas académicas. ESLint y Prettier también pasaron.

La integración requiere los binarios de PostgreSQL 9.5. En Windows usa la carpeta estándar de instalación o la indicada en `PGBIN`. La prueba crea su directorio de datos, puerto y credenciales temporales, aplica el esquema y cierra el clúster al finalizar. [Preparación del entorno temporal](../test/integracion/postgres-temporal.js)

## Límite con la etapa 4

Esta entrega llega hasta la creación del caso y la persistencia de los avisos pendientes. La gestión de revalidaciones, el seguimiento y cierre de casos, la entrega SMTP y el registro de sus intentos corresponden a la etapa 4. [Historias de usuario y criterios de aceptación](informe-pruebas-historias.md)
