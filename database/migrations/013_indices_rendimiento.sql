BEGIN;

SET LOCAL ROLE pes_owner;

-- ÍNDICES DE RENDIMIENTO
-- PostgreSQL no crea índices automáticamente para las llaves foráneas.
-- Estas columnas se usan para filtrar, unir y ordenar en el inventario,
-- los historiales, los mantenimientos, las incidencias y el dashboard.

-- INVENTARIO
CREATE INDEX IF NOT EXISTS equipo_laboratorio_idx
  ON public.equipo (id_laboratorio);
CREATE INDEX IF NOT EXISTS equipo_estado_idx
  ON public.equipo (id_estado);
CREATE INDEX IF NOT EXISTS equipo_categoria_idx
  ON public.equipo (id_categoria);
CREATE INDEX IF NOT EXISTS laboratorio_sede_idx
  ON public.laboratorio (id_sede);
CREATE INDEX IF NOT EXISTS usuario_sede_sede_idx
  ON public.usuario_sede (id_sede);
CREATE INDEX IF NOT EXISTS usuario_rol_idx
  ON public.usuario (id_rol);

-- HISTORIALES Y MANTENIMIENTOS
CREATE INDEX IF NOT EXISTS historial_estado_equipo_idx
  ON public.historial_estado (id_equipo, fecha DESC);
CREATE INDEX IF NOT EXISTS historial_ubicacion_equipo_idx
  ON public.historial_ubicacion (id_equipo, fecha DESC);
CREATE INDEX IF NOT EXISTS historial_cambio_equipo_idx
  ON public.historial_cambio (id_equipo, fecha DESC);
CREATE INDEX IF NOT EXISTS bitacora_mantenimiento_equipo_idx
  ON public.bitacora_mantenimiento (id_equipo, fecha_mantenimiento DESC);
CREATE INDEX IF NOT EXISTS evidencia_fotografica_bitacora_idx
  ON public.evidencia_fotografica (id_bitacora);
CREATE INDEX IF NOT EXISTS incidencia_reporte_equipo_idx
  ON public.incidencia_reporte (id_equipo, fecha_reporte DESC);

COMMIT;
