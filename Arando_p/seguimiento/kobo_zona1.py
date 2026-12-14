"""Recepción del XLSForm piloto de la Zona 1 en una tabla de pruebas."""
import json
import re
from datetime import date, time
from functools import lru_cache
from pathlib import Path

from django.core.exceptions import ValidationError
from django.db import transaction

from .kobo_importador import guardar_asistencia
from .services import obtener_o_crear_sesion_validada
from .models import (
    AsignacionDocenteCLEI, Asistencia, Aula, CLEI, Departamento, Docente, Estudiante,
    Institucion, MatriculaCLEI, Proyecto, RecepcionKoboZona1, Zona,
)


@lru_cache(maxsize=1)
def _catalogo_aulas():
    ruta = Path(__file__).parent / "catalogos" / "zona1_piloto.json"
    return json.loads(ruta.read_text(encoding="utf-8"))["aulas"]


def _datos_envio(registro):
    aula = registro.get("aula")
    grupo = _catalogo_aulas().get(aula) if isinstance(aula, str) else None
    if grupo is None:
        raise ValidationError({"aula": "El aula no pertenece al formulario piloto de la Zona 1."})

    contexto = {"aula": aula}
    for campo in ("departamento", "municipio", "punto_focal", "institucion", "docente"):
        if registro.get(campo) != grupo[campo]:
            raise ValidationError({campo: "El código no corresponde al aula seleccionada."})
        contexto[campo] = grupo[campo]

    marcas = {
        campo: valor for campo, valor in registro.items()
        if isinstance(campo, str) and campo.startswith("asistencia_") and valor not in (None, "")
    }
    if set(marcas) != set(grupo["campos"]):
        raise ValidationError("Se requiere una marca para cada estudiante del aula seleccionada y solo para ellos.")
    if any(valor not in Asistencia.Estado.values for valor in marcas.values()):
        raise ValidationError("Cada marca debe ser PRESENTE o AUSENTE.")

    try:
        fecha = date.fromisoformat(registro.get("fecha"))
    except (ValueError, TypeError):
        raise ValidationError({"fecha": "La fecha de la clase no es válida."})
    horas = {}
    for campo in ("hora_inicio", "hora_fin"):
        try:
            # El piloto registra la hora local que eligió el docente en Kobo.
            horas[campo] = time.fromisoformat(registro.get(campo)).replace(tzinfo=None)
        except (ValueError, TypeError):
            raise ValidationError({campo: "Ingrese una hora válida."})
    if horas["hora_inicio"] >= horas["hora_fin"]:
        raise ValidationError({"hora_fin": "Debe ser posterior a la hora de inicio."})
    return {"contexto": contexto, "fecha": fecha, **horas, "marcas": marcas}


def _vigencia_prueba(modelo, fecha, **contexto):
    registro, _ = modelo.objects.get_or_create(**contexto, defaults={"fecha_inicio": fecha})
    if fecha < registro.fecha_inicio:
        registro.fecha_inicio = fecha
        registro.save(update_fields=["fecha_inicio"])
    return registro


def _registrar_clase(recepcion):
    contexto = recepcion.contexto
    grupo = _catalogo_aulas()[contexto["aula"]]
    etiquetas = grupo["etiquetas"]
    # Este ciclo exclusivo serializa la creación de las dimensiones de prueba.
    clei, _ = CLEI.objects.select_for_update().get_or_create(
        codigo="PRUEBA-Z1", defaults={"nombre": "Prueba de recepción Zona 1"},
    )
    proyecto, _ = Proyecto.objects.get_or_create(nombre="Pruebas de asistencia Kobo Zona 1")
    departamento, _ = Departamento.objects.get_or_create(nombre=etiquetas["departamento"])
    zona, _ = Zona.objects.get_or_create(proyecto=proyecto, departamento=departamento, nombre="Zona 1 de prueba")
    institucion, _ = Institucion.objects.get_or_create(
        codigo_kobo="PRUEBA-"+contexto["institucion"], zona=zona,
        defaults={"nombre": "Prueba · "+etiquetas["institucion"], "municipio": etiquetas["municipio"]},
    )
    aula, _ = Aula.objects.get_or_create(institucion=institucion, codigo_kobo="PRUEBA-"+contexto["aula"],
                                         defaults={"nombre": etiquetas["aula"]})
    docente, _ = Docente.objects.get_or_create(institucion=institucion, codigo="PRUEBA-"+contexto["docente"],
                                               defaults={"nombres": etiquetas["docente"], "apellidos": "Zona 1"})
    asignacion = _vigencia_prueba(AsignacionDocenteCLEI, recepcion.fecha, docente=docente, aula=aula, clei=clei, activa=True)
    sesion, _ = obtener_o_crear_sesion_validada({
        "aula_id": aula.pk, "clei_id": clei.pk, "docente_id": docente.pk,
        "asignacion_id": asignacion.pk, "fecha": recepcion.fecha,
        "hora_inicio": recepcion.hora_inicio, "hora_fin": recepcion.hora_fin,
    })
    for campo, estado in recepcion.marcas.items():
        estudiante, _ = Estudiante.objects.get_or_create(codigo=grupo["estudiantes"][campo], aula=aula, clei=clei)
        _vigencia_prueba(MatriculaCLEI, recepcion.fecha, estudiante=estudiante, aula=aula, clei=clei,
                         estado=MatriculaCLEI.Estado.EN_CURSO)
        guardar_asistencia(estudiante, sesion, estado)
    recepcion.sesion = sesion
    recepcion.save(update_fields=["sesion"])


@transaction.atomic
def recibir_zona1(registro, uid, simular=False):
    """Valida la respuesta y conserva una única versión por formulario y envío."""
    if not isinstance(registro, dict):
        raise ValidationError("La respuesta Kobo debe ser un objeto.")
    if not isinstance(uid, str) or not uid.strip() or len(uid) > 100:
        raise ValidationError("El UID del formulario no es válido.")
    valor = str(registro.get("_id", ""))
    if not re.fullmatch(r"[0-9]{1,19}", valor) or not 0 < int(valor) <= 2**63 - 1:
        raise ValidationError({"_id": "Se requiere el identificador numérico positivo del envío Kobo."})

    datos = _datos_envio(registro)
    if simular:
        return "valido"
    recepcion, creada = RecepcionKoboZona1.objects.select_for_update().get_or_create(
        formulario_uid=uid, envio_id=int(valor), defaults=datos,
    )
    if not creada and any(getattr(recepcion, campo) != valor for campo, valor in datos.items()):
        raise ValidationError("El envío ya se recibió con datos diferentes. Se conservó la recepción original.")
    if recepcion.sesion_id is None:
        _registrar_clase(recepcion)
    return "creado" if creada else "existente"
