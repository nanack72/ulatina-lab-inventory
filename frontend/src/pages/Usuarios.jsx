import TablaUsuarios from '../components/usuarios/TablaUsuarios';
import FormularioUsuario from '../components/usuarios/FormularioUsuario';
import Notificacion from '../components/comunes/Notificacion';
import { useEffect, useRef, useState } from 'react';
import { RefreshCw, Plus } from 'lucide-react';

import {
  obtenerUsuarios,
  obtenerOpcionesUsuarios,
  guardarUsuario,
} from '../services/usuariosService';

import { PERMISOS_INVENTARIO } from '../utils/permisosInventarioUsuarios';
import { filtrarUsuarios } from '../utils/filtrosUsuarios';
import BajaUsuario from '../components/BajaUsuario';
import Configuracion from './Configuracion';

import '../styles/inventario.css';
import '../styles/configuracion.css';
import '../styles/usuarios.css';

const ROLES_OPERATIVOS = [
  'superadministrador',
  'administrador',
  'admin',
  'coordinador',
  'director',
  'tecnico',
];

const normalizarRol = (rol) =>
  String(rol ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

function formularioInicial() {
  return {
    nombre_completo: '',
    correo_institucional: '',
    id_rol: '',
    contrasena: '',
    activo: true,
    permiso_inventario: 'consulta',
    puede_eliminar_equipos: false,
    sedes: [],
    laboratorios: [],
  };
}

export default function Usuarios({ token, usuarioActual }) {
  const [usuarios, setUsuarios] = useState([]);
  const [usuarioBaja, setUsuarioBaja] = useState(null);
  const [viendoRoles, setViendoRoles] = useState(false);
  const [opciones, setOpciones] = useState({
    roles: [],
    sedes: [],
    laboratorios: [],
  });

  const [busqueda, setBusqueda] = useState('');
  const [pagina, setPagina] = useState(1);
  const [limite, setLimite] = useState(10);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [recarga, setRecarga] = useState(0);
  const [filtrosUsuarios, setFiltrosUsuarios] = useState({ rol: '', sede: '', estado: '' });

  const [modalAbierto, setModalAbierto] = useState(false);
  const [usuarioEditando, setUsuarioEditando] = useState(null);
  const [formulario, setFormulario] = useState(formularioInicial);
  const [guardando, setGuardando] = useState(false);
  const [errorFormulario, setErrorFormulario] = useState('');
  const [ordenesAbiertasEdicion, setOrdenesAbiertasEdicion] = useState(0);
  const [idTecnicoSustituto, setIdTecnicoSustituto] = useState('');

  const dialogoRef = useRef(null);
  const guardandoRef = useRef(false);

  useEffect(() => {
    const controlador = new AbortController();

    async function cargar() {
      setCargando(true);
      setError('');

      try {
        const [listaUsuarios, datosOpciones] = await Promise.all([
          obtenerUsuarios(token, controlador.signal),
          obtenerOpcionesUsuarios(token, controlador.signal),
        ]);

        if (controlador.signal.aborted) return;

        setUsuarios(listaUsuarios);
        setOpciones(datosOpciones);
      } catch (err) {
        if (controlador.signal.aborted) return;

        setUsuarios([]);
        setError(err.message || 'No fue posible cargar los usuarios.');
      } finally {
        if (!controlador.signal.aborted) {
          setCargando(false);
        }
      }
    }

    cargar();

    return () => controlador.abort();
  }, [token, recarga]);

  useEffect(() => {
    if (modalAbierto) {
      dialogoRef.current?.showModal();
    } else {
      dialogoRef.current?.close();
    }
  }, [modalAbierto]);

  useEffect(() => {
    if (!mensaje) return;

    const temporizador = setTimeout(() => setMensaje(''), 4000);

    return () => clearTimeout(temporizador);
  }, [mensaje]);

  function abrirRegistro() {
    setUsuarioEditando(null);
    setFormulario(formularioInicial());
    setOrdenesAbiertasEdicion(0);
    setIdTecnicoSustituto('');
    setErrorFormulario('');
    setModalAbierto(true);
  }

  function abrirEdicion(usuario) {
    setUsuarioEditando(usuario);
    setOrdenesAbiertasEdicion(Number(usuario.ordenes_abiertas) || 0);
    setIdTecnicoSustituto('');

    setFormulario({
      nombre_completo: usuario.nombre_completo,
      correo_institucional: usuario.correo_institucional,
      id_rol: String(usuario.id_rol),
      contrasena: '',
      activo: usuario.activo,
      permiso_inventario: usuario.permiso_inventario ?? 'consulta',
      puede_eliminar_equipos: usuario.puede_eliminar_equipos === true,
      sedes: (usuario.sedes || []).map(Number),
      laboratorios: (usuario.laboratorios || []).map(Number),
    });

    setErrorFormulario('');
    setModalAbierto(true);
  }

  function cerrarModal() {
    if (guardandoRef.current) return;

    setModalAbierto(false);
    setFormulario(formularioInicial());
    setUsuarioEditando(null);
    setOrdenesAbiertasEdicion(0);
    setIdTecnicoSustituto('');
    setErrorFormulario('');
  }

  function cambiarCampo(campo, valor) {
    setFormulario((anterior) => ({
      ...anterior,
      [campo]: valor,
    }));
  }

  async function guardar(evento) {
    evento.preventDefault();

    if (guardandoRef.current) return;

    const nombre = formulario.nombre_completo.trim();
    const correo = formulario.correo_institucional.trim();

    if (!nombre || !correo) {
      setErrorFormulario('Ingrese el nombre y el correo del usuario.');
      return;
    }

    const rolElegido = opciones.roles.find((rol) => rol.id_rol === Number(formulario.id_rol));

    if (!rolElegido) {
      setErrorFormulario('Seleccione un rol válido.');
      return;
    }

    const esRolSuperadministrador = rolElegido.nombre.trim().toLowerCase() === 'superadministrador';

    const permisoInventario = esRolSuperadministrador ? 'edicion' : formulario.permiso_inventario;

    if (!PERMISOS_INVENTARIO.some((permiso) => permiso.valor === permisoInventario)) {
      setErrorFormulario('Seleccione un permiso de inventario válido.');
      return;
    }

    if (!usuarioEditando) {
      const bytes = new TextEncoder().encode(formulario.contrasena).length;

      if (formulario.contrasena.length < 12 || bytes > 72) {
        setErrorFormulario(
          'La contraseña debe tener al menos 12 caracteres y no superar 72 bytes.'
        );
        return;
      }
    }

    const requiereReasignacion =
      Boolean(usuarioEditando) && !formulario.activo && ordenesAbiertasEdicion > 0;

    if (requiereReasignacion && !idTecnicoSustituto) {
      setErrorFormulario(
        'Seleccione un usuario activo y autorizado para reasignar las órdenes abiertas antes de desactivar la cuenta (RN15).'
      );
      return;
    }

    guardandoRef.current = true;
    setGuardando(true);
    setErrorFormulario('');

    try {
      const datos = {
        nombre_completo: nombre,
        correo_institucional: correo,
        id_rol: Number(formulario.id_rol),
        activo: formulario.activo,
        permiso_inventario: permisoInventario,
        puede_eliminar_equipos: esRolSuperadministrador || formulario.puede_eliminar_equipos,
        sedes: formulario.sedes,
        laboratorios: formulario.laboratorios,
      };

      if (!usuarioEditando) {
        datos.contrasena = formulario.contrasena;
      }

      if (requiereReasignacion && idTecnicoSustituto) {
        datos.id_tecnico_sustituto = Number(idTecnicoSustituto);
      }

      const resultado = await guardarUsuario(usuarioEditando?.id_usuario, datos, token);

      setModalAbierto(false);
      setFormulario(formularioInicial());
      setUsuarioEditando(null);
      setOrdenesAbiertasEdicion(0);
      setIdTecnicoSustituto('');
      setMensaje(resultado.message);
      setRecarga((valor) => valor + 1);
    } catch (err) {
      if (err.ordenesAbiertas > 0) {
        setOrdenesAbiertasEdicion(err.ordenesAbiertas);
      }
      setErrorFormulario(err.message || 'No fue posible guardar el usuario.');
    } finally {
      guardandoRef.current = false;
      setGuardando(false);
    }
  }

  const filtrados = filtrarUsuarios(usuarios, { ...filtrosUsuarios, busqueda });
  const hayFiltrosUsuarios = Boolean(
    busqueda.trim() || filtrosUsuarios.rol || filtrosUsuarios.sede || filtrosUsuarios.estado
  );

  const total = filtrados.length;
  const totalPaginas = Math.max(1, Math.ceil(total / limite));

  const paginaActual = Math.min(pagina, totalPaginas);
  const inicio = (paginaActual - 1) * limite;
  const visibles = filtrados.slice(inicio, inicio + limite);

  const rolSeleccionado = opciones.roles.find((rol) => rol.id_rol === Number(formulario.id_rol));

  const esSuperadministrador =
    rolSeleccionado?.nombre?.trim().toLowerCase() === 'superadministrador';

  const editandoCuentaPropia =
    usuarioEditando != null &&
    Number(usuarioEditando.id_usuario) === Number(usuarioActual?.idUsuario);

  const requiereReasignacionEdicion =
    usuarioEditando != null && !formulario.activo && ordenesAbiertasEdicion > 0;

  const sustitutosEdicion = requiereReasignacionEdicion
    ? usuarios.filter(
        (candidato) =>
          candidato.activo &&
          Number(candidato.id_usuario) !== Number(usuarioEditando.id_usuario) &&
          ROLES_OPERATIVOS.includes(normalizarRol(candidato.rol))
      )
    : [];

  if (viendoRoles)
    return (
      <>
        <button
          type="button"
          className="usu-volver"
          onClick={() => {
            setViendoRoles(false);
            setRecarga((v) => v + 1);
          }}
        >
          <svg
            width="17"
            height="17"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="m12 19-7-7 7-7" />
            <path d="M19 12H5" />
          </svg>
          Volver a usuarios
        </button>
        <Configuracion token={token} soloRoles />
      </>
    );

  return (
    <div className="cfg-pagina usu-pagina">
      <div className="inv-encabezado">
        <div className="inv-encabezado-texto">
          <h1>Usuarios</h1>
          <p>Administre las cuentas, roles, permisos de inventario y asignaciones de acceso.</p>
        </div>

        <div className="inv-acciones">
          <button
            type="button"
            className="btn btn-lg btn-icono"
            title="Actualizar usuarios"
            aria-label="Actualizar usuarios"
            disabled={cargando}
            onClick={() => setRecarga((valor) => valor + 1)}
          >
            <RefreshCw size={17} />
          </button>

          <button
            type="button"
            className="btn btn-lg btn-contorno"
            onClick={() => setViendoRoles(true)}
          >
            Gestionar roles
          </button>

          <button
            type="button"
            className="btn btn-lg btn-primario"
            disabled={cargando || Boolean(error)}
            onClick={abrirRegistro}
          >
            <Plus size={17} />
            Registrar usuario
          </button>
        </div>
      </div>

      {mensaje && <Notificacion tipo="exito">{mensaje}</Notificacion>}

      <TablaUsuarios
        busqueda={busqueda}
        onBusqueda={(valor) => {
          setBusqueda(valor);
          setPagina(1);
        }}
        filtros={filtrosUsuarios}
        onFiltro={(campo, valor) => {
          setFiltrosUsuarios((anterior) => ({ ...anterior, [campo]: valor }));
          setPagina(1);
        }}
        hayFiltros={hayFiltrosUsuarios}
        onLimpiar={() => {
          setBusqueda('');
          setFiltrosUsuarios({ rol: '', sede: '', estado: '' });
          setPagina(1);
        }}
        opciones={opciones}
        cargando={cargando}
        error={error}
        visibles={visibles}
        paginaActual={paginaActual}
        total={total}
        limite={limite}
        idUsuarioActual={usuarioActual?.idUsuario}
        onEditar={abrirEdicion}
        onBaja={setUsuarioBaja}
        onPagina={setPagina}
        onLimite={(valor) => {
          setLimite(valor);
          setPagina(1);
        }}
      />

      {usuarioBaja && (
        <BajaUsuario
          usuario={usuarioBaja}
          usuarios={usuarios}
          token={token}
          onCerrar={() => setUsuarioBaja(null)}
          onCompletada={(resultado) => {
            setUsuarioBaja(null);
            setMensaje(resultado.message);
            setRecarga((valor) => valor + 1);
          }}
        />
      )}

      <dialog
        ref={dialogoRef}
        className="cfg-dialogo usu-dialogo"
        aria-labelledby="usu-modal-titulo"
        onCancel={(evento) => {
          evento.preventDefault();
          cerrarModal();
        }}
      >
        {modalAbierto && (
          <>
            <h2 id="usu-modal-titulo">
              {usuarioEditando ? 'Editar usuario' : 'Registrar usuario'}
            </h2>

            {errorFormulario && (
              <Notificacion tipo="error" alCerrar={() => setErrorFormulario('')}>
                {errorFormulario}
              </Notificacion>
            )}

            <FormularioUsuario
              formulario={formulario}
              opciones={opciones}
              usuarioEditando={usuarioEditando}
              guardando={guardando}
              esSuperadministrador={esSuperadministrador}
              editandoCuentaPropia={editandoCuentaPropia}
              requiereReasignacion={requiereReasignacionEdicion}
              ordenesAbiertas={ordenesAbiertasEdicion}
              idTecnicoSustituto={idTecnicoSustituto}
              sustitutos={sustitutosEdicion}
              onCampo={cambiarCampo}
              onFormulario={setFormulario}
              onSustituto={setIdTecnicoSustituto}
              onGuardar={guardar}
              onCancelar={cerrarModal}
            />
          </>
        )}
      </dialog>
    </div>
  );
}
