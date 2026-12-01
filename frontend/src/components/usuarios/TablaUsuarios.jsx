import { Search, Pencil, Trash2 } from 'lucide-react';
import Paginacion from '../inventario/Paginacion';
import Notificacion from '../comunes/Notificacion';

export default function TablaUsuarios({
  busqueda,
  onBusqueda,
  filtros,
  onFiltro,
  hayFiltros,
  onLimpiar,
  opciones,
  cargando,
  error,
  visibles,
  paginaActual,
  total,
  limite,
  idUsuarioActual,
  onEditar,
  onBaja,
  onPagina,
  onLimite,
}) {
  return (
    <section className="inv-contenedor" aria-label="Usuarios registrados">
      <div className="inv-barra-filtros">
        <label className="inv-buscador">
          <Search size={17} aria-hidden="true" />

          <input
            type="search"
            placeholder="Buscar por nombre, correo, rol o estado..."
            aria-label="Buscar usuarios"
            value={busqueda}
            onChange={(e) => onBusqueda(e.target.value)}
          />
        </label>

        <div className="inv-selectores usu-filtros-listado">
          <label>
            <span className="inv-sr-only">Filtrar usuarios por rol</span>
            <select
              className="usu-filtro-listado"
              value={filtros.rol}
              disabled={cargando}
              onChange={(evento) => onFiltro('rol', evento.target.value)}
            >
              <option value="">Todos los roles</option>
              {opciones.roles.map((rol) => (
                <option key={rol.id_rol} value={String(rol.id_rol)}>
                  {rol.nombre}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="inv-sr-only">Filtrar usuarios por sede</span>
            <select
              className="usu-filtro-listado"
              value={filtros.sede}
              disabled={cargando}
              onChange={(evento) => onFiltro('sede', evento.target.value)}
            >
              <option value="">Todas las sedes</option>
              {opciones.sedes.map((sede) => (
                <option key={sede.id_sede} value={String(sede.id_sede)}>
                  {sede.nombre}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="inv-sr-only">Filtrar usuarios por estado de la cuenta</span>
            <select
              className="usu-filtro-listado"
              value={filtros.estado}
              disabled={cargando}
              onChange={(evento) => onFiltro('estado', evento.target.value)}
            >
              <option value="">Todos los estados</option>
              <option value="activa">Activa</option>
              <option value="inactiva">Inactiva</option>
            </select>
          </label>
          {hayFiltros && (
            <button type="button" className="inv-limpiar" onClick={onLimpiar}>
              Limpiar filtros
            </button>
          )}
        </div>
      </div>

      {error ? (
        <Notificacion tipo="error">
          <span>{error}</span>
        </Notificacion>
      ) : cargando ? (
        <div className="cfg-mensaje" role="status">
          Cargando usuarios...
        </div>
      ) : (
        <>
          <div className="inv-tabla-contenedor">
            <table className="inv-tabla usu-tabla">
              <thead>
                <tr>
                  <th scope="col">Nombre</th>
                  <th scope="col">Correo</th>
                  <th scope="col">Rol</th>
                  <th scope="col">Estado</th>

                  <th scope="col" className="cfg-columna-acciones">
                    Acciones
                  </th>
                </tr>
              </thead>

              <tbody>
                {visibles.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="cfg-vacio">
                      No se encontraron usuarios.
                    </td>
                  </tr>
                ) : (
                  visibles.map((usuario) => (
                    <tr key={usuario.id_usuario}>
                      <td>{usuario.nombre_completo}</td>
                      <td>{usuario.correo_institucional}</td>
                      <td>{usuario.rol}</td>

                      <td>
                        <span
                          className={`usu-estado ${
                            usuario.activo ? 'usu-estado-activo' : 'usu-estado-inactivo'
                          }`}
                        >
                          {usuario.activo ? 'Activa' : 'Inactiva'}
                        </span>
                      </td>

                      <td className="cfg-columna-acciones">
                        <div className="cfg-acciones-fila">
                          <button
                            type="button"
                            className="cfg-icono"
                            title="Editar usuario"
                            aria-label={`Editar ${usuario.nombre_completo}`}
                            onClick={() => onEditar(usuario)}
                          >
                            <Pencil size={16} />
                          </button>
                          <button
                            type="button"
                            className="cfg-icono usu-accion-baja"
                            title={
                              Number(usuario.id_usuario) === Number(idUsuarioActual)
                                ? 'No puede dar de baja su propia cuenta'
                                : 'Eliminar o desactivar usuario'
                            }
                            aria-label={`Eliminar o desactivar ${usuario.nombre_completo}`}
                            disabled={Number(usuario.id_usuario) === Number(idUsuarioActual)}
                            onClick={() => onBaja(usuario)}
                          >
                            <Trash2 size={16} aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <Paginacion
            pagina={paginaActual}
            total={total}
            limite={limite}
            singular="usuario"
            plural="usuarios"
            onCambiar={onPagina}
            onCambiarLimite={onLimite}
          />
        </>
      )}
    </section>
  );
}
