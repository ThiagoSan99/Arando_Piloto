from django.contrib import admin

from .models import (
    Alerta, AsignacionDocenteCLEI, Asistencia, Aula, CampoAsistenciaKobo,
    CasoAlerta, CLEI, Departamento, Docente, Estudiante, FormularioKobo,
    HabilitacionSIMAT, Horario, Institucion, IntentoNotificacionAusencia,
    MatriculaCLEI, Municipio, NotificacionAusencia, Proyecto,
    RevalidacionAsistencia, Seguimiento, SesionClase, Zona,
)


class ConsultaAdmin(admin.ModelAdmin):
    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(Estudiante)
class EstudianteAdmin(ConsultaAdmin):
    list_display = ("codigo", "estado", "clei", "aula")
    list_filter = ("estado", "clei")
    search_fields = ("codigo",)
    list_select_related = ("clei", "aula__institucion")


@admin.register(Departamento)
class DepartamentoAdmin(ConsultaAdmin):
    list_display = ("nombre", "codigo_dane")
    search_fields = ("nombre", "codigo_dane")


@admin.register(Zona)
class ZonaAdmin(ConsultaAdmin):
    list_display = ("nombre", "proyecto", "departamento", "activa")
    list_select_related = ("proyecto", "departamento")


@admin.register(Institucion)
class InstitucionAdmin(ConsultaAdmin):
    list_display = ("nombre", "zona", "municipio_catalogo", "activa")
    search_fields = ("nombre", "codigo_dane", "municipio")
    list_select_related = ("zona__departamento", "municipio_catalogo__departamento")


@admin.register(Aula)
class AulaAdmin(ConsultaAdmin):
    list_display = ("nombre", "institucion", "activa")
    list_select_related = ("institucion__zona",)


@admin.register(Docente)
class DocenteAdmin(ConsultaAdmin):
    list_display = ("codigo", "institucion", "activo")
    fields = list_display
    search_fields = ("codigo",)
    list_select_related = ("institucion__zona",)


admin.site.register([
    Proyecto, CLEI, Horario, MatriculaCLEI, AsignacionDocenteCLEI,
    SesionClase, Asistencia, Alerta, CasoAlerta, Seguimiento, RevalidacionAsistencia,
], ConsultaAdmin)


@admin.register(Municipio)
class MunicipioAdmin(admin.ModelAdmin):
    list_display = ("nombre", "departamento", "codigo_dane")
    list_filter = ("departamento",)
    search_fields = ("nombre", "codigo_dane")
    list_select_related = ("departamento",)

    def get_readonly_fields(self, request, obj=None):
        return ("codigo_dane",) if obj else ()


@admin.register(HabilitacionSIMAT)
class HabilitacionSIMATAdmin(ConsultaAdmin):
    list_display = ("codigo_estudiante", "zona", "etc", "municipio_catalogo", "punto_focal", "ie_sede_origen", "clei")
    list_filter = ("zona", "etc", "municipio_catalogo", "estudiante__clei")
    search_fields = ("estudiante__codigo", "municipio", "municipio_catalogo__nombre",
                     "municipio_catalogo__codigo_dane", "punto_focal", "ie_sede_origen")
    list_select_related = ("estudiante__clei", "municipio_catalogo__departamento")

    @admin.display(description="Código", ordering="estudiante__codigo")
    def codigo_estudiante(self, obj):
        return obj.estudiante.codigo

    @admin.display(description="CLEI", ordering="estudiante__clei__codigo")
    def clei(self, obj):
        return obj.estudiante.clei


class CampoAsistenciaKoboInline(admin.TabularInline):
    model = CampoAsistenciaKobo
    raw_id_fields = ("estudiante",)
    extra = 0


@admin.register(FormularioKobo)
class FormularioKoboAdmin(admin.ModelAdmin):
    list_display = ("formulario_uid", "docente", "aula", "clei", "formato", "activo")
    inlines = (CampoAsistenciaKoboInline,)
    list_filter = ("activo",)
    search_fields = ("formulario_uid", "docente__codigo", "aula__codigo_kobo")
    raw_id_fields = ("docente", "aula", "clei")
    readonly_fields = ("fecha_creacion", "fecha_actualizacion")
    list_select_related = ("docente", "aula__institucion", "clei")


class IntentoNotificacionInline(admin.TabularInline):
    model = IntentoNotificacionAusencia
    extra = 0
    can_delete = False
    readonly_fields = ("numero", "estado", "fase", "tipo_error", "codigo_smtp", "fecha_inicio", "fecha_fin")

    def has_add_permission(self, request, obj=None):
        return False


@admin.register(NotificacionAusencia)
class NotificacionAusenciaAdmin(ConsultaAdmin):
    list_display = ("id", "asistencia_referencia", "destinatario", "estado", "intentos", "fecha_envio")
    list_filter = ("estado", "origen")
    inlines = (IntentoNotificacionInline,)
    readonly_fields = tuple(campo.name for campo in NotificacionAusencia._meta.fields)
