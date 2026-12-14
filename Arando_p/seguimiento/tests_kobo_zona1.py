import json
from datetime import date, time
from io import StringIO
from pathlib import Path
from unittest.mock import patch

from django.core.exceptions import ValidationError
from django.core.management import call_command
from django.test import TestCase

from .kobo_zona1 import recibir_zona1
from .models import Asistencia, RecepcionKoboZona1, SesionClase


class RecepcionZona1Tests(TestCase):
    uid = "aPruebaZona1SinDatosReales"

    @classmethod
    def setUpTestData(cls):
        ruta = Path(__file__).parent / "catalogos" / "zona1_piloto.json"
        cls.aulas = json.loads(ruta.read_text(encoding="utf-8"))["aulas"]
        cls.primera = next(iter(cls.aulas))
        cls.segunda = next(
            aula for aula, grupo in cls.aulas.items()
            if aula != cls.primera and grupo["docente"] == cls.aulas[cls.primera]["docente"]
        )

    def envio(self, aula, envio_id=101):
        grupo = self.aulas[aula]
        return {
            "_id": envio_id, "aula": aula, "fecha": "2026-12-07",
            "hora_inicio": "08:03:00.000-05:00", "hora_fin": "09:45:00.000-05:00",
            **{k: grupo[k] for k in ("departamento", "municipio", "punto_focal", "institucion", "docente")},
            **dict.fromkeys(grupo["campos"], "PRESENTE"),
        }

    def test_dos_aulas_del_mismo_docente_conservan_sus_propias_marcas(self):
        for numero, aula in enumerate((self.primera, self.segunda), 1):
            datos = self.envio(aula, numero)
            self.assertEqual(recibir_zona1(datos, self.uid), "creado")
            entrada = RecepcionKoboZona1.objects.get(formulario_uid=self.uid, envio_id=numero)
            self.assertEqual(entrada.contexto["aula"], aula)
            self.assertEqual(entrada.fecha, date(2026, 12, 7))
            self.assertEqual((entrada.hora_inicio, entrada.hora_fin), (time(8, 3), time(9, 45)))
            self.assertEqual(entrada.marcas, dict.fromkeys(self.aulas[aula]["campos"], "PRESENTE"))
            self.assertEqual(entrada.sesion.asistencias.count(), 2)
        self.assertEqual(SesionClase.objects.count(), 2)
        self.assertEqual(Asistencia.objects.count(), 4)

    def test_rechaza_marcas_ajenas_pero_admite_preguntas_inactivas_vacias(self):
        envio = self.envio(self.primera)
        ajeno = self.aulas[self.segunda]["campos"][0]
        with self.assertRaises(ValidationError):
            recibir_zona1({**envio, ajeno: "AUSENTE"}, self.uid)
        self.assertFalse(RecepcionKoboZona1.objects.exists())
        self.assertEqual(recibir_zona1({**envio, ajeno: ""}, self.uid), "creado")
        self.assertNotIn(ajeno, RecepcionKoboZona1.objects.get().marcas)

    def test_reintento_identico_y_conflicto_por_reedicion(self):
        envio = self.envio(self.primera)
        self.assertEqual(recibir_zona1(envio, self.uid), "creado")
        self.assertEqual(recibir_zona1(envio, self.uid), "existente")
        self.assertEqual(Asistencia.objects.count(), 2)
        marca = self.aulas[self.primera]["campos"][0]
        with self.assertRaises(ValidationError):
            recibir_zona1({**envio, marca: "AUSENTE"}, self.uid)
        self.assertEqual(RecepcionKoboZona1.objects.get().marcas[marca], "PRESENTE")

    def test_simulacion_valida_todos_los_campos_sin_persistir(self):
        envio = self.envio(self.primera)
        marca = self.aulas[self.primera]["campos"][0]
        for cambios in ({"docente": "otro"}, {"fecha": "2026-02-30"},
                        {"hora_fin": "08:03"}, {marca: "PENDIENTE"}, {marca: ""}):
            with self.subTest(cambios=cambios), self.assertRaises(ValidationError):
                recibir_zona1({**envio, **cambios}, self.uid, simular=True)
        self.assertEqual(recibir_zona1(envio, self.uid, simular=True), "valido")
        self.assertFalse(RecepcionKoboZona1.objects.exists())

    @patch("seguimiento.management.commands.recibir_kobo_zona1.KoboClient")
    def test_comando_simula_e_importa_desde_el_uid_zonal(self, cliente):
        cliente.return_value.iterar_respuestas.return_value = [self.envio(self.segunda)]
        with patch.dict("os.environ", {"KOBO_ZONA1_UID": self.uid}):
            call_command("recibir_kobo_zona1", "--simular", stdout=StringIO())
            self.assertFalse(RecepcionKoboZona1.objects.exists())
            call_command("recibir_kobo_zona1", stdout=StringIO())
        self.assertEqual(RecepcionKoboZona1.objects.get().formulario_uid, self.uid)
        self.assertEqual(cliente.return_value.iterar_respuestas.call_count, 2)
