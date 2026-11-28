"""Correspondencias territoriales usadas por los archivos del proyecto desde 2026."""

from unicodedata import combining, normalize


def clave_municipio(territorio, municipio):
    def normalizar(texto):
        letras = normalize("NFD", texto.casefold())
        return " ".join("".join(c for c in letras if not combining(c)).split())

    return normalizar(territorio), normalizar(municipio)


def indice_municipal(filas):
    """Indexa por departamento y nombre, con las variantes del corte de 2026."""
    variantes = {
        "20443": [("Cesar", "Manaure")],
        "50370": [("Meta", "La Uribe")],
        "52835": [
            ("Nariño", "Tumaco"), ("Tumaco", "Tumaco"), ("Tumaco", "San Andrés de Tumaco"),
        ],
    }
    indice = {}
    for departamento, nombre, codigo in filas:
        for territorio, lugar in [(departamento, nombre), *variantes.get(codigo, [])]:
            clave = clave_municipio(territorio, lugar)
            if indice.setdefault(clave, codigo) != codigo:
                raise ValueError(f"Correspondencia municipal ambigua: {territorio}, {lugar}")
    return indice
