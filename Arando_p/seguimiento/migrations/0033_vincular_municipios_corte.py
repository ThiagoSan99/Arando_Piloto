from django.db import migrations

from seguimiento.municipios import clave_municipio, indice_municipal


# DIVIPOLA, municipios presentes en el corte del 23/11/2026.
# https://www.datos.gov.co/d/gdxc-w37w
MUNICIPIOS = {
    "Antioquia": [("05045", "Apartadó"), ("05234", "Dabeiba"), ("05480", "Mutatá")],
    "Cauca": [("19110", "Buenos Aires"), ("19532", "Patía"), ("19807", "Timbío")],
    "Cesar": [("20060", "Bosconia"), ("20443", "Manaure Balcón del Cesar"), ("20621", "La Paz")],
    "Chocó": [("27425", "Medio Atrato")],
    "La Guajira": [("44279", "Fonseca"), ("44650", "San Juan del Cesar")],
    "Meta": [("50006", "Acacías"), ("50370", "Uribe"), ("50683", "San Juan de Arama")],
    "Nariño": [("52227", "Cumbal"), ("52612", "Ricaurte"), ("52835", "San Andrés de Tumaco")],
    "Norte de Santander": [("54250", "El Tarra"), ("54810", "Tibú")],
    "Tolima": [("73168", "Chaparral"), ("73236", "Dolores"), ("73616", "Rioblanco")],
    "Guaviare": [("95001", "San José del Guaviare")],
}


def vincular_municipios(apps, schema_editor):
    db = schema_editor.connection.alias
    departamentos = apps.get_model("seguimiento", "Departamento").objects.using(db)
    municipios = apps.get_model("seguimiento", "Municipio").objects.using(db)
    for nombre, localidades in MUNICIPIOS.items():
        codigo = localidades[0][0][:2]
        depto = departamentos.filter(codigo_dane=codigo).first()
        if depto is None:
            depto, _ = departamentos.get_or_create(nombre__iexact=nombre, defaults={"nombre": nombre})
            if depto.codigo_dane and depto.codigo_dane != codigo:
                raise ValueError(f"Código departamental incompatible para {nombre}.")
            departamentos.filter(pk=depto.pk).update(codigo_dane=codigo)
        for cod, lugar in localidades:
            municipio, _ = municipios.get_or_create(
                codigo_dane=cod, defaults={"nombre": lugar, "departamento_id": depto.pk}
            )
            if municipio.departamento_id != depto.pk:
                raise ValueError(f"Departamento incompatible para el municipio {cod}.")

    indice = indice_municipal(municipios.values_list("departamento__nombre", "nombre", "codigo_dane"))
    for modelo, campo in [("HabilitacionSIMAT", "etc"), ("Institucion", "zona__departamento__nombre")]:
        registros = apps.get_model("seguimiento", modelo).objects.using(db).filter(municipio_catalogo_id=None)
        pares = list(registros.exclude(municipio="").order_by().values_list(campo, "municipio").distinct())
        for territorio, nombre in pares:
            codigo = indice.get(clave_municipio(territorio, nombre))
            if codigo:
                registros.filter(**{campo: territorio, "municipio": nombre}).update(municipio_catalogo_id=codigo)


class Migration(migrations.Migration):
    dependencies = [("seguimiento", "0032_catalogo_municipal")]
    operations = [migrations.RunPython(vincular_municipios, migrations.RunPython.noop)]
