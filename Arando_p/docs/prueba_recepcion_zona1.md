# Prueba de asistencia de Zona 1 en Power BI

El 8 de diciembre de 2026 se comprobó en PostgreSQL que el envío Kobo **930239902** quedó vinculado a la sesión **19**. La clase corresponde al 7 de diciembre de 2026, de 15:15 a 17:15, en Apartadó, con Docente de prueba A y Aula de prueba A1.

| ID de asistencia | Estudiante | Estado |
|---|---|---|
| 27 | PRUEBA-Z1-01-1 | PRESENTE |
| 28 | PRUEBA-Z1-01-2 | PRESENTE |

## Cómo reproducir la comprobación

1. Para recibir nuevos envíos, ejecute `venv\Scripts\python.exe manage.py recibir_kobo_zona1` desde el directorio del proyecto. El comando también vincula los envíos idénticos recibidos antes de la integración con la tabla de asistencia.
2. En Power BI Desktop, abra el informe conectado a `arando_db` y seleccione **Inicio → Actualizar**.
3. En la vista de tabla, abra **public seguimiento_asistencia** y filtre **sesion_id** por **19**. Deben aparecer dos filas con los identificadores y estados indicados arriba. Los códigos de estudiante se consultan mediante la relación con la tabla de estudiantes.
4. Para documentar la prueba visualmente, capture la tabla filtrada mostrando **id**, **sesion_id** y **estado**. En un visual agregado, el resultado esperado para esta sesión es **2 presentes y 0 ausentes**.

Los datos de demostración usan el ciclo **PRUEBA-Z1**. Los totales sin filtro incluyen estas marcas. Para los informes operativos se puede excluir ese ciclo. La comprobación registrada aquí se realizó en la base de datos que alimenta el modelo.
