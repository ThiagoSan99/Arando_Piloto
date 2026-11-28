from io import BytesIO

from django.core.management.base import CommandError
from django.test import TestCase
from openpyxl import Workbook

from seguimiento.management.commands.actualizar_corte_20261123 import aplicar, DatosCorte
from seguimiento.management.commands.importar_habilitados_2026 import (
    COLUMNAS, HABILITADO, HOJA, Registro, guardar, leer_habilitados,
)
from seguimiento.models import Estudiante, HabilitacionSIMAT, MatriculaCLEI
from seguimiento.serializers import EstudianteSerializer


class ImportacionHabilitadosTests(TestCase):
    def leer(self, filas):
        libro = Workbook()
        hoja = libro.active
        hoja.title = HOJA
        hoja.append(COLUMNAS)
        for fila in filas:
            hoja.append(fila)
        archivo = BytesIO()
        libro.save(archivo)
        archivo.seek(0)
        return leer_habilitados(archivo)[0]

    def test_carga_repetible_sin_asignaciones_ni_colisiones(self):
        Estudiante.objects.create(codigo="E00001", estado=Estudiante.Estado.HABILITADO)
        registros = self.leer([
            (9, 2, "ETC", "(sin municipio)", "Sin CLEI definido", HABILITADO),
            (3, 2, "ETC", "Municipio", "CLEI 2", HABILITADO),
            (5, 2, "ETC", "Municipio", "CLEI 3", "Ya matriculado en SIMAT 2026"),
        ])
        self.assertEqual(guardar(registros, "a" * 64), 2)
        self.assertEqual(guardar(registros, "a" * 64), 0)
        with self.assertRaises(CommandError):
            guardar(registros, "b" * 64)
        self.assertEqual(HabilitacionSIMAT.objects.count(), 2)
        definido = Estudiante.objects.get(codigo="E00002")
        self.assertEqual(definido.habilitacion_simat.numero_fuente, 3)
        self.assertEqual(definido.clei.codigo, "II")
        pendiente = Estudiante.objects.get(codigo="E00003")
        self.assertEqual(pendiente.habilitacion_simat.municipio, "")
        datos = EstudianteSerializer(pendiente).data
        self.assertIsNone(datos["clei_codigo"])
        self.assertIsNone(datos["aula_nombre"])
        self.assertFalse(MatriculaCLEI.objects.exists())

    def test_resultado_inesperado_o_numero_repetido(self):
        fila = (1, 4, "ETC", "Municipio", "CLEI 4", HABILITADO)
        for filas in ([fila, fila], [(*fila[:-1], "Pendiente")]):
            with self.subTest(filas=filas), self.assertRaises(CommandError):
                self.leer(filas)

    def test_corte_conserva_identidad_y_registra_solo_procedencia(self):
        territorio = Registro(1, "Cesar", "La Paz", "II")
        guardar({17: territorio}, "a" * 64)
        anterior = Estudiante.objects.get()
        datos = {
            17: DatosCorte(2, territorio, "Punto de prueba", ""),
            23: DatosCorte(1, territorio, "", "IE de origen"),
        }
        self.assertEqual(aplicar(datos, {17}, "a" * 64), (1, 2))
        self.assertEqual(aplicar(datos, {17}, "a" * 64), (0, 0))
        previo = HabilitacionSIMAT.objects.get(numero_en_corte=2)
        self.assertEqual(previo.estudiante_id, anterior.pk)
        self.assertEqual(previo.estudiante.codigo, anterior.codigo)
        self.assertEqual(previo.punto_focal, "Punto de prueba")
        self.assertEqual(previo.municipio_catalogo_id, "20621")
        nuevo = HabilitacionSIMAT.objects.get(numero_en_corte=1)
        self.assertEqual(nuevo.ie_sede_origen, "IE de origen")
        self.assertEqual(nuevo.estudiante.codigo, "E00002")
        self.assertIsNone(nuevo.estudiante.aula_id)
        self.assertFalse(MatriculaCLEI.objects.exists())

    def test_municipios_se_resuelven_por_territorio_y_conservan_el_texto(self):
        guardar({
            1: Registro(3, "Tumaco", "Tumaco", "II"),
            2: Registro(1, "Cesar", "Manaure", "II"),
            3: Registro(2, "Meta", "La Uribe", None),
            4: Registro(1, "Chocó", "", None),
            5: Registro(1, "La Guajira", "Manaure", None),
        }, "a" * 64)
        vinculos = HabilitacionSIMAT.objects.order_by("numero_fuente")
        self.assertEqual(list(vinculos.values_list("municipio_catalogo_id", flat=True)),
                         ["52835", "20443", "50370", None, None])
        tumaco = vinculos.first()
        self.assertEqual(tumaco.municipio_catalogo.departamento.nombre, "Nariño")
        self.assertEqual((tumaco.etc, tumaco.municipio), ("Tumaco", "Tumaco"))
