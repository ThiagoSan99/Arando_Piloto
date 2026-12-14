# Arando 1.1 · Contexto para la reestructuración

El [informe del 12 de diciembre de 2026](docs/informe-sesion-2026-12-12.md) recoge las historias de usuario, los casos de uso, los cambios de código y las pruebas de procedencia individual, asistencia Likert, horas y administración de sesiones. También está disponible en [Word](docs/informe-sesion-2026-12-12.docx).

**Reglas vigentes desde el 12 de diciembre de 2026.** La institución reúne estudiantes de distintos puntos focales. Las clases suman su duración real, con máximo semanal y meta por CLEI. Consulta la [guía de administración y horas](docs/sesiones-y-horas.md) para aplicar las migraciones, programar clases y revisar faltantes. Las secciones que describen el piloto Django documentan el comportamiento anterior.

El [informe de las fases desarrolladas](docs/informe-fases-desarrolladas.md) reúne el flujo, las historias de usuario, los resultados de pruebas y el código que explica cada entrega hasta la fase 4.2.

**Línea base del 5 de diciembre de 2026.** Arando permite saber quién está habilitado para matricularse, a qué grupo pertenece, qué clases recibió y qué ausencias requieren seguimiento. La Universidad de Nariño solicita un demo construido desde cero en `Arando_p1.1`. La referencia funcional es el piloto Django de la carpeta hermana `Arando_p` y la referencia de datos es la instantánea documentada de `arando_db`.

El recorrido acordado empieza en **KoboToolbox**, donde el docente registra la asistencia. **Arando** valida el envío, registra la clase, calcula los indicadores y gestiona las ausencias. **Jasper o Power BI** presentan los resultados. Jasper es la opción más probable según la reunión. La decisión del motor sigue abierta.

El entregable de este proyecto es la **API en Node.js con Sequelize**. El [plan del backend y la guía de ejecución](#backend-de-arando-11) indican qué funciona hoy. Una interfaz Angular y el motor de reportes son consumidores potenciales.

## Cómo funciona una clase de principio a fin

1. **Preparar la población.** El piloto incorpora habilitados desde el cruce SIMAT y asigna a cada estudiante un código estable de la serie `E` con cinco dígitos. Conserva el año, la huella del archivo y el número de fila de la fuente. Un corte posterior se concilia con los códigos emitidos y conserva su propia referencia. Una persona habilitada puede esperar asignación de aula. La matrícula establece el aula, el ciclo lectivo especial integrado (CLEI) y el período en que participa. Cada estudiante admite varias matrículas históricas y como máximo una `EN_CURSO`.
2. **Autorizar el grupo.** Coordinación vincula el formulario, por su UID, a un docente, aula y CLEI. La asignación docente y la matrícula tienen vigencias independientes. En el contrato grupal se registra qué pregunta corresponde a cada estudiante por su nombre técnico. Cambiar el orden visual de las preguntas conserva esa correspondencia.
3. **Recibir la asistencia.** El docente envía desde Kobo la institución, el docente, el aula, el CLEI, la fecha, las horas y las marcas. En `INDIVIDUAL` envía un código de estudiante y su estado. En `GRUPAL_V1` envía todas las preguntas configuradas, cada una con `PRESENTE` o `AUSENTE`. Quien queda fuera del mapeo queda sin marca. En el piloto, el comando `sincronizar_kobo` consulta la API v2 de Kobo por páginas para los formularios activos. Una respuesta guardada en Kobo llega a la base académica cuando corre esa sincronización.
4. **Validar y confirmar la clase.** Para un formulario configurado, la cabecera debe coincidir con el grupo autorizado. Se comprueban la asignación activa y la matrícula en curso para la fecha, incluidos los extremos de sus vigencias. Se rechazan las fechas futuras según `America/Bogota`, los intervalos inválidos, los estados desconocidos y los envíos grupales incompletos o con preguntas de asistencia adicionales. La clase se identifica por **aula, CLEI, docente, fecha y hora de inicio**. Un envío válido crea una sesión `REALIZADA`, confirma una `PROGRAMADA` compatible o reutiliza una ya realizada con el mismo fin. Una sesión cancelada o reprogramada conserva su estado. El formulario individual histórico sin vinculación tiene una excepción acotada para reutilizar clases realizadas existentes, incluso si falta la hora final.
5. **Guardar el envío completo.** La unidad de recepción es el par **UID del formulario e ID del envío**. La unidad académica es **un estudiante en una sesión**. Un envío grupal puede generar varias marcas en una sola transacción. Cada detalle permite rastrear la marca hasta la pregunta de origen. Si una fila falla, se revierte el envío completo. Repetir un envío procesado conserva el resultado. Otro ID con las mismas marcas añade trazabilidad. Un ID nuevo con una marca contradictoria produce un conflicto y respeta el registro anterior.
6. **Actuar ante una ausencia.** Una marca `AUSENTE` nueva recalcula el riesgo del estudiante, abre o actualiza su caso activo y prepara un aviso por destinatario configurado. La base confirma la operación académica antes del intento SMTP. Un fallo de correo queda registrado y la asistencia sigue disponible. La cuarta falta también genera aviso aunque el nivel siga en roja.
7. **Revalidar y consultar.** El personal autorizado puede registrar una decisión sobre una ausencia de una sesión realizada vinculada a matrícula. Se conserva la marca original, la decisión, el motivo, quién autorizó y qué cuenta la registró. La API del piloto rechaza una segunda decisión por esa vía, aunque el modelo histórico admite varias. Una aprobación actualiza las horas y el riesgo del caso activo. Una consulta o una revalidación por sí sola no abre un caso. Coordinación consulta asistencia, horas, riesgo y actuaciones. El reporte debe reflejar estos mismos resultados.

Fuentes del flujo: [carga SIMAT](../Arando_p/seguimiento/management/commands/importar_habilitados_2026.py), [sincronización](../Arando_p/seguimiento/management/commands/sincronizar_kobo.py), [importador de envíos](../Arando_p/seguimiento/kobo_importador.py), [servicios académicos](../Arando_p/seguimiento/services.py) y [API de revalidaciones y consultas](../Arando_p/seguimiento/views.py).

## Qué debe conservarse de la base de datos

El análisis previo documenta PostgreSQL **18.6** en el origen, con 26 tablas de negocio, 10 de infraestructura Django y 33 migraciones de seguimiento aplicadas. **PostgreSQL 9.5 es el destino solicitado.** El modelo y el diccionario sirven para diseñar las tablas nuevas y verificar equivalencias. El DDL extraído describe la versión de origen. El esquema de destino y sus restricciones deberán probarse en 9.5. [Modelo del piloto](../Arando_p/docs/modelo_referencia_piloto_2026-12-05.md) · [Diccionario por tabla y columna](../Arando_p/docs/diccionario_datos_piloto_2026-12-05.md) · [DDL de origen](../Arando_p/docs/esquema_piloto_2026-12-05.sql)

| Conjunto de datos | Qué relación o historia debe poder reconstruirse |
|---|---|
| Territorio y población | Proyecto, departamento, zona, institución y aula. Conservar el texto territorial recibido y el código municipal DIVIPOLA de cinco caracteres cuando exista. El punto focal y la sede reportados en SIMAT describen la procedencia. La sede y el aula asignadas se obtienen de la matrícula y sus relaciones. |
| Trayectoria y clases | Identidad estable del estudiante, carga y cortes SIMAT, matrículas y asignaciones con vigencia. El horario describe la planificación. La sesión conserva el contexto efectivo, incluso cuando falta un horario o una asignación histórica. |
| Recepción y asistencia | Formularios, mapeos, recibos y detalles de cada envío. Conservar las marcas por estudiante y sesión. Hay marcas históricas sin matrícula y recibos individuales que también apuntan directamente a una asistencia. Para contar las marcas importadas se usan los detalles, sin sumar ese vínculo por segunda vez. |
| Revalidación y seguimiento | Marca original, decisiones históricas, autorizador y operador. La alerta histórica guarda el nivel y conteo que motivaron su registro y las actuaciones apuntan a esa alerta. El expediente operativo (`CasoAlerta`) pertenece al estudiante y guarda estado y riesgo vigente. La importación actual de Kobo abre o actualiza ese expediente. |
| Correo y auditoría | Un aviso por referencia original de asistencia y destinatario, con UUID, estado e intentos numerados. Si cambian las claves internas, hace falta conservar la correspondencia de identificadores, incluso para referencias históricas almacenadas fuera de una clave foránea. |

## Indicadores históricos del piloto Django

| Resultado | Regla del piloto |
|---|---|
| Asistencia original por estudiante | Marcas presentes divididas por todas sus marcas en sesiones realizadas, por 100, redondeado a dos decimales. Con cero marcas devuelve cero. |
| Horas presenciales por matrícula | Cada sesión realizada distinta aporta **5 horas académicas** cuando hay presencia o una ausencia con al menos una aprobación. La duración de reloj se conserva por separado. Una marca histórica sin matrícula queda fuera de este total. |
| Avance de la matrícula | Horas reconocidas divididas por la meta presencial del CLEI, por 100 y redondeado a dos decimales. Con meta cero devuelve cero. Las horas pendientes son la diferencia respecto de la meta, con mínimo cero. |
| Ausencias históricas y efectivas | Las históricas incluyen todas las marcas ausentes en sesiones realizadas. Las efectivas excluyen las que tienen una revalidación aprobada. Una decisión rechazada mantiene la falta efectiva. El conteo se acumula por estudiante a través de sus matrículas. |
| Nivel y expediente | **0** efectivas → sin nivel, **1** → temprana, **2** → amarilla, **3 o más** → roja. Se permite un solo caso abierto o en seguimiento por estudiante. El cierre conserva el conteo acumulado. Una ausencia nueva puede abrir otro expediente y el cerrado conserva su historia. |
| Entrega del aviso | Se conserva cada intento. `ENVIADA` significa que SMTP aceptó el mensaje. `FALLIDA` permite un reintento controlado. `INCIERTA` requiere revisión antes de repetir. Una sincronización duplicada no genera otro aviso. |

**Ejemplo de control.** Una estudiante tiene dos sesiones realizadas de la misma matrícula, una presente y otra ausente. Antes de revalidar tiene 50 % de asistencia, 5 horas, una falta efectiva y alerta temprana. Si se aprueba la revalidación, sigue con 50 % de asistencia original y una ausencia histórica. Pasa a 10 horas reconocidas, cero faltas efectivas y ningún nivel vigente. El expediente conserva su estado administrativo hasta que se gestione su cierre. [Modelos](../Arando_p/seguimiento/models.py) · [Cálculos y gestión del caso](../Arando_p/seguimiento/services.py) · [Persistencia y entrega de avisos](../Arando_p/seguimiento/correo_persistente.py)

## Qué debe demostrar Arando 1.1

| Componente acordado | Responsabilidad en el demo nuevo |
|---|---|
| KoboToolbox | Mantener la captura docente y los contratos individual y grupal. El backend debe poder identificar el formulario y recuperar el resultado de cada envío. |
| Node.js y Sequelize | Implementar la recepción, las validaciones, las operaciones transaccionales y los servicios de matrícula, asistencia, revalidación, riesgo y avisos. |
| PostgreSQL 9.5 | Persistir el contexto académico y el historial operativo. Aplicar claves, unicidad y transacciones que protejan contra duplicados incluso en sincronizaciones simultáneas. |
| Angular, si la universidad desarrolla la interfaz | Consumir la API para las consultas de coordinación y la gestión de revalidaciones, casos y avisos. |
| Jasper o Power BI | Presentar los resultados confirmados de Arando. Como referencia para el demo, un reporte de sesión debe identificar grupo, fecha, estudiante y marca original. Los indicadores por matrícula y por estudiante deben conservar su unidad al agregarse. |

La reunión solicita las últimas versiones de Node.js, Sequelize y Angular. La selección de versiones exactas y la verificación conjunta con PostgreSQL 9.5 corresponden al diseño técnico. También quedan por acordar la periodicidad de sincronización, el motor y formato del reporte institucional, los perfiles de acceso, los destinatarios de correo y el alcance de la carga histórica para el demo.

### Escenarios para aceptar la equivalencia

| Escenario con datos de prueba | Resultado esperado |
|---|---|
| Un envío grupal marca dos presentes y un ausente, con un cuarto estudiante matriculado fuera del mapeo. | Una sesión, tres marcas, una falta y un aviso por destinatario para esa falta. El cuarto estudiante queda sin marca. |
| Dos sincronizaciones procesan el mismo envío. Luego llega otro ID que contradice una marca. | Se conserva una sola clase y una sola marca por estudiante. El envío contradictorio se rechaza completo y el número de avisos sigue igual. |
| Una fila grupal corresponde a una matrícula fuera de vigencia. | Se informa el error del envío. Se revierten todas sus escrituras, incluida una sesión nueva, y no se envían correos. |
| Un estudiante acumula cuatro faltas en clases distintas. | Los niveles sucesivos son temprana, amarilla, roja y roja. Si el expediente permanece activo, las cuatro faltas actualizan ese mismo caso y cada falta origina su aviso. |
| Se aprueba la ausencia del ejemplo de control y se consulta desde Angular y desde el reporte. | Ambos muestran la marca original y los mismos resultados académicos de acuerdo con la unidad consultada. |
| El servidor de correo rechaza un aviso o la conexión se pierde después de iniciar el envío. | La asistencia confirmada persiste. El intento registra fallo o incertidumbre según la fase. Un reenvío controlado respeta los avisos ya aceptados. |

Este documento fija la referencia funcional y de datos para la siguiente etapa. Los escenarios expresan los resultados que deberá demostrar la nueva implementación.

## Primera migración de la base de datos

La [migración 001](db/001_base.sql) crea el esquema `arando` en una transacción. El destino es una base nueva de PostgreSQL 9.5. Si ya existe un esquema con ese nombre, la creación falla y se revierte. La migración contiene estructura y cálculos. La carga de datos del piloto es una etapa posterior.

| Dominio | Tablas y decisiones del modelo nuevo |
|---|---|
| Territorio y población | `proyecto`, `departamento`, `municipio`, `zona`, `institucion`, `aula`, `estudiante`, `carga_simat`, `habilitacion_simat`. El territorio recibido de SIMAT se conserva junto a la referencia municipal. Se admite un estudiante habilitado con CLEI conocido y aula pendiente. |
| Docencia y matrícula | `clei`, `docente`, `grupo`, `grupo_docente`, `matricula`, `asignacion_docente`. El grupo identifica aula y CLEI. La pareja grupo–docente identifica el contexto común de clase. La asignación añade su vigencia. Esto permite almacenar clases históricas aunque la asignación sea desconocida. |
| Clases y asistencia | `horario`, `sesion`, `asistencia`, `revalidacion`. Al registrar una marca se exige sesión realizada. Si se informa una matrícula, debe pertenecer al estudiante y al grupo. La decisión conserva el nombre y rol del autorizador y un identificador textual de la cuenta operadora, pendiente de vincular con la identidad institucional. |
| Recepción de Kobo | `formulario_kobo`, `campo_asistencia_kobo`, `importacion_kobo`, `detalle_kobo`. En el traslado histórico, los vínculos individuales antiguos y sus detalles deben consolidarse en una sola pareja envío–asistencia. El UID de origen puede existir sin una configuración actual. |
| Alertas y correo | `alerta`, `seguimiento`, `caso_alerta`, `notificacion_ausencia`, `intento_notificacion`. Se conservan el expediente, sus estados y los intentos por aviso. El total de intentos se obtiene contando sus filas. El UUID lo aporta el servicio. |

Para consultar una marca con su revalidación se usa `arando.v_asistencia_realizada`. Para reportar asistencia y riesgo por estudiante se usa `arando.v_indicadores_estudiante`. Para reportar horas y cumplimiento por matrícula se usa `arando.v_horas_matricula`. Las vistas incluyen los estudiantes o matrículas con cero marcas en sus respectivos totales.

Desde la raíz de `Arando_p1.1`, con `psql` disponible y una base de prueba vacía ya creada, estos comandos aplican la migración y verifican las reglas. Sustituir `arando_11_prueba` si la base tiene otro nombre. La [prueba SQL](db/verificar.sql) emplea registros ficticios y termina con `ROLLBACK`.

```powershell
psql -X -v ON_ERROR_STOP=1 -d arando_11_prueba -f db/001_base.sql
psql -X -v ON_ERROR_STOP=1 -d arando_11_prueba -f db/003_actuaciones_caso.sql
psql -X -v ON_ERROR_STOP=1 -d arando_11_prueba -f db/004_procedencia.sql
psql -X -v ON_ERROR_STOP=1 -d arando_11_prueba -f db/005_horas.sql
psql -X -v ON_ERROR_STOP=1 -d arando_11_prueba -f db/006_sesiones.sql
psql -X -v ON_ERROR_STOP=1 -d arando_11_prueba -f db/verificar.sql
```

**Límite de esta entrega.** La base protege las claves, calcula los indicadores y conserva el historial operativo. El servicio de recepción deberá comprobar el mapeo completo, la fecha local y las vigencias al recibir un envío, escribir el lote y el caso en una transacción y entregar el correo después de confirmarla. También deberá mantener las fechas de actualización al modificar registros. Las reglas de recepción y de reenvío se verificarán desde ese servicio cuando se implemente la integración con Sequelize.

## Backend de Arando 1.1

### Recibir asistencia desde KoboToolbox

[Informe del 13 de diciembre de 2026 sobre el cambio de formulario y la aceptación institucional](docs/informe-sesion-2026-12-13.md)

El informe de cierre reúne el flujo desde Kobo hasta PostgreSQL, los resultados de aceptación del formulario zonal y los comandos para repetir las pruebas. [Cierre de la etapa 3](docs/cierre-etapa-3-zona-1.md)

El [formulario publicado de Zona 1](https://ee.kobotoolbox.org/LYqEnz23) registra dos marcas por aula. El proyecto activo es `aofCKP5PkJKQ9Zoio73iGq` en `https://kf.kobotoolbox.org`. La API de Node consulta los envíos al arrancar y espera 60 segundos entre ciclos. Una caída de red se reintenta en el siguiente ciclo. Al reiniciar se vuelven a consultar los envíos disponibles. Cada recibo se identifica por el UID de Kobo y el número de envío.

La aceptación institucional se valida antes de guardar la sesión y las asistencias. Solo se admite «Sí» en `codigo_institucion_001_001` con el valor exacto `INST-PRUEBA-001`. Si se responde «No», falta la respuesta o llega únicamente el campo anterior `codigo_institucion_001`, la API rechaza ese envío y continúa con el siguiente. Las copias anteriores del XLSForm requieren revisar este campo antes de volver a publicarlas.

1. Configura `KOBO_BASE_URL`, `KOBO_FORM_UID` y `KOBO_TOKEN` en el archivo local `.env` junto a la conexión PostgreSQL. La credencial debe tener permiso para leer las respuestas. [Plantilla](.env.example)
2. En una base nueva con las migraciones 001, 003, 004, 005 y 006, ejecuta `npm run demo:preparar` para registrar el catálogo ficticio del XLSForm, sus aulas, matrículas y preguntas. Si ya utilizabas `ajALNif5LjuRGAP8jo2run`, detén la API, respalda el esquema y aplica [007](db/007_relevo_kobo_z1.sql) en esa base. La migración conserva los recibos originales, copia las 40 asociaciones de aula y las 80 preguntas y desactiva las configuraciones anteriores. Actualiza `KOBO_FORM_UID` antes de reiniciar.
3. Ejecuta `npm start` desde la raíz del proyecto y mantén el proceso activo. El mensaje `recepcion_kobo_activa` confirma el inicio de la consulta periódica. Para una ejecución puntual también está disponible `npm run kobo:sincronizar`.
4. Abre el formulario publicado, lee la aceptación institucional, registra tu respuesta, el aula, las dos asistencias, fecha y horas y pulsa **Enviar**. Si usas KoboCollect, descarga la versión vigente y envía los formularios finalizados al servidor cuando recuperes la conexión.
5. En pgAdmin, selecciona la base del proyecto en el puerto 5433, abre **Query Tool** y ejecuta [la consulta de envíos](db/consultar_envios_kobo.sql). Cada fila muestra el número de envío de Kobo, sesión, aula, código de estudiante y marca. Vuelve a ejecutar la consulta para actualizar los resultados.

Desde la herramienta, `GET /api/kobo/envios` con `Authorization: Bearer <ARANDO_API_TOKEN>` devuelve los últimos 50 recibos del UID configurado, con fecha de recepción, sesión y totales por envío. Para la página siguiente usa `?antes=<id del último recibo>`. Un rechazo de validación aparece en la consola con su número de envío y motivo. Las marcas de ese envío se guardan juntas solo si pasa la validación.

La API local usa `node:http`, Sequelize y el controlador `pg`. Lee el esquema instalado mediante las migraciones hasta la 006. PostgreSQL calcula las horas y el riesgo. Una consulta de la API conserva la marca original y carece de efectos sobre los casos y los avisos.

### Registrar la decisión sobre una ausencia

La cuenta operadora del demo se configura en el `.env` local con `ARANDO_REVALIDACION_OPERADOR` (el identificador de la persona que registra) y `ARANDO_REVALIDACION_TOKEN` (su credencial exclusiva). Se habilitan juntos al arrancar la API. La persona operadora consigna quién autorizó la decisión, su rol y el motivo. El servidor obtiene de la credencial la identidad de registro y asigna la fecha de Bogotá. La atribución del autorizador depende de la constancia que recibe la persona operadora.

1. Desde la carpeta de `package.json`, ejecuta `node -p "require('node:crypto').randomBytes(32).toString('hex')"`. Genera una clave privada de 64 caracteres hexadecimales para esta persona.
2. En el archivo local `.env`, escribe `ARANDO_REVALIDACION_OPERADOR=gestion.santiago` (sustituye el ejemplo por un identificador estable de la persona responsable) y en otra línea `ARANDO_REVALIDACION_TOKEN=` seguido del valor generado, sin espacios. Usa una clave propia, diferente de las de lectura, reportes, Kobo y PostgreSQL. Guarda el secreto fuera del repositorio.
3. Reinicia la API con `npm start`. Esta configuración identifica una sola cuenta del demo. Para rotar la clave conserva el identificador, cambia el token y reinicia el servicio.

Para consultar las ausencias elegibles desde la raíz del proyecto en PowerShell:

```powershell
$tokenOperador = node --env-file=.env -p "process.env.ARANDO_REVALIDACION_TOKEN"
$cabeceraOperador = @{ Authorization = "Bearer $tokenOperador" }
$apiArando = 'http://127.0.0.1:3000/api'
Invoke-RestMethod "$apiArando/asistencias/ausencias-pendientes" -Headers $cabeceraOperador
```

La lista incluye los códigos académicos y el identificador de la marca, con hasta 50 filas por página. Para continuar, agrega `?antes=<último asistencia_id>`. Para registrar la decisión autorizada, envía `POST /api/asistencias/{id}/revalidaciones` con ese identificador, la misma credencial y `Content-Type: application/json`. Ejemplo del cuerpo:

```json
{
  "decision": "APROBADA",
  "tipo_autorizador": "COORDINADOR",
  "autorizado_por": "Coordinación de prueba",
  "motivo": "Justificación académica revisada"
}
```

Una respuesta `201` confirma la decisión y la actualización del riesgo del caso activo en PostgreSQL. Si ya existe una decisión, la API devuelve `409`. La marca original permanece como ausencia. Una aprobación reconoce cinco horas y descuenta esa falta del riesgo efectivo. Un rechazo mantiene las horas y el riesgo anteriores. Los avisos conservan su historia y el expediente mantiene su estado administrativo. [Contrato HTTP y respuestas](docs/openapi.yaml)

### Registrar el seguimiento y el cierre de un caso

La fase 4.2 requiere la [migración 003](db/003_actuaciones_caso.sql) sobre el esquema 001. Para instalarla en otra base, abre el archivo en la herramienta de consultas de pgAdmin y ejecútalo una sola vez. La API reutiliza la cabecera `$cabeceraOperador` del ejemplo anterior.

En PowerShell, consulta los casos abiertos, elige el identificador del expediente que deseas gestionar y revisa su historial antes de registrar la actuación.

```powershell
Invoke-RestMethod "$apiArando/casos?estado=ABIERTA" -Headers $cabeceraOperador
$casoId = Read-Host 'ID del caso que deseas gestionar'
$rutaCaso = "$apiArando/casos/$casoId"
Invoke-RestMethod $rutaCaso -Headers $cabeceraOperador

$seguimiento = @{ accion = 'Se realizó la llamada de seguimiento'; observaciones = 'Se acordó una reunión' } | ConvertTo-Json
Invoke-RestMethod "$rutaCaso/seguimientos" -Method Post -Headers $cabeceraOperador -ContentType 'application/json; charset=utf-8' -Body $seguimiento
```

Cuando corresponda cerrar ese expediente, registra el motivo. Tanto un caso abierto como uno en seguimiento admiten cierre.

```powershell
$cierre = @{ motivo = 'Se completó el acompañamiento acordado' } | ConvertTo-Json
Invoke-RestMethod "$rutaCaso/cierre" -Method Post -Headers $cabeceraOperador -ContentType 'application/json; charset=utf-8' -Body $cierre
Invoke-RestMethod $rutaCaso -Headers $cabeceraOperador
```

Cada escritura confirmada devuelve HTTP 201. El detalle conserva la secuencia de actuaciones y el responsable de cada una. Operar sobre un expediente cerrado devuelve 409. Para revisar expedientes previos usa `GET /api/casos?estado=CERRADA`. [Flujo y punto de retoma](docs/avance-fase-4-2.md)

### Plan de implementación

| Etapa | Entrega y comprobación |
|---|---|
| 1 · Consultas académicas (implementada) | Verificar acceso a las tres vistas y exponer riesgo por estudiante y horas por matrícula. Distinguir una persona sin marcas de un código inexistente. Comparar con pgAdmin antes y después de una revalidación de prueba. |
| 2 · Población y contexto autorizado (consultas implementadas) | Consultar la habilitación SIMAT, la matrícula, la asignación y los campos que ya están en la base. Queda pendiente cargar y conciliar la población de los archivos de origen. |
| 3 · Recepción y apertura del caso (cerrada para Zona 1) | Recepción transaccional del formulario publicado, dos marcas por aula, reenvíos concurrentes, vigencias, conflictos y avisos pendientes verificados con PostgreSQL 9.5 temporal. El formulario individual histórico y el grupal configurable quedan pendientes de una etapa posterior. [Casos de aceptación](docs/informe-pruebas-historias.md) |
| 4 · Decisiones y entrega de avisos | La API registra revalidaciones (4.1), seguimientos y cierres administrativos (4.2). Queda pendiente la entrega de avisos por SMTP (4.3). |
| 5 · Consultas para reportes | Exponer sesión, grupo, estudiante y marca original con trazabilidad a Kobo. Conciliar sus totales con las vistas y acordar con la universidad el consumidor y los permisos de despliegue. |

### Ejecutar la API

Desde `Arando_p1.1` se requiere Node.js 26, las dependencias del archivo de bloqueo (`npm ci` en una instalación nueva) y las migraciones 001 y 003 a 006 aplicadas en orden. Si aún falta `.env`, copia [.env.example](.env.example) a `.env`. Configura el nombre real de la base en `PGDATABASE`, el usuario en `PGUSER` y su clave en `PGPASSWORD`. El destino predeterminado de PostgreSQL es `127.0.0.1:5433`. La cuenta necesita acceso al esquema y lectura de las tres vistas. Para las consultas de contexto también necesita lectura de las tablas `estudiante`, `habilitacion_simat`, `matricula`, `grupo`, `grupo_docente`, `asignacion_docente`, `docente`, `clei`, `aula`, `institucion`, `formulario_kobo` y `campo_asistencia_kobo`.

Para este demo local, define `ARANDO_API_TOKEN` con una clave privada distinta de la contraseña de PostgreSQL. Puedes generar un valor con `node -p "require('node:crypto').randomBytes(32).toString('hex')"` y guardarlo solo en `.env`. El token habilita las consultas académicas de lectura. Los perfiles y la identidad institucional se definirán para el despliegue.

```powershell
npm start
```

El servidor escucha en `127.0.0.1:3000` por defecto. En otra terminal, desde la misma carpeta, puedes probar las rutas siguientes. Sustituye el código y el ID por valores que existan en tu base.

```powershell
Invoke-RestMethod 'http://127.0.0.1:3000/api/salud'
$tokenArando = node --env-file=.env -p "process.env.ARANDO_API_TOKEN"
$cabeceraArando = @{ Authorization = "Bearer $tokenArando" }
Invoke-RestMethod 'http://127.0.0.1:3000/api/estudiantes/E00001/riesgo' -Headers $cabeceraArando
Invoke-RestMethod 'http://127.0.0.1:3000/api/matriculas/1/horas' -Headers $cabeceraArando
Invoke-RestMethod 'http://127.0.0.1:3000/api/estudiantes/E00001/contexto?fecha=2026-12-06' -Headers $cabeceraArando
Invoke-RestMethod 'http://127.0.0.1:3000/api/formularios/UID_DEL_FORMULARIO/contexto?fecha=2026-12-06' -Headers $cabeceraArando
```

| Ruta GET | Resultado |
|---|---|
| `/api/salud` | `200` con `{"estado":"disponible"}` si PostgreSQL permite consultar las tres vistas, incluso vacías. `503` si falla la consulta. |
| `/api/estudiantes/:codigo/riesgo` | Fila de `v_indicadores_estudiante`. Un estudiante sin marcas tiene conteos cero y `nivel_riesgo: null`. Un código inexistente devuelve `404`. |
| `/api/matriculas/:id/horas` | Resumen del ciclo y semanas con horas programadas, realizadas, reconocidas y faltantes de `v_horas_matricula` para un ID entero positivo. Un valor inválido devuelve `400` y una matrícula inexistente devuelve `404`. |
| `/api/estudiantes/:codigo/contexto?fecha=AAAA-MM-DD` | Datos actuales del estudiante, referencia SIMAT y matrícula en curso aplicable a la fecha con su aula, institución y CLEI. Una persona conocida sin matrícula devuelve `200` con `matricula_vigente: null`. La habilitación puede ser nula en registros históricos. |
| `/api/formularios/:uid/contexto?fecha=AAAA-MM-DD` | Configuración local por UID, grupo, docente y asignación activa aplicable a la fecha. Cada pregunta mapeada informa el código de estudiante, si pertenece al aula y ciclo y el ID de su matrícula vigente en ese grupo. Un formulario individual puede devolver `campos: []`. |

Las consultas de contexto leen los datos configurados en una misma instantánea. La fecha sirve para evaluar las vigencias, con inicio y fin inclusivos y fin abierto si es nulo. El estado del formulario, los mapeos y la habilitación corresponden a los registros disponibles al consultar. Un formulario inactivo puede inspeccionarse y devuelve `activo: false`. Un código o UID inexistente devuelve `404`. Una fecha ausente, repetida o inválida devuelve `400`.

Las consultas académicas requieren el encabezado `Authorization: Bearer <token>` y devuelven `401` si falta o es incorrecto. Los campos PostgreSQL `bigint` y `numeric` viajan como cadenas en el JSON para preservar su precisión. `horas_requeridas` es un entero JSON. El servidor acepta únicamente conexiones locales en esta etapa.

La API usa ES Modules. `src/app.js` conecta las dependencias y `src/servidor.js` inicia HTTP. Las rutas, controladores y repositorios se agrupan por recurso en `src/modules/`. Los servicios de estudiantes y formularios componen las respuestas de contexto. `src/db/` concentra Sequelize y `src/middlewares/` contiene autenticación, validación y errores. [Flujo del backend](docs/informe-flujo-backend.md) · [Contrato OpenAPI](docs/openapi.yaml)

`npm test` comprueba los validadores, las proyecciones y el contrato HTTP. `npm run test:integration` levanta PostgreSQL 9.5 temporal y consulta las cinco rutas con datos ficticios. `npm run lint` ejecuta ESLint y Prettier. [Casos e historias de usuario](docs/informe-pruebas-historias.md)

El nombre y la cédula del estudiante se reservan para consultas internas de la herramienta. Solo la persona gestora podrá generar reportes. La API actual ofrece lecturas académicas por código. La migración de identidad, los permisos individuales y la generación del reporte siguen pendientes.
