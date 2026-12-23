import { useEffect, useRef, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { solicitarMateriales } from '../../services/materialesCursosService';
import { periodoTexto } from './utilidadesMateriales';
import { MensajeMateriales } from './ControlesMateriales';
import { useMateriales } from './useMateriales';
import { useConfirmacion } from '../../hooks/useConfirmacion';

const SECCIONES = {
  periodos: {
    titulo: 'Cuatrimestres',
    singular: 'cuatrimestre',
    texto:
      'Abra o cierre los períodos de solicitudes. Un período cerrado impide crear, editar o enviar borradores, pero permite revisar solicitudes ya enviadas.',
  },
  carreras: {
    titulo: 'Carreras',
    singular: 'carrera',
    texto:
      'Administre las carreras que pueden solicitar materiales. Los códigos iniciales proceden de la hoja Totales del Excel; valídelos con Coordinación.',
  },
  accesos: {
    titulo: 'Acceso por carrera y sede',
    singular: 'asignación',
    texto:
      'El Superadministrador tiene acceso global; los demás usuarios requieren una asignación. Solicitar permite crear y gestionar solicitudes propias; Revisar permite consultar, aprobar, devolver y consolidar las de la carrera y sede asignadas.',
  },
};

const PERIODO_NUEVO = { anio: '2027', cuatrimestre: '1', abierto: false };
const CARRERA_NUEVA = { codigo: '', nombre: '', activo: true };
const PERMISO_NUEVO = {
  id_usuario: '',
  codigo_carrera: '',
  id_sede: '',
  puede_solicitar: true,
  puede_revisar: false,
};

function Casilla({ titulo, checked, onChange }) {
  return (
    <label className="cfg-campo cfg-campo-casilla">
      <span className="mod-etiqueta">{titulo}</span>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

function Campo({ titulo, children }) {
  return (
    <label className="cfg-campo">
      <span className="mod-etiqueta">
        {titulo}{' '}
        <span className="mod-requerido" aria-hidden="true">
          *
        </span>
      </span>
      {children}
    </label>
  );
}

export default function AdministracionMateriales({
  token,
  catalogos,
  recargarCatalogos,
  seccion = 'periodos',
  creando = false,
  alCerrarCreacion = () => {},
  recargaExterna = 0,
}) {
  const [recarga, setRecarga] = useState(0);
  const accesos = useMateriales(
    token,
    seccion === 'accesos' ? '/accesos' : '',
    recarga + recargaExterna
  );
  const [periodo, setPeriodo] = useState(PERIODO_NUEVO);
  const [carrera, setCarrera] = useState(CARRERA_NUEVA);
  const [editando, setEditando] = useState('');
  const [permiso, setPermiso] = useState(PERMISO_NUEVO);
  const [editandoAcceso, setEditandoAcceso] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [confirmar, dialogo] = useConfirmacion();
  const dialogoRef = useRef(null);
  const abierto = creando || Boolean(editando) || editandoAcceso;

  useEffect(() => {
    if (abierto) dialogoRef.current?.showModal();
    else dialogoRef.current?.close();
  }, [abierto]);

  function campo(setter, clave, valor) {
    setter((v) => ({ ...v, [clave]: valor }));
  }
  function cerrar() {
    setEditando('');
    setEditandoAcceso(false);
    setPeriodo(PERIODO_NUEVO);
    setCarrera(CARRERA_NUEVA);
    setPermiso(PERMISO_NUEVO);
    setError('');
    alCerrarCreacion();
  }
  async function operar(
    ruta,
    method,
    body,
    texto,
    { catalogo = false, cerrarDialogo = false } = {}
  ) {
    setOcupado(true);
    setError('');
    setMensaje('');
    try {
      await solicitarMateriales(token, ruta, { method, body });
      setMensaje(texto);
      if (cerrarDialogo) cerrar();
      if (catalogo) recargarCatalogos();
      else setRecarga((n) => n + 1);
    } catch (e) {
      setError(e.message);
    } finally {
      setOcupado(false);
    }
  }
  async function cambiarPeriodo(p) {
    const aceptado = await confirmar(
      p.abierto
        ? {
            titulo: `Cerrar ${periodoTexto(p)}`,
            texto: 'Se impedirá crear, editar o enviar solicitudes; la revisión podrá continuar.',
            textoAceptar: 'Cerrar período',
            peligro: true,
          }
        : {
            titulo: `Abrir ${periodoTexto(p)}`,
            texto: 'Los usuarios autorizados podrán preparar y enviar solicitudes.',
            textoAceptar: 'Abrir período',
          }
    );
    if (!aceptado) return;
    operar(`/periodos/${p.id_periodo}`, 'PATCH', { abierto: !p.abierto }, 'Período actualizado.', {
      catalogo: true,
    });
  }
  async function quitarAcceso(a) {
    const aceptado = await confirmar({
      titulo: 'Quitar acceso',
      texto: `¿Quitar el acceso de ${a.usuario} a ${a.carrera} / ${a.sede}?`,
      textoAceptar: 'Quitar acceso',
      peligro: true,
    });
    if (!aceptado) return;
    operar(
      `/accesos/${a.id_usuario}/${encodeURIComponent(a.codigo_carrera)}/${a.id_sede}`,
      'DELETE',
      undefined,
      'Asignación eliminada.'
    );
  }
  function enviar(e) {
    e.preventDefault();
    if (seccion === 'periodos') {
      operar('/periodos', 'POST', periodo, 'Período registrado.', {
        catalogo: true,
        cerrarDialogo: true,
      });
    } else if (seccion === 'carreras') {
      operar(
        editando ? `/carreras/${encodeURIComponent(editando)}` : '/carreras',
        editando ? 'PUT' : 'POST',
        carrera,
        'Carrera guardada.',
        { catalogo: true, cerrarDialogo: true }
      );
    } else {
      operar(
        '/accesos',
        'POST',
        permiso,
        'Asignación guardada. El usuario deberá actualizar su sesión o recargar la página para ver el menú.',
        { cerrarDialogo: true }
      );
    }
  }

  const info = SECCIONES[seccion];
  const titulosDialogo = {
    periodos: 'Agregar cuatrimestre',
    carreras: editando ? 'Editar carrera' : 'Agregar carrera',
    accesos: editandoAcceso ? 'Editar asignación' : 'Agregar asignación',
  };
  const filas = {
    periodos: catalogos.periodos,
    carreras: catalogos.carreras,
    accesos: accesos.data?.accesos || [],
  }[seccion];
  const columnas = {
    periodos: ['Período', 'Recepción de solicitudes'],
    carreras: ['Código', 'Carrera', 'Estado'],
    accesos: ['Usuario', 'Carrera', 'Sede', 'Solicitar', 'Revisar'],
  }[seccion];

  function fila(item) {
    if (seccion === 'periodos') {
      return (
        <tr key={item.id_periodo}>
          <td>{periodoTexto(item)}</td>
          <td>
            <span className={`mod-insignia ${item.abierto ? 'mod-insignia-verde' : ''}`}>
              {item.abierto ? 'Abierto' : 'Cerrado'}
            </span>
          </td>
          <td className="cfg-columna-acciones">
            <div className="cfg-acciones-fila">
              <button
                type="button"
                className="btn btn-secundario btn-sm"
                disabled={ocupado}
                onClick={() => cambiarPeriodo(item)}
              >
                {item.abierto ? 'Cerrar' : 'Abrir'}
              </button>
            </div>
          </td>
        </tr>
      );
    }
    if (seccion === 'carreras') {
      return (
        <tr key={item.codigo}>
          <td>{item.codigo}</td>
          <td>{item.nombre}</td>
          <td>
            <span className={`mod-insignia ${item.activo ? 'mod-insignia-verde' : ''}`}>
              {item.activo ? 'Activa' : 'Inactiva'}
            </span>
          </td>
          <td className="cfg-columna-acciones">
            <div className="cfg-acciones-fila">
              <button
                type="button"
                className="cfg-icono"
                title="Editar"
                aria-label={`Editar ${item.nombre}`}
                disabled={ocupado}
                onClick={() => {
                  setEditando(item.codigo);
                  setCarrera({ codigo: item.codigo, nombre: item.nombre, activo: item.activo });
                }}
              >
                <Pencil size={16} />
              </button>
            </div>
          </td>
        </tr>
      );
    }
    return (
      <tr key={`${item.id_usuario}-${item.codigo_carrera}-${item.id_sede}`}>
        <td>{item.usuario}</td>
        <td>{item.carrera}</td>
        <td>{item.sede}</td>
        <td>{item.puede_solicitar ? 'Sí' : 'No'}</td>
        <td>{item.puede_revisar ? 'Sí' : 'No'}</td>
        <td className="cfg-columna-acciones">
          <div className="cfg-acciones-fila">
            <button
              type="button"
              className="cfg-icono"
              title="Editar"
              aria-label={`Editar la asignación de ${item.usuario}`}
              disabled={ocupado}
              onClick={() => {
                setEditandoAcceso(true);
                setPermiso({
                  id_usuario: String(item.id_usuario),
                  codigo_carrera: item.codigo_carrera,
                  id_sede: String(item.id_sede),
                  puede_solicitar: item.puede_solicitar,
                  puede_revisar: item.puede_revisar,
                });
              }}
            >
              <Pencil size={16} />
            </button>
            <button
              type="button"
              className="cfg-icono cfg-icono-rojo"
              title="Quitar acceso"
              aria-label={`Quitar la asignación de ${item.usuario}`}
              disabled={ocupado}
              onClick={() => quitarAcceso(item)}
            >
              <Trash2 size={16} />
            </button>
          </div>
        </td>
      </tr>
    );
  }

  return (
    <>
      <div className="cfg-seccion-encabezado">
        <h2>{info.titulo}</h2>
        <p>{info.texto}</p>
      </div>
      {!abierto && <MensajeMateriales error={error} mensaje={mensaje} />}
      {abierto && <MensajeMateriales mensaje={mensaje} />}
      <section className="inv-contenedor" aria-label={info.titulo}>
        {seccion === 'accesos' && accesos.cargando && (
          <div className="cfg-mensaje" role="status">
            Cargando usuarios y asignaciones…
          </div>
        )}
        {seccion === 'accesos' && accesos.error && (
          <div className="cfg-mensaje">
            <MensajeMateriales error={accesos.error} />
            <button
              type="button"
              className="btn btn-secundario"
              onClick={() => setRecarga((n) => n + 1)}
            >
              Reintentar
            </button>
          </div>
        )}
        {(seccion !== 'accesos' || accesos.data) && (
          <div className="inv-tabla-contenedor">
            <table className="inv-tabla">
              <thead>
                <tr>
                  {columnas.map((titulo) => (
                    <th key={titulo} scope="col">
                      {titulo}
                    </th>
                  ))}
                  <th scope="col" className="cfg-columna-acciones">
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody>
                {filas.length === 0 ? (
                  <tr>
                    <td colSpan={columnas.length + 1} className="cfg-vacio">
                      No se encontraron registros.
                    </td>
                  </tr>
                ) : (
                  filas.map(fila)
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <dialog
        ref={dialogoRef}
        className="cfg-dialogo"
        aria-labelledby="mat-modal-titulo"
        onCancel={(e) => {
          e.preventDefault();
          cerrar();
        }}
      >
        {abierto && (
          <form onSubmit={enviar}>
            <h2 id="mat-modal-titulo">{titulosDialogo[seccion]}</h2>
            <MensajeMateriales error={error} />
            <fieldset className="cfg-formulario" disabled={ocupado}>
              {seccion === 'periodos' && (
                <>
                  <Campo titulo="Año">
                    <input
                      type="number"
                      min="2000"
                      max="2100"
                      step="1"
                      required
                      autoFocus
                      value={periodo.anio}
                      onChange={(e) => campo(setPeriodo, 'anio', e.target.value)}
                    />
                  </Campo>
                  <Campo titulo="Cuatrimestre">
                    <select
                      value={periodo.cuatrimestre}
                      onChange={(e) => campo(setPeriodo, 'cuatrimestre', e.target.value)}
                    >
                      <option value="1">I</option>
                      <option value="2">II</option>
                      <option value="3">III</option>
                    </select>
                  </Campo>
                  <Casilla
                    titulo="Abrir para solicitudes"
                    checked={periodo.abierto}
                    onChange={(v) => campo(setPeriodo, 'abierto', v)}
                  />
                </>
              )}
              {seccion === 'carreras' && (
                <>
                  <Campo titulo="Código">
                    <input
                      required
                      autoFocus={!editando}
                      maxLength={12}
                      pattern="[A-Za-z0-9_-]+"
                      value={carrera.codigo}
                      onChange={(e) => campo(setCarrera, 'codigo', e.target.value)}
                      readOnly={Boolean(editando)}
                    />
                  </Campo>
                  <Campo titulo="Nombre">
                    <input
                      required
                      autoFocus={Boolean(editando)}
                      maxLength={150}
                      value={carrera.nombre}
                      onChange={(e) => campo(setCarrera, 'nombre', e.target.value)}
                    />
                  </Campo>
                  <Casilla
                    titulo="Activa"
                    checked={carrera.activo}
                    onChange={(v) => campo(setCarrera, 'activo', v)}
                  />
                </>
              )}
              {seccion === 'accesos' && (
                <>
                  <Campo titulo="Usuario">
                    <select
                      required
                      disabled={editandoAcceso}
                      value={permiso.id_usuario}
                      onChange={(e) => campo(setPermiso, 'id_usuario', e.target.value)}
                    >
                      <option value="">Seleccionar usuario</option>
                      {(accesos.data?.usuarios || []).map((u) => (
                        <option key={u.id_usuario} value={u.id_usuario}>
                          {u.nombre_completo} · {u.correo_institucional}
                        </option>
                      ))}
                    </select>
                  </Campo>
                  <Campo titulo="Carrera">
                    <select
                      required
                      disabled={editandoAcceso}
                      value={permiso.codigo_carrera}
                      onChange={(e) => campo(setPermiso, 'codigo_carrera', e.target.value)}
                    >
                      <option value="">Seleccionar carrera</option>
                      {catalogos.carreras.map((c) => (
                        <option key={c.codigo} value={c.codigo}>
                          {c.nombre}
                          {!c.activo ? ' · Inactiva' : ''}
                        </option>
                      ))}
                    </select>
                  </Campo>
                  <Campo titulo="Sede">
                    <select
                      required
                      disabled={editandoAcceso}
                      value={permiso.id_sede}
                      onChange={(e) => campo(setPermiso, 'id_sede', e.target.value)}
                    >
                      <option value="">Seleccionar sede</option>
                      {catalogos.sedes.map((s) => (
                        <option key={s.id_sede} value={s.id_sede}>
                          {s.nombre}
                        </option>
                      ))}
                    </select>
                  </Campo>
                  <Casilla
                    titulo="Permitir solicitar"
                    checked={permiso.puede_solicitar}
                    onChange={(v) => campo(setPermiso, 'puede_solicitar', v)}
                  />
                  <Casilla
                    titulo="Permitir revisar y consolidar"
                    checked={permiso.puede_revisar}
                    onChange={(v) => campo(setPermiso, 'puede_revisar', v)}
                  />
                </>
              )}
            </fieldset>
            <div className="cfg-modal-acciones mod-acciones">
              <button
                type="button"
                className="btn btn-secundario"
                disabled={ocupado}
                onClick={cerrar}
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="btn btn-primario"
                disabled={
                  ocupado ||
                  (seccion === 'accesos' && !permiso.puede_solicitar && !permiso.puede_revisar)
                }
              >
                {ocupado ? 'Guardando...' : 'Guardar'}
              </button>
            </div>
          </form>
        )}
      </dialog>
      {dialogo}
    </>
  );
}
