-- Módulo Materiales para cursos. Ampliación posterior a la PES.
-- Ejecutar en una rama de BD de pruebas como neondb_owner (o rol con SET ROLE pes_owner).
-- Requiere el esquema PES y los roles pes_owner / pes_runtime ya instalados.
-- No modifica tablas ni datos del inventario existente.
BEGIN;
SET LOCAL ROLE pes_owner;

CREATE TABLE IF NOT EXISTS public.materiales_carrera (
    codigo varchar(12) PRIMARY KEY,
    nombre varchar(150) NOT NULL UNIQUE,
    activo boolean NOT NULL DEFAULT true,
    CHECK (btrim(codigo) <> '' AND btrim(nombre) <> '')
);

CREATE TABLE IF NOT EXISTS public.materiales_periodo (
    id_periodo integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    anio smallint NOT NULL CHECK (anio BETWEEN 2000 AND 2100),
    cuatrimestre smallint NOT NULL CHECK (cuatrimestre BETWEEN 1 AND 3),
    abierto boolean NOT NULL DEFAULT false,
    creado_en timestamptz NOT NULL DEFAULT now(),
    UNIQUE (anio, cuatrimestre)
);

-- Permisos independientes del inventario. Cada asignación es explícita por carrera y sede.
CREATE TABLE IF NOT EXISTS public.materiales_acceso (
    id_usuario integer NOT NULL REFERENCES public.usuario(id_usuario) ON DELETE CASCADE,
    codigo_carrera varchar(12) NOT NULL REFERENCES public.materiales_carrera(codigo),
    id_sede integer NOT NULL REFERENCES public.sede(id_sede),
    puede_solicitar boolean NOT NULL DEFAULT false,
    puede_revisar boolean NOT NULL DEFAULT false,
    PRIMARY KEY (id_usuario, codigo_carrera, id_sede),
    CHECK (puede_solicitar OR puede_revisar)
);

CREATE TABLE IF NOT EXISTS public.materiales_solicitud (
    id_solicitud integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_usuario integer NOT NULL REFERENCES public.usuario(id_usuario),
    nombre_solicitante varchar(150) NOT NULL CHECK (btrim(nombre_solicitante) <> ''),
    codigo_carrera varchar(12) NOT NULL REFERENCES public.materiales_carrera(codigo),
    id_sede integer NOT NULL REFERENCES public.sede(id_sede),
    id_periodo integer NOT NULL REFERENCES public.materiales_periodo(id_periodo),
    moneda varchar(3) NOT NULL CHECK (moneda IN ('CRC', 'USD')),
    estado varchar(15) NOT NULL DEFAULT 'borrador' CHECK (estado IN
      ('borrador', 'enviada', 'en_revision', 'devuelta', 'aprobada', 'remitida', 'cancelada')),
    version integer NOT NULL DEFAULT 1 CHECK (version > 0),
    creado_en timestamptz NOT NULL DEFAULT now(),
    actualizado_en timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.materiales_detalle (
    id_detalle integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_solicitud integer NOT NULL REFERENCES public.materiales_solicitud(id_solicitud),
    orden integer NOT NULL CHECK (orden BETWEEN 1 AND 100),
    curso varchar(150) NOT NULL CHECK (btrim(curso) <> ''),
    objetivo varchar(2000) NOT NULL CHECK (btrim(objetivo) <> ''),
    nombre_material varchar(255) NOT NULL CHECK (btrim(nombre_material) <> ''),
    unidad_medida varchar(60) NOT NULL CHECK (btrim(unidad_medida) <> ''),
    cantidad numeric(10,3) NOT NULL CHECK (cantidad > 0 AND cantidad <= 1000000),
    precio_unitario numeric(12,2) NOT NULL CHECK (precio_unitario >= 0 AND precio_unitario <= 1000000000),
    precio_total numeric(20,2) GENERATED ALWAYS AS (round(cantidad * precio_unitario, 2)) STORED,
    proveedor varchar(200),
    fecha_estimada date,
    enlace varchar(2000),
    observaciones varchar(2000),
    -- Una foto de referencia JPEG optimizada por partida. No se guarda una URL externa como foto.
    imagen bytea CHECK (imagen IS NULL OR octet_length(imagen) BETWEEN 1 AND 524288),
    UNIQUE (id_solicitud, orden)
);

CREATE TABLE IF NOT EXISTS public.materiales_historial (
    id_historial integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_solicitud integer NOT NULL REFERENCES public.materiales_solicitud(id_solicitud),
    id_usuario integer NOT NULL REFERENCES public.usuario(id_usuario),
    accion varchar(20) NOT NULL CHECK (accion IN ('creacion', 'edicion', 'estado')),
    estado_anterior varchar(15),
    estado_nuevo varchar(15) NOT NULL,
    version integer NOT NULL CHECK (version > 0),
    comentario varchar(2000),
    cambios jsonb,
    creado_en timestamptz NOT NULL DEFAULT now(),
    UNIQUE (id_solicitud, version)
);

CREATE INDEX IF NOT EXISTS idx_materiales_solicitud_periodo ON public.materiales_solicitud
    (id_periodo, codigo_carrera, id_sede, moneda, estado);
CREATE INDEX IF NOT EXISTS idx_materiales_solicitud_usuario ON public.materiales_solicitud (id_usuario);
CREATE INDEX IF NOT EXISTS idx_materiales_historial_solicitud ON public.materiales_historial (id_solicitud, version DESC);

-- Catálogo preliminar según la hoja Totales del Excel institucional.
-- Confirmar los códigos de Sistemas y Física Matemática antes del uso institucional.
-- No se importan nombres de solicitantes ni se crean cuentas de usuario.
INSERT INTO public.materiales_carrera (codigo, nombre) VALUES
    ('20014', 'Electromedicina'), ('20002', 'Electrónica'),
    ('20004', 'Mecánica'), ('20003', 'Electromecánica'),
    ('20005', 'Civil'), ('20007', 'Sistemas y TICs'),
    ('20006', 'Industrial'), ('70003', 'Física Matemática')
ON CONFLICT (codigo) DO NOTHING;

-- Se crea el período inicialmente CERRADO; abrirlo explícitamente en la interfaz de pruebas.
INSERT INTO public.materiales_periodo (anio, cuatrimestre, abierto)
VALUES (2027, 1, false) ON CONFLICT (anio, cuatrimestre) DO NOTHING;

-- Mínimo privilegio. Sin DELETE para solicitudes o historial y sin privilegios sobre otras tablas.
GRANT SELECT, INSERT, UPDATE ON public.materiales_carrera, public.materiales_periodo TO pes_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.materiales_acceso TO pes_runtime;
GRANT SELECT, INSERT, UPDATE ON public.materiales_solicitud TO pes_runtime;
GRANT SELECT, INSERT, DELETE ON public.materiales_detalle TO pes_runtime;
GRANT SELECT, INSERT ON public.materiales_historial TO pes_runtime;
GRANT USAGE ON SEQUENCE public.materiales_periodo_id_periodo_seq,
    public.materiales_solicitud_id_solicitud_seq, public.materiales_detalle_id_detalle_seq,
    public.materiales_historial_id_historial_seq TO pes_runtime;
COMMIT;
