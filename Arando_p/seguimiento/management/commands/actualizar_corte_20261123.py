from collections import defaultdict
from contextlib import closing
from datetime import date
from hashlib import file_digest
from pathlib import Path
from typing import NamedTuple
from unicodedata import combining, normalize

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from openpyxl import load_workbook

from seguimiento.management.commands.importar_habilitados_2026 import (
    CODIGOS_CLEI, HABILITADO, HOJA, Registro, guardar,
)
from seguimiento.models import CargaInicialSIMAT, HabilitacionSIMAT, Municipio
from seguimiento.municipios import clave_municipio


FECHA = date(2026, 11, 23)
HOJA_CORTE = "Base de datos"


def normalizar(valor):
    texto = normalize("NFD", str(valor or "").strip().casefold())
    return " ".join("".join(c for c in texto if not combining(c)).split())


def clave_persona(fila):
    nombres = tuple(normalizar(fila[campo]) for campo in (
        "NOMBRE 1", "NOMBRE 2", "APELLIDO 1", "APELLIDO 2"
    ))
    territorio = (fila["ZONA"], normalizar(fila["ETC"]), normalizar(fila["MUNICIPIO"]).strip("()"))
    return normalizar(fila["DOCUMENTO"]), nombres, territorio


def filas(archivo, hoja, adicionales):
    with closing(load_workbook(archivo, read_only=True, data_only=True)) as libro:
        if hoja not in libro.sheetnames:
            raise CommandError(f"Falta la hoja {hoja}.")
        datos = iter(libro[hoja].values)
        cabecera = next(datos, ())
        requeridas = {"N°", "ZONA", "ETC", "MUNICIPIO", "CLEI", "NOMBRE 1", "NOMBRE 2",
                      "APELLIDO 1", "APELLIDO 2", "DOCUMENTO", *adicionales}
        if not requeridas.issubset(cabecera):
            raise CommandError(f"Faltan columnas en {hoja}.")
        indices = {campo: cabecera.index(campo) for campo in requeridas}
        for valores in datos:
            if any(valor is not None for valor in valores):
                yield {campo: valores[i] for campo, i in indices.items()}


class DatosCorte(NamedTuple):
    numero_en_corte: int
    territorio: Registro
    punto_focal: str
    ie_sede_origen: str


def conciliar(original, actualizado):
    indice = defaultdict(list)
    originales_habilitados = set()
    aprobados_cesar = set()
    for fila in filas(original, HOJA, ["RESULTADO DEL CRUCE"]):
        numero = fila["N°"]
        estado = fila["RESULTADO DEL CRUCE"]
        indice[clave_persona(fila)].append((numero, fila["CLEI"]))
        if estado == HABILITADO:
            originales_habilitados.add(numero)
        elif (estado == "Ya matriculado en SIMAT 2026" and fila["CLEI"] == "CLEI 1"
              and fila["ZONA"] == 1 and normalizar(fila["ETC"]) == "cesar"):
            aprobados_cesar.add(numero)

    registros = {}
    numeros_corte = set()
    for fila in filas(actualizado, HOJA_CORTE, ["PUNTO FOCAL", "IE / SEDE"]):
        num = fila["N°"]
        posibles = indice.get(clave_persona(fila), [])
        if len(posibles) != 1 or type(num) is not int or num < 1 or num in numeros_corte:
            raise CommandError(f"Revisar correspondencia o numeración en el N° {num} del corte.")
        numero_original, clei_original = posibles[0]
        clei = fila["CLEI"]
        if numero_original in originales_habilitados:
            valido = clei in CODIGOS_CLEI and clei == clei_original
        else:
            valido = numero_original in aprobados_cesar and clei == "CLEI 2"
        if not valido or numero_original in registros:
            raise CommandError(f"El N° {num} no corresponde a una habilitación única aprobada.")
        numeros_corte.add(num)
        municipio = str(fila["MUNICIPIO"] or "").strip()
        punto = str(fila["PUNTO FOCAL"] or "").strip()
        registros[numero_original] = DatosCorte(
            num, Registro(fila["ZONA"], fila["ETC"].strip(),
                          "" if normalizar(municipio) == "sin municipio" else municipio,
                          CODIGOS_CLEI[clei]),
            "" if normalizar(punto) == "por asignar" else punto,
            str(fila["IE / SEDE"] or "").strip(),
        )
    if (len(originales_habilitados) != 872 or not originales_habilitados <= registros.keys()
            or len(registros) != 1050):
        raise CommandError("El corte debe conciliar los 872 habilitados previos y los 178 aprobados de Cesar.")
    return registros, originales_habilitados


@transaction.atomic
def aplicar(registros, originales_habilitados, huella):
    carga = CargaInicialSIMAT.objects.select_for_update().filter(anio=2026, huella_archivo=huella).first()
    if carga is None:
        raise CommandError("El comparativo debe corresponder a la carga inicial registrada de 2026.")
    existentes = HabilitacionSIMAT.objects.filter(carga=carga)
    numeros = set(existentes.values_list("numero_fuente", flat=True))
    if not originales_habilitados <= numeros or numeros - registros.keys():
        raise CommandError("La base contiene correspondencias distintas a las del corte conciliado.")
    if existentes.filter(fecha_corte__gt=FECHA).exists():
        raise CommandError("Ya existe información territorial de un corte posterior.")
    creados = guardar({n: dato.territorio for n, dato in registros.items()}, huella)
    cambios = []
    municipios = Municipio.objects.indice_territorial()
    campos = ("zona", "etc", "municipio", "municipio_catalogo_id", "punto_focal",
              "ie_sede_origen", "fecha_corte", "numero_en_corte")
    for vinculo in existentes.select_for_update():
        dato = registros[vinculo.numero_fuente]
        territorio = dato.territorio
        valores = (territorio.zona, territorio.etc, territorio.municipio,
                   municipios.get(clave_municipio(territorio.etc, territorio.municipio)),
                   dato.punto_focal, dato.ie_sede_origen, FECHA, dato.numero_en_corte)
        if any(getattr(vinculo, k) != v for k, v in zip(campos, valores)):
            for campo, valor in zip(campos, valores):
                setattr(vinculo, campo, valor)
            cambios.append(vinculo)
    HabilitacionSIMAT.objects.bulk_update(cambios, campos, batch_size=100)
    return creados, len(cambios)


class Command(BaseCommand):
    help = "Concilia el corte territorial del 23/11/2026 con el comparativo SIMAT original."

    def add_arguments(self, parser):
        parser.add_argument("comparativo", type=Path)
        parser.add_argument("corte", type=Path)
        parser.add_argument("--simular", action="store_true", help="Conciliar los archivos sin escribir.")

    def handle(self, *args, **opciones):
        with opciones["comparativo"].open("rb") as original, opciones["corte"].open("rb") as corte:
            huella = file_digest(original, "sha256").hexdigest()
            original.seek(0)
            registros, anteriores = conciliar(original, corte)
        self.stdout.write(f"Conciliados: {len(anteriores)} previos y {len(registros) - len(anteriores)} de Cesar.")
        if not opciones["simular"]:
            creados, cambios = aplicar(registros, anteriores, huella)
            self.stdout.write(f"Estudiantes creados: {creados}. Registros territoriales actualizados: {cambios}.")
