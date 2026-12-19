import { useState } from 'react';
import { solicitarMateriales } from '../../services/materialesCursosService';
import { useMateriales } from './useMateriales';
import { EstadoMateriales, MensajeMateriales } from './ControlesMateriales';
import {
  accionesEstado,
  CAMPOS_PARTIDA,
  centavosMonto,
  dinero,
  ESTADOS,
  fechaHora,
  periodoTexto,
} from './utilidadesMateriales';
import FormularioMateriales from './FormularioMateriales';

const textoValor = (v) =>
  v === true ? 'Sí' : v === false ? 'No' : v == null || v === '' ? '—' : String(v);
function CambiosEvento({ token, id, evento }) {
  const r = useMateriales(token, `/solicitudes/${id}/historial/${evento}`);
  if (r.cargando) return <p>Cargando cambios…</p>;
  if (r.error) return <MensajeMateriales error={r.error} />;
  const cambios = r.data?.cambios;
  if (!cambios) return <p>Sin datos adicionales.</p>;
  if (!cambios.antes || !cambios.despues)
    return <p>Partidas registradas: {cambios.partidas ?? '—'}.</p>;
  const campos = [...CAMPOS_PARTIDA, ['tiene_imagen', 'Imagen adjunta']];
  const diferencias = [];
  for (let i = 0; i < Math.max(cambios.antes.length, cambios.despues.length); i += 1) {
    const a = cambios.antes[i],
      d = cambios.despues[i];
    if (!a || !d) {
      diferencias.push({
        i,
        etiqueta: a ? 'Partida eliminada' : 'Partida agregada',
        antes: a?.nombre_material,
        despues: d?.nombre_material,
      });
      continue;
    }
    for (const [campo, etiqueta] of campos) {
      if (textoValor(a[campo]) !== textoValor(d[campo]))
        diferencias.push({ i, etiqueta, antes: a[campo], despues: d[campo] });
    }
  }
  return (
    <div className="mc-cambios">
      <p>
        Partidas antes: {cambios.partidas_antes} · Después: {cambios.partidas_despues}
      </p>
      {diferencias.length ? (
        diferencias.map((d, i) => (
          <div key={i}>
            <strong>
              Partida {d.i + 1} · {d.etiqueta}
            </strong>
            <p>
              {textoValor(d.antes)} → {textoValor(d.despues)}
            </p>
          </div>
        ))
      ) : (
        <p>Sin diferencias en los valores mostrados.</p>
      )}
    </div>
  );
}
function HistorialEvento({ token, id, evento }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <li className="mc-evento">
      <div>
        <strong>
          {evento.accion === 'estado'
            ? `${ESTADOS[evento.estado_anterior]} → ${ESTADOS[evento.estado_nuevo]}`
            : evento.accion === 'creacion'
              ? 'Creación del borrador'
              : 'Edición de partidas'}
        </strong>
        <small>
          {fechaHora(evento.creado_en)} · {evento.responsable} · Versión {evento.version}
        </small>
      </div>
      {evento.comentario && <p>{evento.comentario}</p>}
      {evento.tiene_cambios && (
        <>
          <button
            type="button"
            className="btn btn-secundario btn-sm"
            onClick={() => setAbierto((a) => !a)}
          >
            {abierto ? 'Ocultar cambios' : 'Ver cambios'}
          </button>
          {abierto && <CambiosEvento token={token} id={id} evento={evento.id_historial} />}
        </>
      )}
    </li>
  );
}
function enlaceSeguro(url) {
  try {
    const u = new URL(url);
    return ['http:', 'https:'].includes(u.protocol) ? u.href : null;
  } catch {
    return null;
  }
}
export default function DetalleMateriales({ token, usuario, catalogos, id, onVolver, onCambio }) {
  const [recarga, setRecarga] = useState(0);
  const [editar, setEditar] = useState(false);
  const [accion, setAccion] = useState('');
  const [comentario, setComentario] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');
  const r = useMateriales(token, `/solicitudes/${id}`, recarga);
  function recargar(texto) {
    setRecarga((v) => v + 1);
    setEditar(false);
    setAccion('');
    setComentario('');
    setMensaje(texto);
    setError('');
    onCambio();
  }
  if (r.cargando)
    return (
      <div className="mc-panel" role="status">
        Cargando solicitud…
      </div>
    );
  if (r.error || !r.data)
    return (
      <div className="mc-panel">
        <MensajeMateriales error={r.error || 'Solicitud no disponible.'} />
        <div className="mc-acciones">
          <button className="btn btn-secundario" onClick={onVolver}>
            Volver
          </button>
          <button className="btn btn-secundario" onClick={() => setRecarga((n) => n + 1)}>
            Reintentar
          </button>
        </div>
      </div>
    );
  const { solicitud: s, materiales, historial } = r.data;
  if (editar)
    return (
      <FormularioMateriales
        token={token}
        usuario={usuario}
        catalogos={catalogos}
        detalle={r.data}
        onVolver={() => setEditar(false)}
        onGuardado={() => recargar('Cambios guardados.')}
      />
    );
  const acciones = accionesEstado(s);
  const total = materiales.reduce((v, p) => v + centavosMonto(p.precio_total), 0n);
  async function cambiarEstado(e) {
    e.preventDefault();
    setOcupado(true);
    setError('');
    setMensaje('');
    try {
      await solicitarMateriales(token, `/solicitudes/${id}/estado`, {
        method: 'PATCH',
        body: { estado: accion, comentario, version: s.version },
      });
      recargar(`Estado actualizado: ${ESTADOS[accion]}.`);
    } catch (e) {
      setError(e.message);
    } finally {
      setOcupado(false);
    }
  }
  return (
    <div className="mc-panel">
      <div className="mc-cabecera">
        <div>
          <h2>
            Solicitud #{s.id_solicitud} <EstadoMateriales estado={s.estado} />
          </h2>
          <p>
            {s.carrera} · {s.sede} · {periodoTexto(s)}
          </p>
        </div>
        <div className="mc-acciones">
          <button className="btn btn-secundario" onClick={onVolver} disabled={ocupado}>
            Volver a solicitudes
          </button>
          {s.puede_editar && s.abierto && ['borrador', 'devuelta'].includes(s.estado) && (
            <button className="btn btn-contorno" onClick={() => setEditar(true)} disabled={ocupado}>
              Editar partidas
            </button>
          )}
          <button className="btn btn-secundario" onClick={() => recargar('')} disabled={ocupado}>
            Actualizar
          </button>
        </div>
      </div>
      <MensajeMateriales error={error} mensaje={mensaje} />
      <dl className="mc-datos">
        <div>
          <dt>Solicitante</dt>
          <dd>{s.nombre_solicitante}</dd>
        </div>
        <div>
          <dt>Registrada por</dt>
          <dd>{s.creado_por}</dd>
        </div>
        <div>
          <dt>Cuatrimestre</dt>
          <dd>
            {periodoTexto(s)}
            {!s.abierto ? ' · Cerrado' : ''}
          </dd>
        </div>
        <div>
          <dt>Moneda</dt>
          <dd>{s.moneda}</dd>
        </div>
        <div>
          <dt>Registro</dt>
          <dd>{fechaHora(s.creado_en)}</dd>
        </div>
        <div>
          <dt>Actualización</dt>
          <dd>{fechaHora(s.actualizado_en)}</dd>
        </div>
      </dl>
      <div className="mc-seccion">
        <h3>Materiales solicitados</h3>
        <p>{materiales.length} partidas</p>
      </div>
      <div className="mc-partidas-detalle">
        {materiales.map((m) => (
          <article key={m.id_detalle} className="mc-partida">
            <div className="mc-partida-cabecera">
              <h4>
                {m.orden}. {m.nombre_material}
              </h4>
              <strong>{dinero(m.precio_total, s.moneda)}</strong>
            </div>
            <dl className="mc-datos">
              <div>
                <dt>Materia</dt>
                <dd>{m.curso}</dd>
              </div>
              <div>
                <dt>Unidad y cantidad</dt>
                <dd>
                  {m.cantidad} {m.unidad_medida}
                </dd>
              </div>
              <div>
                <dt>Precio unitario</dt>
                <dd>{dinero(m.precio_unitario, s.moneda)}</dd>
              </div>
              <div>
                <dt>Posible proveedor</dt>
                <dd>{m.proveedor || '—'}</dd>
              </div>
              <div>
                <dt>Fecha estimada</dt>
                <dd>{m.fecha_estimada || '—'}</dd>
              </div>
            </dl>
            <p>
              <strong>Objetivo:</strong> {m.objetivo}
            </p>
            {m.observaciones && (
              <p>
                <strong>Observaciones:</strong> {m.observaciones}
              </p>
            )}
            {enlaceSeguro(m.enlace) && (
              <p>
                <a href={enlaceSeguro(m.enlace)} target="_blank" rel="noopener noreferrer">
                  Consultar enlace del producto
                </a>
              </p>
            )}
            {m.imagen_base64 && (
              <img
                className="mc-foto"
                src={`data:image/jpeg;base64,${m.imagen_base64}`}
                alt={`Referencia: ${m.nombre_material}`}
              />
            )}
          </article>
        ))}
      </div>
      <div className="mc-total">
        <div>
          <small>Monto total estimado · {s.moneda}</small>
          <strong>{dinero(total, s.moneda)}</strong>
        </div>
      </div>
      {acciones.length > 0 && (
        <form className="mc-bloque" onSubmit={cambiarEstado}>
          <h3>Gestionar solicitud</h3>
          <div className="mc-acciones">
            {acciones.map(([k, titulo]) => (
              <button
                type="button"
                key={k}
                className={`btn ${accion === k ? 'btn-primario' : 'btn-secundario'}`}
                onClick={() => {
                  setAccion(k);
                  setComentario('');
                  setError('');
                }}
                disabled={ocupado}
              >
                {titulo}
              </button>
            ))}
          </div>
          {accion && (
            <>
              <label>
                Comentario{' '}
                {['devuelta', 'cancelada'].includes(accion) ? '(obligatorio)' : '(opcional)'}
                <textarea
                  rows={3}
                  maxLength={2000}
                  required={['devuelta', 'cancelada'].includes(accion)}
                  value={comentario}
                  onChange={(e) => setComentario(e.target.value)}
                  disabled={ocupado}
                />
              </label>
              {accion === 'remitida' && (
                <p className="mc-mensaje">
                  Marque este estado solo después de remitir el consolidado por el medio
                  institucional. Esta acción no envía correos ni órdenes de compra.
                </p>
              )}
              <button className="btn btn-primario" type="submit" disabled={ocupado}>
                {ocupado ? 'Procesando…' : `Confirmar: ${ESTADOS[accion]}`}
              </button>
            </>
          )}
        </form>
      )}
      <section className="mc-seccion">
        <h3>Historial de la solicitud</h3>
        <p>Últimos 50 eventos, con fecha, responsable y cambios de estado o partidas.</p>
        <ol className="mc-historial">
          {historial.map((h) => (
            <HistorialEvento key={h.id_historial} token={token} id={id} evento={h} />
          ))}
        </ol>
      </section>
    </div>
  );
}
