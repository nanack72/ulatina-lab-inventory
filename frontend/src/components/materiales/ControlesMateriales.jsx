import { ESTADOS, periodoTexto } from './utilidadesMateriales';

export function EstadoMateriales({ estado }) {
  return <span className={`mc-estado mc-estado-${estado}`}>{ESTADOS[estado] || estado}</span>;
}
export function MensajeMateriales({ error, mensaje }) {
  if (error)
    return (
      <p className="mc-mensaje mc-error" role="alert">
        {error}
      </p>
    );
  if (mensaje)
    return (
      <p className="mc-mensaje" role="status">
        {mensaje}
      </p>
    );
  return null;
}
export function FiltroAlcance({
  catalogos,
  valor,
  cambiar,
  filtro = true,
  incluirEstado = false,
  bloquear = false,
}) {
  return (
    <div className="mc-grid mc-filtros">
      <label>
        Cuatrimestre
        <select
          value={valor.id_periodo}
          onChange={(e) => cambiar('id_periodo', e.target.value)}
          required={!filtro}
          disabled={bloquear}
        >
          <option value="">{filtro ? 'Todos los períodos' : 'Seleccionar período'}</option>
          {catalogos.periodos
            .filter((p) => filtro || p.abierto)
            .map((p) => (
              <option key={p.id_periodo} value={p.id_periodo}>
                {periodoTexto(p)}
                {!p.abierto ? ' · Cerrado' : ''}
              </option>
            ))}
        </select>
      </label>
      <label>
        Carrera
        <select
          value={valor.codigo_carrera}
          onChange={(e) => cambiar('codigo_carrera', e.target.value)}
          required={!filtro}
          disabled={bloquear}
        >
          <option value="">{filtro ? 'Todas las carreras' : 'Seleccionar carrera'}</option>
          {catalogos.carreras.map((c) => (
            <option key={c.codigo} value={c.codigo}>
              {c.nombre} ({c.codigo})
            </option>
          ))}
        </select>
      </label>
      <label>
        Sede
        <select
          value={valor.id_sede}
          onChange={(e) => cambiar('id_sede', e.target.value)}
          required={!filtro}
          disabled={bloquear}
        >
          <option value="">{filtro ? 'Todas las sedes' : 'Seleccionar sede'}</option>
          {catalogos.sedes.map((s) => (
            <option key={s.id_sede} value={s.id_sede}>
              {s.nombre}
            </option>
          ))}
        </select>
      </label>
      <label>
        Moneda
        <select
          value={valor.moneda}
          onChange={(e) => cambiar('moneda', e.target.value)}
          required={!filtro}
          disabled={bloquear}
        >
          {filtro && <option value="">Todas las monedas</option>}
          <option value="CRC">CRC · Colones</option>
          <option value="USD">USD · Dólares</option>
        </select>
      </label>
      {incluirEstado && (
        <label>
          Estado
          <select value={valor.estado} onChange={(e) => cambiar('estado', e.target.value)}>
            <option value="">Todos</option>
            {Object.entries(ESTADOS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}
