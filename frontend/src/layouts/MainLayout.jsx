import Notificacion from '../components/comunes/Notificacion';
import { Suspense, lazy, useEffect, useState } from 'react';

import Sidebar from '../components/Sidebar';
import NavegacionMovil from '../components/NavegacionMovil';
import '../styles/navegacionMovil.css';
import { useTablasEnTarjetas } from '../hooks/useTablasEnTarjetas';
import { puedeVerReportes } from '../utils/permisosUI';
import { consultarAccesoMateriales } from '../services/materialesCursosService';
import PantallaCarga from '../components/comunes/PantallaCarga';

// PÁGINAS
// Cada una se descarga la primera vez que se visita.
const Inicio = lazy(() => import('../pages/Inicio'));
const Inventario = lazy(() => import('../pages/Inventario'));
const EquipoDetalle = lazy(() => import('../pages/EquipoDetalle'));
const RegistrarEquipo = lazy(() => import('../pages/RegistrarEquipo'));
const EditarEquipo = lazy(() => import('../pages/EditarEquipo'));
const TrasladarEquipo = lazy(() => import('../pages/TrasladarEquipo'));
const CambiarEstadoEquipo = lazy(() => import('../pages/CambiarEstadoEquipo'));
const Historial = lazy(() => import('../pages/Historial'));
const MiPerfil = lazy(() => import('../pages/MiPerfil'));
const Configuracion = lazy(() => import('../pages/Configuracion'));
const Usuarios = lazy(() => import('../pages/Usuarios'));
const Reportes = lazy(() => import('../pages/Reportes'));
const Mantenimiento = lazy(() => import('../pages/Mantenimiento'));
const Incidencias = lazy(() => import('../pages/Incidencias'));
const MaterialesCursos = lazy(() => import('../pages/MaterialesCursos'));

// El orden de todos los estilos se define en src/estilos.js; estas reglas de teléfono van al final.
import '../styles/tablasMovil.css';
import '../styles/paginasMovil.css';

// NOMBRES DE LAS PÁGINAS

const nombresPaginas = {
  inicio: 'Inicio',
  inventario: 'Inventario',
  mantenimiento: 'Mantenimiento',
  incidencias: 'Incidencias',
  historial: 'Historial',
  materiales: 'Materiales para cursos',
  reportes: 'Reportes',
  usuarios: 'Usuarios',
  configuracion: 'Configuración',
  perfil: 'Mi perfil',
};

// FUNCIONES AUXILIARES

function normalizarRol(rol) {
  const nombre =
    typeof rol === 'object' && rol !== null ? (rol.nombre ?? rol.nombre_rol ?? '') : (rol ?? '');

  return String(nombre)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, '')
    .toLowerCase();
}

function obtenerIdEquipo(equipo) {
  const id = Number(equipo?.id_equipo ?? equipo?.id);

  if (!Number.isSafeInteger(id) || id <= 0) {
    console.error('El equipo no tiene un identificador válido.');
    return null;
  }

  return id;
}

// COMPONENTE PRINCIPAL

export default function MainLayout({ usuario, token, cerrarSesion, onTokenActualizado }) {
  const [paginaActual, cambiarPagina] = useState('inicio');
  const [contextoInicio, setContextoInicio] = useState({});
  useTablasEnTarjetas();

  const [equipoSeleccionado, setEquipoSeleccionado] = useState(null);

  const [registrandoEquipo, setRegistrandoEquipo] = useState(false);

  const [editandoEquipo, setEditandoEquipo] = useState(false);

  const [trasladandoEquipo, setTrasladandoEquipo] = useState(false);

  const [cambiandoEstado, setCambiandoEstado] = useState(false);

  // PERMISOS

  const rol = normalizarRol(usuario?.rol);
  const esSuperadministrador = rol === 'superadministrador';
  const [accesoMateriales, setAccesoMateriales] = useState(null);
  const puedeVerMateriales = esSuperadministrador || (accesoMateriales?.token === token && accesoMateriales.autorizado === true);

  // El backend consulta las asignaciones actuales de carrera y sede.
  useEffect(() => {
    if (!token || esSuperadministrador) return undefined;
    const controller = new AbortController();
    consultarAccesoMateriales(token, controller.signal)
      .then(datos => { if (!controller.signal.aborted) setAccesoMateriales({ token, autorizado: datos.autorizado }); })
      .catch(() => { if (!controller.signal.aborted) setAccesoMateriales({ token, autorizado: false }); });
    return () => controller.abort();
  }, [token, esSuperadministrador]);

  // El backend valida los permisos actuales en cada operación.
  const usuarioPuedeRegistrar =
    esSuperadministrador || ['registro', 'edicion'].includes(usuario?.permiso_inventario);

  const usuarioPuedeModificar = esSuperadministrador || usuario?.permiso_inventario === 'edicion';

  const nombrePagina = nombresPaginas[paginaActual] || 'Inicio';

  // CERRAR PANTALLAS DEL INVENTARIO

  function cerrarPantallasInventario() {
    setEquipoSeleccionado(null);
    setRegistrandoEquipo(false);
    setEditandoEquipo(false);
    setTrasladandoEquipo(false);
    setCambiandoEstado(false);
  }

  // VER DETALLE

  function verEquipo(equipo) {
    const id = obtenerIdEquipo(equipo);

    if (id === null) return;

    cerrarPantallasInventario();
    setEquipoSeleccionado(id);
  }

  // REGISTRAR

  function abrirRegistro() {
    if (!usuarioPuedeRegistrar) return;

    cerrarPantallasInventario();
    setRegistrandoEquipo(true);
  }

  // EDITAR

  function editarEquipo(equipo) {
    if (!usuarioPuedeModificar) return;

    const id = obtenerIdEquipo(equipo);

    if (id === null) return;

    cerrarPantallasInventario();
    setEquipoSeleccionado(id);
    setEditandoEquipo(true);
  }

  // TRASLADAR

  function abrirTraslado(equipo) {
    if (!usuarioPuedeModificar) return;

    const id = obtenerIdEquipo(equipo);

    if (id === null) return;

    cerrarPantallasInventario();
    setEquipoSeleccionado(id);
    setTrasladandoEquipo(true);
  }

  // CAMBIAR ESTADO

  function abrirCambioEstado(equipo) {
    if (!usuarioPuedeModificar) return;

    const id = obtenerIdEquipo(equipo);

    if (id === null) return;

    cerrarPantallasInventario();
    setEquipoSeleccionado(id);
    setCambiandoEstado(true);
  }

  // ACCESOS DESDE INICIO

  function registrarDesdeInicio() {
    if (!usuarioPuedeRegistrar) return;

    cambiarPagina('inventario');
    abrirRegistro();
  }

  function verEquipoDesdeInicio(equipo) {
    const id = obtenerIdEquipo(equipo);

    if (id === null) return;

    cambiarPagina('inventario');
    cerrarPantallasInventario();
    setEquipoSeleccionado(id);
  }

  // VOLVER AL INVENTARIO

  function volverAlInventario() {
    cerrarPantallasInventario();
  }

  function guardarCompletado() {
    volverAlInventario();
  }

  // Regresar al detalle conservando el equipo seleccionado.
  function volverAlDetalleEquipo() {
    setRegistrandoEquipo(false);
    setEditandoEquipo(false);
    setTrasladandoEquipo(false);
    setCambiandoEstado(false);
  }

  // NAVEGACIÓN DEL SIDEBAR

  function navegarA(pagina, contexto = {}) {
    setContextoInicio(contexto);
    cerrarPantallasInventario();
    cambiarPagina(pagina);
  }

  // TÍTULO DE LA PANTALLA

  function obtenerTitulo() {
    if (paginaActual === 'inventario') {
      if (registrandoEquipo && usuarioPuedeRegistrar) {
        return 'Registrar equipo';
      }

      if (editandoEquipo && usuarioPuedeModificar) {
        return 'Editar equipo';
      }

      if (trasladandoEquipo && usuarioPuedeModificar) {
        return 'Trasladar equipo';
      }

      if (cambiandoEstado && usuarioPuedeModificar) {
        return 'Cambiar estado del equipo';
      }

      if (equipoSeleccionado !== null) {
        return 'Detalle del equipo';
      }
    }

    return nombrePagina;
  }

  // MOSTRAR CONTENIDO

  function renderizarContenido() {
    if (paginaActual === 'inventario') {
      // REGISTRO
      if (registrandoEquipo && usuarioPuedeRegistrar) {
        return (
          <RegistrarEquipo
            token={token}
            onCancelar={volverAlInventario}
            onRegistrado={guardarCompletado}
          />
        );
      }

      // CAMBIO DE ESTADO
      if (cambiandoEstado && usuarioPuedeModificar && equipoSeleccionado !== null) {
        return (
          <CambiarEstadoEquipo
            key={equipoSeleccionado}
            idEquipo={equipoSeleccionado}
            token={token}
            onCancelar={volverAlDetalleEquipo}
            onActualizado={volverAlDetalleEquipo}
          />
        );
      }

      // TRASLADO
      if (trasladandoEquipo && usuarioPuedeModificar && equipoSeleccionado !== null) {
        return (
          <TrasladarEquipo
            key={equipoSeleccionado}
            idEquipo={equipoSeleccionado}
            token={token}
            onCancelar={volverAlDetalleEquipo}
            onTrasladado={volverAlDetalleEquipo}
          />
        );
      }

      // EDICIÓN
      if (editandoEquipo && usuarioPuedeModificar && equipoSeleccionado !== null) {
        return (
          <EditarEquipo
            key={equipoSeleccionado}
            idEquipo={equipoSeleccionado}
            token={token}
            onCancelar={volverAlDetalleEquipo}
            onActualizado={volverAlDetalleEquipo}
          />
        );
      }

      // DETALLE DEL EQUIPO
      if (equipoSeleccionado !== null) {
        return (
          <EquipoDetalle
            puedeEliminar={
              normalizarRol(usuario?.rol) === 'superadministrador' ||
              usuario?.puede_eliminar_equipos === true
            }
            puedeAgregarFotos={usuarioPuedeRegistrar}
            puedeEliminarFotos={usuarioPuedeModificar}
            key={equipoSeleccionado}
            idEquipo={equipoSeleccionado}
            token={token}
            onVolver={volverAlInventario}
            onEditar={usuarioPuedeModificar ? editarEquipo : undefined}
            onTrasladar={usuarioPuedeModificar ? abrirTraslado : undefined}
            onCambiarEstado={usuarioPuedeModificar ? abrirCambioEstado : undefined}
          />
        );
      }

      // LISTADO DE INVENTARIO
      return (
        <Inventario
          key={contextoInicio.inventario || 'todos'}
          resumenInicial={contextoInicio.inventario || ''}
          token={token}
          puedeGestionarEliminados={
            normalizarRol(usuario?.rol) === 'superadministrador' ||
            usuario?.puede_eliminar_equipos === true
          }
          onVerEquipo={verEquipo}
          puedeRegistrar={usuarioPuedeRegistrar}
          onRegistrarEquipo={abrirRegistro}
          onEditarEquipo={usuarioPuedeModificar ? editarEquipo : undefined}
          onTrasladarEquipo={usuarioPuedeModificar ? abrirTraslado : undefined}
          onCambiarEstadoEquipo={usuarioPuedeModificar ? abrirCambioEstado : undefined}
        />
      );
    }

    // INICIO
    if (paginaActual === 'inicio') {
      return (
        <Inicio
          usuario={usuario}
          token={token}
          puedeRegistrar={usuarioPuedeRegistrar}
          onRegistrarEquipo={registrarDesdeInicio}
          onVerEquipo={verEquipoDesdeInicio}
          onIrA={navegarA}
          onSesionExpirada={cerrarSesion}
        />
      );
    }

    // HISTORIAL GENERAL
    if (paginaActual === 'historial') {
      return (
        <Historial
          token={token}
          onVerEquipo={verEquipoDesdeInicio}
          onSesionExpirada={cerrarSesion}
        />
      );
    }

    // MI PERFIL
    if (paginaActual === 'perfil') {
      return (
        <MiPerfil
          usuario={usuario}
          token={token}
          onTokenActualizado={onTokenActualizado}
        />
      );
    }

    // ADMINISTRACIÓN DE USUARIOS
    if (paginaActual === 'usuarios') {
      if (!esSuperadministrador) {
        return (
          <Notificacion tipo="error">No tiene permisos para administrar usuarios.</Notificacion>
        );
      }

      return <Usuarios token={token} usuarioActual={usuario} />;
    }

    // CONFIGURACIÓN
    if (paginaActual === 'configuracion') {
      if (!esSuperadministrador) {
        return (
          <Notificacion tipo="error">No tiene permisos para acceder a Configuración.</Notificacion>
        );
      }

      return <Configuracion token={token} />;
    }

    if (paginaActual === 'materiales') {
      if (!puedeVerMateriales) return <Notificacion tipo="error">No tiene acceso a Materiales para cursos.</Notificacion>;
      return <MaterialesCursos token={token} usuario={usuario} />;
    }

    // REPORTES
    if (paginaActual === 'reportes') {
      if (!puedeVerReportes(usuario)) {
        return <Notificacion tipo="error">No tiene permisos para acceder a Reportes.</Notificacion>;
      }

      return <Reportes token={token} usuario={usuario} />;
    }

    // MANTENIMIENTO
    if (paginaActual === 'mantenimiento') {
      return (
        <Mantenimiento
          key={String(!!contextoInicio.abiertos)}
          token={token}
          usuario={usuario}
          soloAbiertosInicial={contextoInicio.abiertos === true}
        />
      );
    }

    // INCIDENCIAS
    if (paginaActual === 'incidencias') {
      return <Incidencias token={token} usuario={usuario} />;
    }

    // HISTORIAL
    return (
      <>
        <h1>{nombrePagina}</h1>
        <p>Estamos preparando la sección de {nombrePagina.toLowerCase()}.</p>
      </>
    );
  }

  // ESTRUCTURA GENERAL

  return (
    <div className="main-layout">
      <Sidebar
        paginaActual={paginaActual}
        cambiarPagina={navegarA}
        usuario={usuario}
        puedeVerMateriales={puedeVerMateriales}
        cerrarSesion={cerrarSesion}
      />

      <main className="main-content">
        <header className="main-header">
          <NavegacionMovil
            paginaActual={paginaActual}
            cambiarPagina={navegarA}
            usuario={usuario}
            puedeVerMateriales={puedeVerMateriales}
            cerrarSesion={cerrarSesion}
          />
          <div>
            <span className="main-breadcrumb">Sistema / </span>

            <strong>{obtenerTitulo()}</strong>
          </div>
        </header>

        <section className="main-page">
          <Suspense fallback={<PantallaCarga />}>{renderizarContenido()}</Suspense>
        </section>
      </main>
    </div>
  );
}
