-- Módulo Materiales para cursos: historial de configuración e índices de permisos.
-- Ejecutar después de 014_materiales_cursos.sql, con la misma cuenta (neondb_owner o SET ROLE pes_owner).
-- No modifica datos existentes y se puede ejecutar más de una vez.
BEGIN;

SET LOCAL ROLE pes_owner;

-- HISTORIAL DE CONFIGURACIÓN
-- Registra quién abrió o cerró períodos, cambió carreras y asignó o quitó accesos.
CREATE TABLE IF NOT EXISTS public.materiales_configuracion_historial (
    id_evento integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_usuario integer NOT NULL REFERENCES public.usuario(id_usuario),
    entidad varchar(10) NOT NULL CHECK (entidad IN ('periodo', 'carrera', 'acceso')),
    accion varchar(12) NOT NULL CHECK (accion IN ('crear', 'actualizar', 'abrir', 'cerrar', 'quitar')),
    referencia varchar(120) NOT NULL,
    detalle jsonb,
    creado_en timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_materiales_config_historial_fecha
    ON public.materiales_configuracion_historial (creado_en DESC, id_evento DESC);

-- ÍNDICES DE PERMISOS
-- Las consultas de acceso filtran por carrera y sede, y las llaves foráneas no se indexan solas.
CREATE INDEX IF NOT EXISTS idx_materiales_acceso_carrera_sede
    ON public.materiales_acceso (codigo_carrera, id_sede);
CREATE INDEX IF NOT EXISTS idx_materiales_acceso_sede
    ON public.materiales_acceso (id_sede);
CREATE INDEX IF NOT EXISTS idx_materiales_solicitud_carrera
    ON public.materiales_solicitud (codigo_carrera);
CREATE INDEX IF NOT EXISTS idx_materiales_solicitud_sede
    ON public.materiales_solicitud (id_sede);

-- Mínimo privilegio: solo se agrega y se consulta, nunca se modifica ni se borra.
GRANT SELECT, INSERT ON public.materiales_configuracion_historial TO pes_runtime;
GRANT USAGE ON SEQUENCE public.materiales_configuracion_historial_id_evento_seq TO pes_runtime;

COMMIT;
