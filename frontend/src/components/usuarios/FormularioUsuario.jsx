import AsignacionAcceso from './AsignacionAcceso';
import { PERMISOS_INVENTARIO } from '../../utils/permisosInventarioUsuarios';

export default function FormularioUsuario({
  formulario,
  opciones,
  usuarioEditando,
  guardando,
  esSuperadministrador,
  editandoCuentaPropia,
  requiereReasignacion,
  ordenesAbiertas,
  idTecnicoSustituto,
  sustitutos,
  onCampo,
  onFormulario,
  onSustituto,
  onGuardar,
  onCancelar,
}) {
  return (
    <form className="mod-formulario-bloques" onSubmit={onGuardar}>
      <fieldset className="cfg-formulario usu-formulario" disabled={guardando}>
        <section className="mod-bloque">
          <h3 className="mod-bloque-titulo">
            <span className="mod-bloque-numero" aria-hidden="true">
              1
            </span>
            Datos de la cuenta
          </h3>
          <label className="cfg-campo usu-dato-basico">
            <span className="mod-etiqueta">
              Nombre completo{' '}
              <span className="mod-requerido" aria-hidden="true">
                *
              </span>
            </span>
            <input
              type="text"
              required
              maxLength={150}
              autoFocus
              autoComplete="off"
              value={formulario.nombre_completo}
              onChange={(e) => onCampo('nombre_completo', e.target.value)}
            />
          </label>

          <label className="cfg-campo usu-dato-basico">
            <span className="mod-etiqueta">
              Correo electrónico{' '}
              <span className="mod-requerido" aria-hidden="true">
                *
              </span>
            </span>
            <input
              type="email"
              required
              maxLength={150}
              autoComplete="off"
              value={formulario.correo_institucional}
              onChange={(e) => onCampo('correo_institucional', e.target.value)}
            />
          </label>

          <div className="usu-dos-columnas">
            <label className="cfg-campo">
              <span className="mod-etiqueta">
                Rol{' '}
                <span className="mod-requerido" aria-hidden="true">
                  *
                </span>
              </span>
              <select
                required
                disabled={editandoCuentaPropia}
                value={formulario.id_rol}
                onChange={(e) => onCampo('id_rol', e.target.value)}
              >
                <option value="">Seleccione un rol</option>

                {opciones.roles.map((rol) => (
                  <option key={rol.id_rol} value={rol.id_rol}>
                    {rol.nombre}
                  </option>
                ))}
              </select>
            </label>

            <label className="cfg-campo">
              <span className="mod-etiqueta">
                Estado de la cuenta{' '}
                <span className="mod-requerido" aria-hidden="true">
                  *
                </span>
              </span>
              <select
                disabled={editandoCuentaPropia}
                value={formulario.activo ? 'activa' : 'inactiva'}
                onChange={(e) => {
                  const activa = e.target.value === 'activa';
                  onCampo('activo', activa);
                  if (activa) onSustituto('');
                }}
              >
                <option value="activa">Activa</option>
                <option value="inactiva">Inactiva</option>
              </select>
            </label>
          </div>

          {requiereReasignacion && (
            <label className="cfg-campo">
              <span>
                Reasignar{' '}
                {ordenesAbiertas === 1 ? '1 orden abierta' : `${ordenesAbiertas} órdenes abiertas`}{' '}
                a{' '}
                <span className="mod-requerido" aria-hidden="true">
                  *
                </span>
              </span>
              <select
                required
                value={idTecnicoSustituto}
                onChange={(e) => onSustituto(e.target.value)}
              >
                <option value="">Seleccione un usuario activo autorizado</option>
                {sustitutos.map((candidato) => (
                  <option key={candidato.id_usuario} value={candidato.id_usuario}>
                    {candidato.nombre_completo} ({candidato.rol})
                  </option>
                ))}
              </select>
              <small>
                Solo se reasignan las órdenes en proceso o pendientes de repuesto (RN15). Las
                órdenes completadas conservan su autoría histórica.
              </small>
            </label>
          )}

          {editandoCuentaPropia && (
            <p className="usu-ayuda">
              No puede desactivar su propia cuenta ni cambiar su propio rol desde esta pantalla.
            </p>
          )}

          {!usuarioEditando && (
            <label className="cfg-campo">
              <span className="mod-etiqueta">
                Contraseña inicial{' '}
                <span className="mod-requerido" aria-hidden="true">
                  *
                </span>
              </span>
              <input
                type="password"
                required
                minLength={12}
                maxLength={72}
                autoComplete="new-password"
                value={formulario.contrasena}
                onChange={(e) => onCampo('contrasena', e.target.value)}
              />
              <small>
                Mínimo 12 caracteres y máximo 72 bytes. Los caracteres con tildes pueden ocupar más
                de un byte.
              </small>
            </label>
          )}
        </section>

        <section className="mod-bloque">
          <h3 className="mod-bloque-titulo">
            <span className="mod-bloque-numero" aria-hidden="true">
              2
            </span>
            Permisos
          </h3>
          <label className="cfg-campo">
            <span className="mod-etiqueta">
              Permisos de inventario{' '}
              <span className="mod-requerido" aria-hidden="true">
                *
              </span>
            </span>

            <select
              required
              disabled={esSuperadministrador}
              value={esSuperadministrador ? 'edicion' : formulario.permiso_inventario}
              onChange={(e) => onCampo('permiso_inventario', e.target.value)}
            >
              {PERMISOS_INVENTARIO.map((permiso) => (
                <option key={permiso.valor} value={permiso.valor}>
                  {permiso.nombre}
                </option>
              ))}
            </select>

            <small>
              {esSuperadministrador
                ? 'El Superadministrador conserva acceso completo.'
                : 'La edición incluye modificar equipos, trasladarlos y cambiar su estado.'}
            </small>
          </label>

          <label
            className={`usu-permiso${esSuperadministrador || formulario.puede_eliminar_equipos ? ' usu-permiso-activo' : ''}`}
          >
            <input
              type="checkbox"
              checked={esSuperadministrador || formulario.puede_eliminar_equipos}
              disabled={esSuperadministrador}
              aria-describedby="usu-permiso-eliminar-ayuda"
              onChange={(e) => onCampo('puede_eliminar_equipos', e.target.checked)}
            />
            <span className="usu-permiso-contenido">
              <strong>Eliminar y restaurar equipos</strong>
              <small id="usu-permiso-eliminar-ayuda">
                {esSuperadministrador
                  ? 'El Superadministrador tiene este permiso habilitado de forma permanente.'
                  : 'Permite retirar y recuperar equipos de los laboratorios asignados. Sus datos, fotos e historiales se conservan.'}
              </small>
            </span>
            <span className="usu-permiso-estado" aria-hidden="true">
              {esSuperadministrador || formulario.puede_eliminar_equipos
                ? 'Habilitado'
                : 'Deshabilitado'}
            </span>
          </label>
        </section>

        <AsignacionAcceso
          formulario={formulario}
          opciones={opciones}
          esSuperadministrador={esSuperadministrador}
          onFormulario={onFormulario}
        />
      </fieldset>

      <div className="cfg-modal-acciones mod-acciones">
        <button
          type="button"
          className="btn btn-secundario"
          disabled={guardando}
          onClick={onCancelar}
        >
          Cancelar
        </button>

        <button type="submit" className="btn btn-primario" disabled={guardando}>
          {guardando ? 'Guardando...' : 'Guardar'}
        </button>
      </div>
    </form>
  );
}
