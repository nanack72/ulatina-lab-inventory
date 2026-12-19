import { useState } from 'react';
import { solicitarMateriales } from '../../services/materialesCursosService';
import { periodoTexto } from './utilidadesMateriales';
import { MensajeMateriales } from './ControlesMateriales';
import { useMateriales } from './useMateriales';
import { useConfirmacion } from '../../hooks/useConfirmacion';

export default function AdministracionMateriales({ token, catalogos, recargarCatalogos }) {
  const [recarga, setRecarga] = useState(0);
  const accesos = useMateriales(token, '/accesos', recarga);
  const [periodo, setPeriodo] = useState({ anio: '2027', cuatrimestre: '1', abierto: false });
  const [carrera, setCarrera] = useState({ codigo: '', nombre: '', activo: true });
  const [editando, setEditando] = useState('');
  const [permiso, setPermiso] = useState({
    id_usuario: '',
    codigo_carrera: '',
    id_sede: '',
    puede_solicitar: true,
    puede_revisar: false,
  });
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [confirmar, dialogo] = useConfirmacion();
  function campo(setter, clave, valor) {
    setter((v) => ({ ...v, [clave]: valor }));
  }
  async function operar(ruta, method, body, texto, { catalogo = false, despues } = {}) {
    setOcupado(true);
    setError('');
    setMensaje('');
    try {
      await solicitarMateriales(token, ruta, { method, body });
      setMensaje(texto);
      despues?.();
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
  function limpiarCarrera() {
    setEditando('');
    setCarrera({ codigo: '', nombre: '', activo: true });
  }
  return (
    <div className="mc-panel">
      <div className="mc-cabecera">
        <div>
          <h2>Configuración de materiales</h2>
          <p>
            Gestione los períodos, las carreras y los permisos propios de este módulo. Los permisos
            del inventario no se modifican.
          </p>
        </div>
      </div>
      <MensajeMateriales error={error} mensaje={mensaje} />
      <section className="mc-bloque">
        <h3>Cuatrimestres</h3>
        <p>
          Un período cerrado impide crear, editar o enviar borradores, pero permite revisar
          solicitudes ya enviadas.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            operar('/periodos', 'POST', periodo, 'Período registrado.', { catalogo: true });
          }}
        >
          <fieldset disabled={ocupado} className="mc-grid mc-filtros">
            <label>
              Año
              <input
                type="number"
                min="2000"
                max="2100"
                step="1"
                required
                value={periodo.anio}
                onChange={(e) => campo(setPeriodo, 'anio', e.target.value)}
              />
            </label>
            <label>
              Cuatrimestre
              <select
                value={periodo.cuatrimestre}
                onChange={(e) => campo(setPeriodo, 'cuatrimestre', e.target.value)}
              >
                <option value="1">I</option>
                <option value="2">II</option>
                <option value="3">III</option>
              </select>
            </label>
            <label className="mc-check">
              <input
                type="checkbox"
                checked={periodo.abierto}
                onChange={(e) => campo(setPeriodo, 'abierto', e.target.checked)}
              />{' '}
              Abrir para solicitudes
            </label>
            <button className="btn btn-primario" type="submit">
              Crear período
            </button>
          </fieldset>
        </form>
        <div className="mc-tabla-wrap">
          <table className="mc-tabla">
            <thead>
              <tr>
                <th>Período</th>
                <th>Recepción de solicitudes</th>
                <th>Acción</th>
              </tr>
            </thead>
            <tbody>
              {catalogos.periodos.map((p) => (
                <tr key={p.id_periodo}>
                  <td>{periodoTexto(p)}</td>
                  <td>{p.abierto ? 'Abierto' : 'Cerrado'}</td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-secundario btn-sm"
                      disabled={ocupado}
                      onClick={() => cambiarPeriodo(p)}
                    >
                      {p.abierto ? 'Cerrar' : 'Abrir'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="mc-bloque">
        <h3>Carreras</h3>
        <p>
          Los códigos iniciales proceden de la hoja Totales del Excel. Valídelos con Coordinación
          antes de habilitar el módulo institucionalmente.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            operar(
              editando ? `/carreras/${encodeURIComponent(editando)}` : '/carreras',
              editando ? 'PUT' : 'POST',
              carrera,
              'Carrera guardada.',
              { catalogo: true, despues: limpiarCarrera }
            );
          }}
        >
          <fieldset disabled={ocupado} className="mc-grid mc-filtros">
            <label>
              Código
              <input
                required
                maxLength={12}
                pattern="[A-Za-z0-9_-]+"
                value={carrera.codigo}
                onChange={(e) => campo(setCarrera, 'codigo', e.target.value)}
                readOnly={Boolean(editando)}
              />
            </label>
            <label>
              Nombre
              <input
                required
                maxLength={150}
                value={carrera.nombre}
                onChange={(e) => campo(setCarrera, 'nombre', e.target.value)}
              />
            </label>
            <label className="mc-check">
              <input
                type="checkbox"
                checked={carrera.activo}
                onChange={(e) => campo(setCarrera, 'activo', e.target.checked)}
              />{' '}
              Activa
            </label>
            <div className="mc-acciones">
              <button className="btn btn-primario" type="submit">
                {editando ? 'Guardar cambios' : 'Agregar carrera'}
              </button>
              {editando && (
                <button type="button" className="btn btn-secundario" onClick={limpiarCarrera}>
                  Cancelar
                </button>
              )}
            </div>
          </fieldset>
        </form>
        <div className="mc-tabla-wrap">
          <table className="mc-tabla">
            <thead>
              <tr>
                <th>Código</th>
                <th>Carrera</th>
                <th>Estado</th>
                <th>Acción</th>
              </tr>
            </thead>
            <tbody>
              {catalogos.carreras.map((c) => (
                <tr key={c.codigo}>
                  <td>{c.codigo}</td>
                  <td>{c.nombre}</td>
                  <td>{c.activo ? 'Activa' : 'Inactiva'}</td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-secundario btn-sm"
                      disabled={ocupado}
                      onClick={() => {
                        setEditando(c.codigo);
                        setCarrera({ codigo: c.codigo, nombre: c.nombre, activo: c.activo });
                      }}
                    >
                      Editar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="mc-bloque">
        <h3>Acceso por carrera y sede</h3>
        <p>
          El Superadministrador tiene acceso global. Los demás usuarios requieren una asignación
          explícita: <strong>Solicitar</strong> permite crear y gestionar solicitudes propias;{' '}
          <strong>Revisar</strong> permite consultar, aprobar, devolver y consolidar las solicitudes
          de la carrera y sede asignadas. Un permiso no sustituye al otro.
        </p>
        {accesos.cargando && <p role="status">Cargando usuarios y asignaciones…</p>}
        {accesos.error && (
          <>
            <MensajeMateriales error={accesos.error} />
            <button
              type="button"
              className="btn btn-secundario"
              onClick={() => setRecarga((n) => n + 1)}
            >
              Reintentar
            </button>
          </>
        )}
        {accesos.data && (
          <>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                operar(
                  '/accesos',
                  'POST',
                  permiso,
                  'Asignación guardada. El usuario deberá actualizar su sesión o recargar la página para ver el menú.'
                );
              }}
            >
              <fieldset disabled={ocupado} className="mc-grid">
                <label>
                  Usuario
                  <select
                    required
                    value={permiso.id_usuario}
                    onChange={(e) => campo(setPermiso, 'id_usuario', e.target.value)}
                  >
                    <option value="">Seleccionar usuario</option>
                    {accesos.data.usuarios.map((u) => (
                      <option key={u.id_usuario} value={u.id_usuario}>
                        {u.nombre_completo} · {u.correo_institucional}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Carrera
                  <select
                    required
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
                </label>
                <label>
                  Sede
                  <select
                    required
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
                </label>
                <label className="mc-check">
                  <input
                    type="checkbox"
                    checked={permiso.puede_solicitar}
                    onChange={(e) => campo(setPermiso, 'puede_solicitar', e.target.checked)}
                  />{' '}
                  Permitir solicitar
                </label>
                <label className="mc-check">
                  <input
                    type="checkbox"
                    checked={permiso.puede_revisar}
                    onChange={(e) => campo(setPermiso, 'puede_revisar', e.target.checked)}
                  />{' '}
                  Permitir revisar y consolidar
                </label>
                <button
                  type="submit"
                  className="btn btn-primario"
                  disabled={!permiso.puede_solicitar && !permiso.puede_revisar}
                >
                  Guardar asignación
                </button>
              </fieldset>
            </form>
            <div className="mc-tabla-wrap">
              <table className="mc-tabla">
                <thead>
                  <tr>
                    <th>Usuario</th>
                    <th>Carrera</th>
                    <th>Sede</th>
                    <th>Solicitar</th>
                    <th>Revisar</th>
                    <th>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {accesos.data.accesos.map((a) => (
                    <tr key={`${a.id_usuario}-${a.codigo_carrera}-${a.id_sede}`}>
                      <td>{a.usuario}</td>
                      <td>{a.carrera}</td>
                      <td>{a.sede}</td>
                      <td>{a.puede_solicitar ? 'Sí' : 'No'}</td>
                      <td>{a.puede_revisar ? 'Sí' : 'No'}</td>
                      <td>
                        <div className="mc-acciones">
                          <button
                            className="btn btn-secundario btn-sm"
                            type="button"
                            disabled={ocupado}
                            onClick={() =>
                              setPermiso({
                                id_usuario: String(a.id_usuario),
                                codigo_carrera: a.codigo_carrera,
                                id_sede: String(a.id_sede),
                                puede_solicitar: a.puede_solicitar,
                                puede_revisar: a.puede_revisar,
                              })
                            }
                          >
                            Editar
                          </button>
                          <button
                            className="btn btn-secundario btn-sm"
                            type="button"
                            disabled={ocupado}
                            onClick={async () => {
                              if (
                                await confirmar({
                                  titulo: 'Quitar acceso',
                                  texto: `¿Quitar el acceso de ${a.usuario} a ${a.carrera} / ${a.sede}?`,
                                  textoAceptar: 'Quitar acceso',
                                  peligro: true,
                                })
                              )
                                operar(
                                  `/accesos/${a.id_usuario}/${encodeURIComponent(a.codigo_carrera)}/${a.id_sede}`,
                                  'DELETE',
                                  undefined,
                                  'Asignación eliminada.'
                                );
                            }}
                          >
                            Quitar
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!accesos.data.accesos.length && <p>No hay asignaciones específicas registradas.</p>}
          </>
        )}
      </section>
      <MensajeMateriales error={error} mensaje={mensaje} />
      {dialogo}
    </div>
  );
}
