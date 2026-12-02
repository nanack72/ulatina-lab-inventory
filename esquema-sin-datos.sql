--
-- PostgreSQL database dump
--

\restrict 0XRlwpaPiPj8ZifleQ0ieXhX91fTHHinufaPRIrc0usmojZsazZW1KbUEa1DaZF

-- Dumped from database version 18.7 (3190d2f)
-- Dumped by pg_dump version 18.6

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: limpiar_tokens_recuperacion(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.limpiar_tokens_recuperacion() RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public', 'pg_temp'
    AS $$
DECLARE
  cantidad integer;
BEGIN
  DELETE FROM public.recuperacion_contrasena
  WHERE expira_en < NOW() - INTERVAL '1 day'
     OR (usado_en IS NOT NULL AND usado_en < NOW() - INTERVAL '1 day');
  GET DIAGNOSTICS cantidad = ROW_COUNT;
  RETURN cantidad;
END;
$$;


--
-- Name: limpiar_tokens_revocados(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.limpiar_tokens_revocados() RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
DECLARE
    cantidad_eliminada INTEGER;
BEGIN
    -- Evitar ejecuciones simultáneas de esta limpieza
    IF NOT pg_try_advisory_xact_lock(78321, 4221) THEN
        RETURN 0;
    END IF;

    -- Eliminar únicamente revocaciones expiradas
    DELETE FROM public.token_revocado
    WHERE expira_en <= NOW();

    GET DIAGNOSTICS cantidad_eliminada = ROW_COUNT;

    RETURN cantidad_eliminada;
END;
$$;


--
-- Name: registrar_historial_cambio(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.registrar_historial_cambio() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_usuario_id INTEGER;
    v_usuario_texto TEXT;
    v_campo TEXT;
    v_anterior JSONB;
    v_nuevo JSONB;
BEGIN
    -- Comparar los datos anteriores y nuevos
    v_anterior := to_jsonb(OLD);
    v_nuevo := to_jsonb(NEW);

    -- Evitar registros si no hay cambios generales
    IF NOT EXISTS (
        SELECT 1
        FROM (
            VALUES
                ('nombre'),
                ('numero_serie'),
                ('placa_institucional'),
                ('marca'),
                ('modelo'),
                ('anio'),
                ('caracteristicas'),
                ('comentarios'),
                ('id_categoria')
        ) AS campos(nombre)
        WHERE v_anterior -> nombre
              IS DISTINCT FROM v_nuevo -> nombre
    ) THEN
        RETURN NEW;
    END IF;

    -- Obtener el usuario responsable
    v_usuario_texto :=
        NULLIF(current_setting('app.usuario_id', true), '');

    IF v_usuario_texto IS NULL THEN
        RAISE EXCEPTION
            'Debe identificarse el usuario que modifica el equipo';
    END IF;

    v_usuario_id := v_usuario_texto::INTEGER;

    -- Registrar individualmente cada campo modificado
    FOR v_campo IN
        SELECT nombre
        FROM (
            VALUES
                ('nombre'),
                ('numero_serie'),
                ('placa_institucional'),
                ('marca'),
                ('modelo'),
                ('anio'),
                ('caracteristicas'),
                ('comentarios'),
                ('id_categoria')
        ) AS campos(nombre)
    LOOP
        IF v_anterior -> v_campo
           IS DISTINCT FROM v_nuevo -> v_campo
        THEN
            INSERT INTO public.historial_cambio (
                id_equipo,
                id_usuario,
                campo_modificado,
                valor_anterior,
                valor_nuevo
            )
            VALUES (
                NEW.id_equipo,
                v_usuario_id,
                v_campo,
                v_anterior ->> v_campo,
                v_nuevo ->> v_campo
            );
        END IF;
    END LOOP;

    RETURN NEW;
END;
$$;


--
-- Name: registrar_historial_estado(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.registrar_historial_estado() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_usuario_id INTEGER;
    v_usuario_texto TEXT;
BEGIN
    -- Evitar registrar estados iguales
    IF TG_OP = 'UPDATE'
       AND OLD.id_estado IS NOT DISTINCT FROM NEW.id_estado
    THEN
        RETURN NEW;
    END IF;

    -- Identificar al usuario responsable
    v_usuario_texto :=
        NULLIF(current_setting('app.usuario_id', true), '');

    IF v_usuario_texto IS NULL THEN
        RAISE EXCEPTION
            'Debe identificarse el usuario que cambia el estado';
    END IF;

    v_usuario_id := v_usuario_texto::INTEGER;

    -- Registrar el estado inicial
    IF TG_OP = 'INSERT' THEN

        INSERT INTO historial_estado (
            id_equipo,
            id_usuario,
            id_estado_anterior,
            id_estado_nuevo,
            motivo
        )
        VALUES (
            NEW.id_equipo,
            v_usuario_id,
            NULL,
            NEW.id_estado,
            'Registro inicial del equipo'
        );

    -- Registrar cambios de estado
    ELSIF TG_OP = 'UPDATE' THEN

        INSERT INTO historial_estado (
            id_equipo,
            id_usuario,
            id_estado_anterior,
            id_estado_nuevo,
            motivo
        )
        VALUES (
            NEW.id_equipo,
            v_usuario_id,
            OLD.id_estado,
            NEW.id_estado,
            'Cambio de estado del equipo'
        );

    END IF;

    RETURN NEW;
END;
$$;


--
-- Name: registrar_historial_ubicacion(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.registrar_historial_ubicacion() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_usuario_id INTEGER;
    v_usuario_texto TEXT;
BEGIN
    -- No registrar cambios ajenos a la ubicación.
    IF TG_OP = 'UPDATE' THEN
        IF OLD.id_laboratorio IS NOT DISTINCT FROM NEW.id_laboratorio
           AND OLD.ubicacion_detalle IS NOT DISTINCT FROM NEW.ubicacion_detalle
        THEN
            RETURN NEW;
        END IF;
    END IF;

    -- Obtener el usuario responsable.
    v_usuario_texto :=
        NULLIF(current_setting('app.usuario_id', true), '');

    IF v_usuario_texto IS NULL THEN
        RAISE EXCEPTION
            'Debe identificarse el usuario que realiza el movimiento';
    END IF;

    v_usuario_id := v_usuario_texto::INTEGER;

    -- Registrar la ubicación inicial.
    IF TG_OP = 'INSERT' THEN

        INSERT INTO historial_ubicacion (
            id_equipo,
            id_laboratorio_origen,
            id_laboratorio_destino,
            id_usuario,
            ubicacion_detalle_anterior,
            ubicacion_detalle_nueva
        )
        VALUES (
            NEW.id_equipo,
            NULL,
            NEW.id_laboratorio,
            v_usuario_id,
            NULL,
            NEW.ubicacion_detalle
        );

    -- Registrar cambios posteriores.
    ELSIF TG_OP = 'UPDATE' THEN

        INSERT INTO historial_ubicacion (
            id_equipo,
            id_laboratorio_origen,
            id_laboratorio_destino,
            id_usuario,
            ubicacion_detalle_anterior,
            ubicacion_detalle_nueva
        )
        VALUES (
            NEW.id_equipo,
            OLD.id_laboratorio,
            NEW.id_laboratorio,
            v_usuario_id,
            OLD.ubicacion_detalle,
            NEW.ubicacion_detalle
        );

    END IF;

    RETURN NEW;
END;
$$;


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: bitacora_mantenimiento; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.bitacora_mantenimiento (
    id_bitacora integer NOT NULL,
    id_equipo integer NOT NULL,
    id_usuario_tecnico integer,
    tipo_mantenimiento character varying(50) NOT NULL,
    motivo_falla character varying(255),
    descripcion_trabajo text,
    horas_invertidas numeric(4,2),
    fecha_mantenimiento timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    estado_mantenimiento character varying(50) NOT NULL,
    CONSTRAINT chk_horas_invertidas CHECK ((horas_invertidas >= (0)::numeric))
);


--
-- Name: bitacora_mantenimiento_id_bitacora_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.bitacora_mantenimiento ALTER COLUMN id_bitacora ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.bitacora_mantenimiento_id_bitacora_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: categoria; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.categoria (
    id_categoria integer NOT NULL,
    nombre character varying(100) NOT NULL,
    descripcion character varying(255),
    anios_revision integer,
    CONSTRAINT categoria_anios_revision_check CHECK (((anios_revision >= 1) AND (anios_revision <= 100)))
);
ALTER TABLE ONLY public.categoria ALTER COLUMN anios_revision SET (pg_attver=78008752);


--
-- Name: categoria_id_categoria_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.categoria ALTER COLUMN id_categoria ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.categoria_id_categoria_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: equipo; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.equipo (
    id_equipo integer NOT NULL,
    id_laboratorio integer NOT NULL,
    id_categoria integer NOT NULL,
    id_estado integer NOT NULL,
    nombre character varying(150) NOT NULL,
    numero_serie character varying(100),
    placa_institucional character varying(100),
    marca character varying(100),
    modelo character varying(100),
    anio integer,
    caracteristicas text,
    comentarios text,
    ubicacion_detalle character varying(255),
    eliminado_en timestamp with time zone,
    eliminado_por integer,
    motivo_eliminacion character varying(500),
    CONSTRAINT chk_equipo_anio CHECK (((anio IS NULL) OR ((anio >= 1900) AND (anio <= 2100)))),
    CONSTRAINT equipo_eliminacion_completa CHECK ((((eliminado_en IS NULL) AND (eliminado_por IS NULL) AND (motivo_eliminacion IS NULL)) OR ((eliminado_en IS NOT NULL) AND (eliminado_por IS NOT NULL) AND (motivo_eliminacion IS NOT NULL) AND ((length(TRIM(BOTH FROM motivo_eliminacion)) >= 5) AND (length(TRIM(BOTH FROM motivo_eliminacion)) <= 500)))))
);
ALTER TABLE ONLY public.equipo ALTER COLUMN eliminado_en SET (pg_attver=77034768);
ALTER TABLE ONLY public.equipo ALTER COLUMN eliminado_por SET (pg_attver=77035224);
ALTER TABLE ONLY public.equipo ALTER COLUMN motivo_eliminacion SET (pg_attver=77035680);


--
-- Name: equipo_id_equipo_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.equipo ALTER COLUMN id_equipo ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.equipo_id_equipo_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: estado; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.estado (
    id_estado integer NOT NULL,
    nombre character varying(100) NOT NULL,
    descripcion character varying(255),
    requiere_revision boolean DEFAULT false NOT NULL
);
ALTER TABLE ONLY public.estado ALTER COLUMN requiere_revision SET (pg_attver=78011440);


--
-- Name: estado_id_estado_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.estado ALTER COLUMN id_estado ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.estado_id_estado_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: evidencia_fotografica; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.evidencia_fotografica (
    id_evidencia integer NOT NULL,
    id_bitacora integer NOT NULL,
    tipo_evidencia character varying(50),
    url_foto character varying(500) NOT NULL,
    descripcion text,
    fecha_subida timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    mime character varying(30),
    datos bytea,
    CONSTRAINT evidencia_fotografica_binario_valido CHECK ((((datos IS NULL) AND (mime IS NULL)) OR ((datos IS NOT NULL) AND ((mime)::text = ANY ((ARRAY['image/jpeg'::character varying, 'image/png'::character varying, 'image/webp'::character varying])::text[])) AND ((octet_length(datos) >= 1) AND (octet_length(datos) <= 2097152)))))
);
ALTER TABLE ONLY public.evidencia_fotografica ALTER COLUMN mime SET (pg_attver=83747752);
ALTER TABLE ONLY public.evidencia_fotografica ALTER COLUMN datos SET (pg_attver=83748200);


--
-- Name: evidencia_fotografica_id_evidencia_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.evidencia_fotografica ALTER COLUMN id_evidencia ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.evidencia_fotografica_id_evidencia_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: foto_equipo; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.foto_equipo (
    id_foto integer NOT NULL,
    id_equipo integer NOT NULL,
    id_usuario integer NOT NULL,
    nombre_archivo character varying(180) NOT NULL,
    mime character varying(30) NOT NULL,
    datos bytea NOT NULL,
    fecha_creacion timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT foto_equipo_datos_check CHECK (((octet_length(datos) >= 1) AND (octet_length(datos) <= 5242880))),
    CONSTRAINT foto_equipo_mime_check CHECK (((mime)::text = ANY ((ARRAY['image/jpeg'::character varying, 'image/png'::character varying, 'image/webp'::character varying])::text[])))
);
ALTER TABLE ONLY public.foto_equipo ALTER COLUMN id_foto SET (pg_attver=69003496);
ALTER TABLE ONLY public.foto_equipo ALTER COLUMN id_equipo SET (pg_attver=69003496);
ALTER TABLE ONLY public.foto_equipo ALTER COLUMN id_usuario SET (pg_attver=69003496);
ALTER TABLE ONLY public.foto_equipo ALTER COLUMN nombre_archivo SET (pg_attver=69003496);
ALTER TABLE ONLY public.foto_equipo ALTER COLUMN mime SET (pg_attver=69003496);
ALTER TABLE ONLY public.foto_equipo ALTER COLUMN datos SET (pg_attver=69003496);
ALTER TABLE ONLY public.foto_equipo ALTER COLUMN fecha_creacion SET (pg_attver=69003496);


--
-- Name: foto_equipo_id_foto_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.foto_equipo ALTER COLUMN id_foto ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME public.foto_equipo_id_foto_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: historial_cambio; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.historial_cambio (
    id_historial_cambio integer NOT NULL,
    id_equipo integer NOT NULL,
    id_usuario integer NOT NULL,
    campo_modificado character varying(100) NOT NULL,
    valor_anterior text,
    valor_nuevo text,
    fecha timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: historial_cambio_id_historial_cambio_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.historial_cambio ALTER COLUMN id_historial_cambio ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.historial_cambio_id_historial_cambio_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: historial_eliminacion_equipo; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.historial_eliminacion_equipo (
    id_evento integer NOT NULL,
    id_equipo integer NOT NULL,
    id_usuario integer NOT NULL,
    accion character varying(12) NOT NULL,
    fecha timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    motivo character varying(500) NOT NULL,
    CONSTRAINT historial_eliminacion_equipo_accion_check CHECK (((accion)::text = ANY ((ARRAY['eliminar'::character varying, 'restaurar'::character varying])::text[])))
);
ALTER TABLE ONLY public.historial_eliminacion_equipo ALTER COLUMN id_evento SET (pg_attver=77241448);
ALTER TABLE ONLY public.historial_eliminacion_equipo ALTER COLUMN id_equipo SET (pg_attver=77241448);
ALTER TABLE ONLY public.historial_eliminacion_equipo ALTER COLUMN id_usuario SET (pg_attver=77241448);
ALTER TABLE ONLY public.historial_eliminacion_equipo ALTER COLUMN accion SET (pg_attver=77241448);
ALTER TABLE ONLY public.historial_eliminacion_equipo ALTER COLUMN fecha SET (pg_attver=77241448);
ALTER TABLE ONLY public.historial_eliminacion_equipo ALTER COLUMN motivo SET (pg_attver=77241448);


--
-- Name: historial_eliminacion_equipo_id_evento_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.historial_eliminacion_equipo ALTER COLUMN id_evento ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.historial_eliminacion_equipo_id_evento_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: historial_estado; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.historial_estado (
    id_historial_estado integer NOT NULL,
    id_equipo integer NOT NULL,
    id_usuario integer NOT NULL,
    id_estado_anterior integer,
    id_estado_nuevo integer NOT NULL,
    motivo character varying(255),
    fecha timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: historial_estado_id_historial_estado_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.historial_estado ALTER COLUMN id_historial_estado ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.historial_estado_id_historial_estado_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: historial_ubicacion; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.historial_ubicacion (
    id_historial_ubicacion integer NOT NULL,
    id_equipo integer NOT NULL,
    id_laboratorio_origen integer,
    id_laboratorio_destino integer NOT NULL,
    id_usuario integer NOT NULL,
    ubicacion_detalle_anterior character varying(255),
    ubicacion_detalle_nueva character varying(255),
    fecha timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: historial_ubicacion_id_historial_ubicacion_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.historial_ubicacion ALTER COLUMN id_historial_ubicacion ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.historial_ubicacion_id_historial_ubicacion_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: incidencia_reporte; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.incidencia_reporte (
    id_incidencia integer NOT NULL,
    id_equipo integer NOT NULL,
    id_usuario_reporta integer NOT NULL,
    titulo character varying(150) NOT NULL,
    descripcion_falla text NOT NULL,
    prioridad character varying(30) NOT NULL,
    estado_incidencia character varying(30) NOT NULL,
    fecha_reporte timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: incidencia_reporte_id_incidencia_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.incidencia_reporte ALTER COLUMN id_incidencia ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.incidencia_reporte_id_incidencia_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: laboratorio; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.laboratorio (
    id_laboratorio integer NOT NULL,
    id_sede integer NOT NULL,
    codigo character varying(50) NOT NULL,
    nombre character varying(150) NOT NULL
);


--
-- Name: laboratorio_id_laboratorio_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.laboratorio ALTER COLUMN id_laboratorio ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.laboratorio_id_laboratorio_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: recuperacion_contrasena; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.recuperacion_contrasena (
    id_recuperacion integer NOT NULL,
    id_usuario integer NOT NULL,
    token_hash character varying(64) NOT NULL,
    expira_en timestamp with time zone NOT NULL,
    usado_en timestamp with time zone,
    creado_en timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT recuperacion_contrasena_hash_hex CHECK (((token_hash)::text ~ '^[0-9a-f]{64}$'::text))
);
ALTER TABLE ONLY public.recuperacion_contrasena ALTER COLUMN id_recuperacion SET (pg_attver=84367016);
ALTER TABLE ONLY public.recuperacion_contrasena ALTER COLUMN id_usuario SET (pg_attver=84367016);
ALTER TABLE ONLY public.recuperacion_contrasena ALTER COLUMN token_hash SET (pg_attver=84367016);
ALTER TABLE ONLY public.recuperacion_contrasena ALTER COLUMN expira_en SET (pg_attver=84367016);
ALTER TABLE ONLY public.recuperacion_contrasena ALTER COLUMN usado_en SET (pg_attver=84367016);
ALTER TABLE ONLY public.recuperacion_contrasena ALTER COLUMN creado_en SET (pg_attver=84367016);


--
-- Name: recuperacion_contrasena_id_recuperacion_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.recuperacion_contrasena ALTER COLUMN id_recuperacion ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME public.recuperacion_contrasena_id_recuperacion_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: rol; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.rol (
    id_rol integer NOT NULL,
    nombre character varying(50) NOT NULL
);


--
-- Name: rol_id_rol_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.rol ALTER COLUMN id_rol ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.rol_id_rol_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: sede; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sede (
    id_sede integer NOT NULL,
    nombre character varying(150) NOT NULL
);


--
-- Name: sede_id_sede_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.sede ALTER COLUMN id_sede ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.sede_id_sede_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: token_revocado; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.token_revocado (
    jti uuid NOT NULL,
    id_usuario integer NOT NULL,
    revocado_en timestamp with time zone DEFAULT now() NOT NULL,
    expira_en timestamp with time zone NOT NULL
);


--
-- Name: usuario; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.usuario (
    id_usuario integer NOT NULL,
    id_rol integer NOT NULL,
    nombre_completo character varying(150) NOT NULL,
    correo_institucional character varying(150) NOT NULL,
    contrasena_hash character varying(255) NOT NULL,
    activo boolean DEFAULT true NOT NULL,
    fecha_creacion timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    permiso_inventario character varying(10) DEFAULT 'consulta'::character varying NOT NULL,
    puede_eliminar_equipos boolean DEFAULT false NOT NULL,
    version_sesion integer DEFAULT 1 NOT NULL,
    CONSTRAINT usuario_permiso_inventario_check CHECK (((permiso_inventario)::text = ANY ((ARRAY['consulta'::character varying, 'registro'::character varying, 'edicion'::character varying])::text[]))),
    CONSTRAINT usuario_version_sesion_positiva CHECK ((version_sesion >= 1))
);
ALTER TABLE ONLY public.usuario ALTER COLUMN permiso_inventario SET (pg_attver=64182496);
ALTER TABLE ONLY public.usuario ALTER COLUMN puede_eliminar_equipos SET (pg_attver=77032536);
ALTER TABLE ONLY public.usuario ALTER COLUMN version_sesion SET (pg_attver=88397992);


--
-- Name: usuario_id_usuario_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.usuario ALTER COLUMN id_usuario ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.usuario_id_usuario_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: usuario_laboratorio; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.usuario_laboratorio (
    id_usuario_laboratorio integer NOT NULL,
    id_usuario_sede integer NOT NULL,
    id_laboratorio integer NOT NULL,
    id_sede integer NOT NULL
);


--
-- Name: usuario_laboratorio_id_usuario_laboratorio_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.usuario_laboratorio ALTER COLUMN id_usuario_laboratorio ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.usuario_laboratorio_id_usuario_laboratorio_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: usuario_sede; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.usuario_sede (
    id_usuario_sede integer NOT NULL,
    id_usuario integer NOT NULL,
    id_sede integer NOT NULL
);


--
-- Name: usuario_sede_id_usuario_sede_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.usuario_sede ALTER COLUMN id_usuario_sede ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.usuario_sede_id_usuario_sede_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: vw_inventario_general; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.vw_inventario_general AS
 SELECT e.id_equipo,
    e.nombre AS equipo,
    e.numero_serie,
    e.placa_institucional,
    e.marca,
    e.modelo,
    e.anio,
    e.caracteristicas,
    e.comentarios,
    e.ubicacion_detalle,
    e.id_categoria,
    c.nombre AS categoria,
    e.id_estado,
    es.nombre AS estado,
    e.id_laboratorio,
    l.nombre AS laboratorio,
    l.id_sede,
    s.nombre AS sede
   FROM ((((public.equipo e
     JOIN public.categoria c ON ((e.id_categoria = c.id_categoria)))
     JOIN public.estado es ON ((e.id_estado = es.id_estado)))
     JOIN public.laboratorio l ON ((e.id_laboratorio = l.id_laboratorio)))
     JOIN public.sede s ON ((l.id_sede = s.id_sede)));


--
-- Name: bitacora_mantenimiento bitacora_mantenimiento_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bitacora_mantenimiento
    ADD CONSTRAINT bitacora_mantenimiento_pkey PRIMARY KEY (id_bitacora);


--
-- Name: categoria categoria_nombre_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.categoria
    ADD CONSTRAINT categoria_nombre_key UNIQUE (nombre);


--
-- Name: categoria categoria_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.categoria
    ADD CONSTRAINT categoria_pkey PRIMARY KEY (id_categoria);


--
-- Name: equipo equipo_numero_serie_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.equipo
    ADD CONSTRAINT equipo_numero_serie_key UNIQUE (numero_serie);


--
-- Name: equipo equipo_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.equipo
    ADD CONSTRAINT equipo_pkey PRIMARY KEY (id_equipo);


--
-- Name: equipo equipo_placa_institucional_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.equipo
    ADD CONSTRAINT equipo_placa_institucional_key UNIQUE (placa_institucional);


--
-- Name: estado estado_nombre_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.estado
    ADD CONSTRAINT estado_nombre_key UNIQUE (nombre);


--
-- Name: estado estado_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.estado
    ADD CONSTRAINT estado_pkey PRIMARY KEY (id_estado);


--
-- Name: evidencia_fotografica evidencia_fotografica_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.evidencia_fotografica
    ADD CONSTRAINT evidencia_fotografica_pkey PRIMARY KEY (id_evidencia);


--
-- Name: foto_equipo foto_equipo_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.foto_equipo
    ADD CONSTRAINT foto_equipo_pkey PRIMARY KEY (id_foto);


--
-- Name: historial_cambio historial_cambio_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.historial_cambio
    ADD CONSTRAINT historial_cambio_pkey PRIMARY KEY (id_historial_cambio);


--
-- Name: historial_eliminacion_equipo historial_eliminacion_equipo_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.historial_eliminacion_equipo
    ADD CONSTRAINT historial_eliminacion_equipo_pkey PRIMARY KEY (id_evento);


--
-- Name: historial_estado historial_estado_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.historial_estado
    ADD CONSTRAINT historial_estado_pkey PRIMARY KEY (id_historial_estado);


--
-- Name: historial_ubicacion historial_ubicacion_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.historial_ubicacion
    ADD CONSTRAINT historial_ubicacion_pkey PRIMARY KEY (id_historial_ubicacion);


--
-- Name: incidencia_reporte incidencia_reporte_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.incidencia_reporte
    ADD CONSTRAINT incidencia_reporte_pkey PRIMARY KEY (id_incidencia);


--
-- Name: laboratorio laboratorio_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.laboratorio
    ADD CONSTRAINT laboratorio_pkey PRIMARY KEY (id_laboratorio);


--
-- Name: recuperacion_contrasena recuperacion_contrasena_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.recuperacion_contrasena
    ADD CONSTRAINT recuperacion_contrasena_pkey PRIMARY KEY (id_recuperacion);


--
-- Name: recuperacion_contrasena recuperacion_contrasena_token_hash_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.recuperacion_contrasena
    ADD CONSTRAINT recuperacion_contrasena_token_hash_key UNIQUE (token_hash);


--
-- Name: rol rol_nombre_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rol
    ADD CONSTRAINT rol_nombre_key UNIQUE (nombre);


--
-- Name: rol rol_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rol
    ADD CONSTRAINT rol_pkey PRIMARY KEY (id_rol);


--
-- Name: sede sede_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sede
    ADD CONSTRAINT sede_pkey PRIMARY KEY (id_sede);


--
-- Name: token_revocado token_revocado_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.token_revocado
    ADD CONSTRAINT token_revocado_pkey PRIMARY KEY (jti);


--
-- Name: laboratorio uq_laboratorio_id_sede; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.laboratorio
    ADD CONSTRAINT uq_laboratorio_id_sede UNIQUE (id_laboratorio, id_sede);


--
-- Name: usuario_laboratorio uq_usuario_laboratorio; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuario_laboratorio
    ADD CONSTRAINT uq_usuario_laboratorio UNIQUE (id_usuario_sede, id_laboratorio);


--
-- Name: usuario_sede uq_usuario_sede; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuario_sede
    ADD CONSTRAINT uq_usuario_sede UNIQUE (id_usuario, id_sede);


--
-- Name: usuario_sede uq_usuario_sede_id_sede; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuario_sede
    ADD CONSTRAINT uq_usuario_sede_id_sede UNIQUE (id_usuario_sede, id_sede);


--
-- Name: usuario usuario_correo_institucional_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuario
    ADD CONSTRAINT usuario_correo_institucional_key UNIQUE (correo_institucional);


--
-- Name: usuario_laboratorio usuario_laboratorio_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuario_laboratorio
    ADD CONSTRAINT usuario_laboratorio_pkey PRIMARY KEY (id_usuario_laboratorio);


--
-- Name: usuario usuario_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuario
    ADD CONSTRAINT usuario_pkey PRIMARY KEY (id_usuario);


--
-- Name: usuario_sede usuario_sede_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuario_sede
    ADD CONSTRAINT usuario_sede_pkey PRIMARY KEY (id_usuario_sede);


--
-- Name: equipo_no_eliminado_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX equipo_no_eliminado_idx ON public.equipo USING btree (id_equipo DESC) WHERE (eliminado_en IS NULL);


--
-- Name: foto_equipo_equipo_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX foto_equipo_equipo_idx ON public.foto_equipo USING btree (id_equipo);


--
-- Name: historial_eliminacion_equipo_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX historial_eliminacion_equipo_idx ON public.historial_eliminacion_equipo USING btree (id_equipo, fecha DESC);


--
-- Name: idx_token_revocado_expira_en; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_token_revocado_expira_en ON public.token_revocado USING btree (expira_en);


--
-- Name: recuperacion_contrasena_expira_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX recuperacion_contrasena_expira_idx ON public.recuperacion_contrasena USING btree (expira_en);


--
-- Name: recuperacion_contrasena_usuario_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX recuperacion_contrasena_usuario_idx ON public.recuperacion_contrasena USING btree (id_usuario);


--
-- Name: equipo trg_historial_cambio; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_historial_cambio AFTER UPDATE OF nombre, numero_serie, placa_institucional, marca, modelo, anio, caracteristicas, comentarios, id_categoria ON public.equipo FOR EACH ROW EXECUTE FUNCTION public.registrar_historial_cambio();


--
-- Name: equipo trg_historial_estado; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_historial_estado AFTER INSERT OR UPDATE OF id_estado ON public.equipo FOR EACH ROW EXECUTE FUNCTION public.registrar_historial_estado();


--
-- Name: equipo trg_historial_ubicacion; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_historial_ubicacion AFTER INSERT OR UPDATE OF id_laboratorio, ubicacion_detalle ON public.equipo FOR EACH ROW EXECUTE FUNCTION public.registrar_historial_ubicacion();


--
-- Name: equipo equipo_eliminado_por_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.equipo
    ADD CONSTRAINT equipo_eliminado_por_fkey FOREIGN KEY (eliminado_por) REFERENCES public.usuario(id_usuario);


--
-- Name: bitacora_mantenimiento fk_bitacora_equipo; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bitacora_mantenimiento
    ADD CONSTRAINT fk_bitacora_equipo FOREIGN KEY (id_equipo) REFERENCES public.equipo(id_equipo);


--
-- Name: bitacora_mantenimiento fk_bitacora_usuario_tecnico; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bitacora_mantenimiento
    ADD CONSTRAINT fk_bitacora_usuario_tecnico FOREIGN KEY (id_usuario_tecnico) REFERENCES public.usuario(id_usuario);


--
-- Name: equipo fk_equipo_categoria; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.equipo
    ADD CONSTRAINT fk_equipo_categoria FOREIGN KEY (id_categoria) REFERENCES public.categoria(id_categoria);


--
-- Name: equipo fk_equipo_estado; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.equipo
    ADD CONSTRAINT fk_equipo_estado FOREIGN KEY (id_estado) REFERENCES public.estado(id_estado);


--
-- Name: equipo fk_equipo_laboratorio; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.equipo
    ADD CONSTRAINT fk_equipo_laboratorio FOREIGN KEY (id_laboratorio) REFERENCES public.laboratorio(id_laboratorio);


--
-- Name: evidencia_fotografica fk_evidencia_bitacora; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.evidencia_fotografica
    ADD CONSTRAINT fk_evidencia_bitacora FOREIGN KEY (id_bitacora) REFERENCES public.bitacora_mantenimiento(id_bitacora);


--
-- Name: historial_cambio fk_hist_cambio_equipo; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.historial_cambio
    ADD CONSTRAINT fk_hist_cambio_equipo FOREIGN KEY (id_equipo) REFERENCES public.equipo(id_equipo);


--
-- Name: historial_cambio fk_hist_cambio_usuario; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.historial_cambio
    ADD CONSTRAINT fk_hist_cambio_usuario FOREIGN KEY (id_usuario) REFERENCES public.usuario(id_usuario);


--
-- Name: historial_estado fk_hist_estado_anterior; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.historial_estado
    ADD CONSTRAINT fk_hist_estado_anterior FOREIGN KEY (id_estado_anterior) REFERENCES public.estado(id_estado);


--
-- Name: historial_estado fk_hist_estado_equipo; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.historial_estado
    ADD CONSTRAINT fk_hist_estado_equipo FOREIGN KEY (id_equipo) REFERENCES public.equipo(id_equipo);


--
-- Name: historial_estado fk_hist_estado_nuevo; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.historial_estado
    ADD CONSTRAINT fk_hist_estado_nuevo FOREIGN KEY (id_estado_nuevo) REFERENCES public.estado(id_estado);


--
-- Name: historial_estado fk_hist_estado_usuario; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.historial_estado
    ADD CONSTRAINT fk_hist_estado_usuario FOREIGN KEY (id_usuario) REFERENCES public.usuario(id_usuario);


--
-- Name: historial_ubicacion fk_hist_ubicacion_destino; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.historial_ubicacion
    ADD CONSTRAINT fk_hist_ubicacion_destino FOREIGN KEY (id_laboratorio_destino) REFERENCES public.laboratorio(id_laboratorio);


--
-- Name: historial_ubicacion fk_hist_ubicacion_equipo; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.historial_ubicacion
    ADD CONSTRAINT fk_hist_ubicacion_equipo FOREIGN KEY (id_equipo) REFERENCES public.equipo(id_equipo);


--
-- Name: historial_ubicacion fk_hist_ubicacion_origen; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.historial_ubicacion
    ADD CONSTRAINT fk_hist_ubicacion_origen FOREIGN KEY (id_laboratorio_origen) REFERENCES public.laboratorio(id_laboratorio);


--
-- Name: historial_ubicacion fk_hist_ubicacion_usuario; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.historial_ubicacion
    ADD CONSTRAINT fk_hist_ubicacion_usuario FOREIGN KEY (id_usuario) REFERENCES public.usuario(id_usuario);


--
-- Name: incidencia_reporte fk_incidencia_equipo; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.incidencia_reporte
    ADD CONSTRAINT fk_incidencia_equipo FOREIGN KEY (id_equipo) REFERENCES public.equipo(id_equipo);


--
-- Name: incidencia_reporte fk_incidencia_usuario; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.incidencia_reporte
    ADD CONSTRAINT fk_incidencia_usuario FOREIGN KEY (id_usuario_reporta) REFERENCES public.usuario(id_usuario);


--
-- Name: laboratorio fk_laboratorio_sede; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.laboratorio
    ADD CONSTRAINT fk_laboratorio_sede FOREIGN KEY (id_sede) REFERENCES public.sede(id_sede);


--
-- Name: usuario_laboratorio fk_usuario_lab_laboratorio; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuario_laboratorio
    ADD CONSTRAINT fk_usuario_lab_laboratorio FOREIGN KEY (id_laboratorio, id_sede) REFERENCES public.laboratorio(id_laboratorio, id_sede);


--
-- Name: usuario_laboratorio fk_usuario_lab_usuario_sede; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuario_laboratorio
    ADD CONSTRAINT fk_usuario_lab_usuario_sede FOREIGN KEY (id_usuario_sede, id_sede) REFERENCES public.usuario_sede(id_usuario_sede, id_sede);


--
-- Name: usuario fk_usuario_rol; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuario
    ADD CONSTRAINT fk_usuario_rol FOREIGN KEY (id_rol) REFERENCES public.rol(id_rol);


--
-- Name: usuario_sede fk_usuario_sede_sede; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuario_sede
    ADD CONSTRAINT fk_usuario_sede_sede FOREIGN KEY (id_sede) REFERENCES public.sede(id_sede);


--
-- Name: usuario_sede fk_usuario_sede_usuario; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuario_sede
    ADD CONSTRAINT fk_usuario_sede_usuario FOREIGN KEY (id_usuario) REFERENCES public.usuario(id_usuario);


--
-- Name: foto_equipo foto_equipo_id_equipo_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.foto_equipo
    ADD CONSTRAINT foto_equipo_id_equipo_fkey FOREIGN KEY (id_equipo) REFERENCES public.equipo(id_equipo) ON DELETE CASCADE;


--
-- Name: foto_equipo foto_equipo_id_usuario_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.foto_equipo
    ADD CONSTRAINT foto_equipo_id_usuario_fkey FOREIGN KEY (id_usuario) REFERENCES public.usuario(id_usuario);


--
-- Name: historial_eliminacion_equipo historial_eliminacion_equipo_id_equipo_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.historial_eliminacion_equipo
    ADD CONSTRAINT historial_eliminacion_equipo_id_equipo_fkey FOREIGN KEY (id_equipo) REFERENCES public.equipo(id_equipo);


--
-- Name: historial_eliminacion_equipo historial_eliminacion_equipo_id_usuario_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.historial_eliminacion_equipo
    ADD CONSTRAINT historial_eliminacion_equipo_id_usuario_fkey FOREIGN KEY (id_usuario) REFERENCES public.usuario(id_usuario);


--
-- Name: recuperacion_contrasena recuperacion_contrasena_id_usuario_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.recuperacion_contrasena
    ADD CONSTRAINT recuperacion_contrasena_id_usuario_fkey FOREIGN KEY (id_usuario) REFERENCES public.usuario(id_usuario) ON DELETE CASCADE;


--
-- Name: token_revocado token_revocado_id_usuario_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.token_revocado
    ADD CONSTRAINT token_revocado_id_usuario_fkey FOREIGN KEY (id_usuario) REFERENCES public.usuario(id_usuario);


--
-- PostgreSQL database dump complete
--

\unrestrict 0XRlwpaPiPj8ZifleQ0ieXhX91fTHHinufaPRIrc0usmojZsazZW1KbUEa1DaZF

