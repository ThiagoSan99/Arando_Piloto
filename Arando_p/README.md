# Arando la Educación

La [adaptación para la Universidad de Nariño](universidad/README.md) contiene el demo Node.js y Angular, el esquema PostgreSQL 9.5 con Sequelize y el informe Jasper. Incluye el [diagrama ER](universidad/docs/modelo-er.svg) y el [informe de la reunión](universidad/docs/informe-reunion.pdf).

Backend Django del piloto para gestionar sesiones, matrículas y asistencias por
CLEI, importar registros desde KoboToolbox y generar alertas de inasistencia.
`core` y `seguimiento` contienen las aplicaciones. La configuración y los
perfiles de pruebas están en `config`.

## Preparar el nuevo equipo

Con el repositorio clonado y en la rama del piloto, ejecuta desde su raíz en
PowerShell. La versión local de referencia es Python 3.13.6.

```powershell
Set-Location Arando_p
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .venv_example .env
```

Copia la plantilla solo si aún no existe `.env`. Completa allí la contraseña
de PostgreSQL y, si vas a usar las integraciones, los valores de Kobo y correo.
Transfiere las credenciales por un canal privado. Git ignora `.env` y la
carpeta `.venv`.

Puedes comprobar la instalación con SQLite en memoria y correo simulado, sin
conectarte a la base del piloto.

```powershell
.\.venv\Scripts\python.exe manage.py check --settings=config.settings_test
.\.venv\Scripts\python.exe manage.py test --settings=config.settings_test
```

## Trasladar el estado del piloto

Git conserva el código, las migraciones y la documentación. La base local
`arando_db` contiene los registros del piloto, los formularios y mapeos de Kobo
configurados y el historial de notificaciones.

Para conservar esos datos, crea un respaldo en el equipo anterior con las
herramientas de PostgreSQL disponibles en el PATH.

```powershell
pg_dump -h localhost -p 5432 -U postgres -d arando_db -Fc -f arando_db.dump
```

Transfiere `arando_db.dump` por un canal privado. En el equipo nuevo, con
PostgreSQL instalado y escuchando en `localhost:5432`, crea una base vacía y
restaura el archivo desde el directorio en que lo guardaste.

```powershell
createdb -h localhost -p 5432 -U postgres arando_db
pg_restore -h localhost -p 5432 -U postgres -d arando_db --exit-on-error arando_db.dump
```

Si prefieres comenzar con una base vacía, ejecuta solo `createdb`. En ambos
casos, desde `Arando_p`, aplica las migraciones pendientes y arranca Django.

```powershell
.\.venv\Scripts\python.exe manage.py migrate
.\.venv\Scripts\python.exe manage.py runserver
```

## Carga inicial de habilitados SIMAT 2026

El comando usa la hoja «Base enviada y cruce» del comparativo oficial. Para revisar
el conteo, añade `--simular`. Para cargar, aplica las migraciones y ejecuta:

```powershell
python manage.py importar_habilitados_2026 "ruta/al/comparativo.xlsx"
```

Solo se incorporan las filas con el resultado «Habilitado (CLEI 2 a 6)». Cada
estudiante recibe el siguiente código disponible al final de la serie `E` de cinco
dígitos, en orden del N° de la fuente. El estado inicial es «Habilitado para
matrícula». El aula queda vacía y se conserva el CLEI cuando el archivo lo indica.
La referencia al N°, zona, ETC y municipio se consulta en el administrador de Django.
Repetir el mismo archivo conserva los códigos. Una versión distinta requiere
conciliar por los códigos emitidos, ya que el N° pertenece al corte original.

Para el corte del 23 de noviembre de 2026, el siguiente comando concilia ambos
archivos y conserva el código de cada estudiante. Admite `--simular`.

```powershell
python manage.py actualizar_corte_20261123 "ruta/al/comparativo.xlsx" "ruta/al/corte_23_11_2026.xlsx"
```

Este corte incluye a los 178 aprobados adicionales de Cesar en CLEI II. El
administrador muestra ETC, municipio, punto focal reportado e IE/sede de origen
de la información. El número del corte se conserva junto al número del comparativo
para rastrear ambas referencias. La asignación de aula y la matrícula siguen
sus propios procesos.

El catálogo municipal del piloto usa los códigos de cinco dígitos de
[DIVIPOLA](https://www.datos.gov.co/d/gdxc-w37w). En PostgreSQL, la columna
`municipio_id` de la habilitación o de la institución referencia
`seguimiento_municipio.codigo_dane`. En Django la relación se llama
`municipio_catalogo`. El campo `municipio` conserva el texto recibido.
El catálogo inicial cubre los 24 municipios identificados en este corte.

## Retomar el trabajo

- [Modelo de referencia anterior a la reestructuración](docs/modelo_referencia_piloto_2026-12-05.md),
  [diccionario de datos](docs/diccionario_datos_piloto_2026-12-05.md) y
  [esquema PostgreSQL](docs/esquema_piloto_2026-12-05.sql) del piloto al 5 de diciembre de 2026.
- [Sesiones automáticas](docs/03_sesiones_automaticas.md). Flujo de creación de
  sesiones a partir de los registros de Kobo.
- [Recepción grupal activa](docs/10_recepcion_grupal_activa.md). Contrato
  `GRUPAL_V1` y configuración registrada de los dos formularios del piloto.
- [Diagnóstico SMTP](docs/11_diagnostico_smtp.md) y
  [reenvío controlado](docs/12_reenvio_controlado_2026-10-28.md). Diagnóstico de
  correo, registro persistente de notificaciones y recuperación de avisos.
- Las pruebas que requieren comportamientos propios de PostgreSQL usan
  `--settings=config.settings_test_postgres`, que crea una base temporal
  separada y usa correo en memoria.
