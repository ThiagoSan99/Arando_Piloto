# Fase 4.2 · Seguimiento y cierre de casos de ausencia

## Alcance acordado

La cuenta operadora de 4.1 consulta expedientes por estado, registra actuaciones y cierra un caso con su motivo. El servidor atribuye cada actuación al identificador vinculado al token. El cierre conserva el riesgo, el acumulado de ausencias y la historia de ese expediente. Ante una ausencia nueva, la recepción puede abrir otro caso para el mismo estudiante.

La migración 003 amplía el esquema 001 con una tabla de actuaciones del expediente. La 002 está reservada para la propuesta de identidad y la 003 se puede aplicar directamente sobre la 001. La tabla histórica `seguimiento` referencia `alerta` y sigue sirviendo para consultar esas alertas.

## Punto de retoma

El 10 de diciembre se confirmó PostgreSQL 9.5.25 en el puerto 5433. La comprobación previa encontró `caso_alerta` y las dos variables de la cuenta operadora pendientes de configurar. Santiago autorizó aplicar la migración local después de verificarla en una instancia temporal.

GPT-6.2 Sol implementó las cuatro rutas y la migración. GPT-6 Luna escribió la prueba de integración. En la revisión se ajustó la marca de ausencia del estudiante ficticio y se ampliaron las aserciones de concurrencia y conservación del historial. En una verificación independiente, 51 expedientes ficticios creados antes de la 003 se consultaron tras la migración en dos páginas de 50 y 1, sin repetición. La API rechazó el filtro repetido, el ID fuera del rango bigint, el JSON incompleto, el responsable enviado en el cuerpo, el tipo de contenido incorrecto y el cuerpo de más de 16 KiB. El caso conservó el historial vacío tras los rechazos. El cierre directo con cero faltas conservó el riesgo nulo y registró la misma fecha en el caso y en la actuación.

Después de la comprobación temporal se aplicó la 003 en `Arando_db` del puerto 5433. Se verificaron 29 tablas, 3 vistas y la tabla `arando.actuacion_caso` vacía, con su referencia a `caso_alerta`, su índice de historial y su índice único de cierre. Las pruebas de escritura usaron bases temporales. En esta base ya está instalada la migración.

La lectura por Sequelize en `Arando_db` devolvió una lista vacía de casos. En la revisión final se separó la regla de transición del acceso SQL y se corrigió la tipificación de `estado` para PostgreSQL 9.5. La ejecución final pasó 39/39 pruebas de unidad y contrato, 9/9 de integración y la comprobación de ESLint y Prettier. Dos cierres simultáneos devolvieron 201 y 409. La comparación del expediente cerrado antes y después de la nueva ausencia coincidió en todos sus campos. [Informe de pruebas](informe-pruebas-historias.md) · [Flujo del backend](informe-flujo-backend.md)

## Continuar desde aquí

Para usar 4.2 localmente, configura en `.env` un identificador personal y un token aleatorio exclusivo, reinicia el servicio y consulta `GET /api/casos` con esa credencial. El README incluye los comandos completos para listar, registrar seguimiento y cerrar el expediente elegido. La fase 4.3 pendiente es la entrega de avisos por SMTP después de confirmar la asistencia. [Configuración y ejemplos](../README.md#registrar-la-decisión-sobre-una-ausencia)
