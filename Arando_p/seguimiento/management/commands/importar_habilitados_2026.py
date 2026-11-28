from collections import Counter
from contextlib import closing
from hashlib import file_digest
from pathlib import Path
from typing import NamedTuple
from zipfile import BadZipFile

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from openpyxl import load_workbook
from openpyxl.utils.exceptions import InvalidFileException

from seguimiento.models import CargaInicialSIMAT, CLEI, Estudiante, HabilitacionSIMAT, Municipio
from seguimiento.municipios import clave_municipio


HOJA = "Base enviada y cruce"
COLUMNAS = ("N°", "ZONA", "ETC", "MUNICIPIO", "CLEI", "RESULTADO DEL CRUCE")
HABILITADO = "Habilitado (CLEI 2 a 6)"
EXCLUIDOS = {
    "Ya matriculado en SIMAT 2026", "Sin matrícula, pero CLEI 1",
    "Retirado en SIMAT 2026", "Sin cruce",
}
CODIGOS_CLEI = {
    "CLEI 2": "II", "CLEI 3": "III", "CLEI 4": "IV", "CLEI 5": "V",
    "CLEI 6": "VI", "Sin CLEI definido": None,
}


class Registro(NamedTuple):
    zona: int
    etc: str
    municipio: str
    clei: str | None


def leer_habilitados(archivo):
    registros = {}
    numeros = set()
    estados = Counter()
    with closing(load_workbook(archivo, read_only=True, data_only=True)) as libro:
        if HOJA not in libro.sheetnames:
            raise CommandError(f"Falta la hoja {HOJA}.")
        filas = libro[HOJA].iter_rows(max_col=len(COLUMNAS), values_only=True)
        if next(filas, ()) != COLUMNAS:
            raise CommandError("Las seis primeras columnas no coinciden con la base de 2026.")
        for fila, valores in enumerate(filas, start=2):
            if all(valor is None for valor in valores):
                continue
            numero, zona, etc, municipio, ciclo, estado = valores
            if type(numero) is not int or numero < 1 or numero in numeros:
                raise CommandError(f"Fila {fila}: N° inválido o repetido.")
            numeros.add(numero)
            estados[estado] += 1
            if estado in EXCLUIDOS:
                continue
            if estado != HABILITADO or ciclo not in CODIGOS_CLEI:
                raise CommandError(f"Fila {fila}: revisar el resultado del cruce o el CLEI.")
            if zona not in (1, 2, 3, 4) or not isinstance(etc, str) or not etc.strip():
                raise CommandError(f"Fila {fila}: revisar zona y ETC.")
            municipio = "" if municipio in (None, "(sin municipio)") else municipio.strip()
            registros[numero] = Registro(zona, etc.strip(), municipio, CODIGOS_CLEI[ciclo])
    if not registros:
        raise CommandError("El archivo no contiene registros habilitados.")
    return registros, estados


@transaction.atomic
def guardar(registros, huella):
    carga, _ = CargaInicialSIMAT.objects.select_for_update().get_or_create(
        anio=2026, defaults={"huella_archivo": huella}
    )
    if carga.huella_archivo != huella:
        raise CommandError(
            "La carga inicial ya corresponde a otro archivo. Para una actualización, "
            "concilie los cambios por código E antes de incorporar registros."
        )
    vinculados = set(HabilitacionSIMAT.objects.filter(carga=carga)
                     .values_list("numero_fuente", flat=True))
    nuevos = sorted(registros.keys() - vinculados)
    if not nuevos:
        return 0
    ultimo = Estudiante.objects.filter(codigo__regex=r"^E[0-9]{5}$").order_by(
        "-codigo"
    ).values_list("codigo", flat=True).first()
    inicio = int(ultimo[1:]) + 1 if ultimo else 1
    if inicio + len(nuevos) - 1 > 99999:
        raise CommandError("Se agotó el rango E de cinco dígitos.")
    ciclos = {}
    for codigo in sorted({registros[n].clei for n in nuevos} - {None}):
        ciclos[codigo], _ = CLEI.objects.get_or_create(
            codigo=codigo, defaults={"nombre": f"CLEI {codigo}"}
        )
    estudiantes = Estudiante.objects.bulk_create([
        Estudiante(codigo=f"E{indice:05d}", estado=Estudiante.Estado.HABILITADO,
                   clei=ciclos.get(registros[numero].clei))
        for indice, numero in enumerate(nuevos, inicio)
    ])
    municipios = Municipio.objects.indice_territorial()
    HabilitacionSIMAT.objects.bulk_create([
        HabilitacionSIMAT(carga=carga, numero_fuente=numero, estudiante=estudiante,
                          zona=registros[numero].zona, etc=registros[numero].etc,
                          municipio=registros[numero].municipio,
                          municipio_catalogo_id=municipios.get(clave_municipio(registros[numero].etc,
                                                                             registros[numero].municipio)))
        for numero, estudiante in zip(nuevos, estudiantes, strict=True)
    ])
    return len(nuevos)


class Command(BaseCommand):
    help = "Carga inicial de estudiantes habilitados en el cruce SIMAT de 2026."

    def add_arguments(self, parser):
        parser.add_argument("archivo", type=Path)
        parser.add_argument("--simular", action="store_true", help="Solo validar y contar el Excel.")

    def handle(self, *args, **opciones):
        try:
            with opciones["archivo"].open("rb") as archivo:
                huella = file_digest(archivo, "sha256").hexdigest()
                archivo.seek(0)
                registros, estados = leer_habilitados(archivo)
        except (OSError, BadZipFile, InvalidFileException) as error:
            raise CommandError("No se pudo abrir el archivo XLSX.") from error
        self.stdout.write(f"Filas: {estados.total()}. Habilitados: {len(registros)}. "
                          f"Sin CLEI definido: {sum(r.clei is None for r in registros.values())}.")
        if not opciones["simular"]:
            creados = guardar(registros, huella)
            self.stdout.write(f"Creados: {creados}. Ya registrados: {len(registros) - creados}.")
