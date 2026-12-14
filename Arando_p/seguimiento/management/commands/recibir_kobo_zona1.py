import os
import re
from collections import Counter

from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError
from requests import RequestException

from seguimiento.kobo_client import KoboClient
from seguimiento.kobo_zona1 import recibir_zona1


class Command(BaseCommand):
    help = "Consulta las respuestas del piloto de Zona 1 y valida las marcas de cada aula."

    def add_arguments(self, parser):
        parser.add_argument("--simular", action="store_true", help="Valida las respuestas sin guardarlas.")

    def handle(self, *args, **options):
        uid = os.getenv("KOBO_ZONA1_UID", "").strip()
        if not re.fullmatch(r"[a-zA-Z0-9_-]{1,100}", uid):
            raise CommandError("Configure KOBO_ZONA1_UID en .env con el UID del proyecto de Kobo.")
        totales = Counter()
        try:
            for numero, registro in enumerate(KoboClient(uid).iterar_respuestas(), start=1):
                try:
                    estado = recibir_zona1(registro, uid, simular=options["simular"])
                    totales[estado] += 1
                except ValidationError as error:
                    totales["rechazado"] += 1
                    envio = registro.get("_id") if isinstance(registro, dict) else None
                    referencia = f"Envío {envio}" if str(envio).isascii() and str(envio).isdigit() else f"Respuesta {numero}"
                    self.stderr.write(f"{referencia}: {' '.join(error.messages)}")
        except (RequestException, ValueError) as error:
            status = getattr(getattr(error, "response", None), "status_code", None)
            motivo = f"HTTP {status}" if status else type(error).__name__
            raise CommandError(f"No se completó la consulta a Kobo ({motivo}). Revise el UID, KOBO_API_TOKEN y la conexión.") from error
        self.stdout.write(f"Zona 1 · {uid} · Validados en simulación: {totales['valido']} · "
                          f"Guardados: {totales['creado']} · Ya recibidos: {totales['existente']} · "
                          f"Rechazados: {totales['rechazado']}")
        if totales["rechazado"]:
            raise CommandError("Revise los envíos rechazados.")
