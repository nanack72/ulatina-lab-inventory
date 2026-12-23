import { useRef, useState } from 'react';
import { Plus, Trash2, FileSpreadsheet, Upload, ImagePlus } from 'lucide-react';
import {
  consultaMateriales,
  descargarMateriales,
  solicitarMateriales,
} from '../../services/materialesCursosService';
import {
  centavosPartida,
  dinero,
  nuevaPartida,
  serializarPartidas,
  periodoTexto,
} from './utilidadesMateriales';
import { FiltroAlcance, MensajeMateriales } from './ControlesMateriales';
import { useConfirmacion } from '../../hooks/useConfirmacion';

function Campo({ titulo, valor, cambiar, max, requerido, multilinea, tipo = 'text', ...props }) {
  return (
    <label>
      {titulo}
      {requerido ? ' *' : ''}
      {multilinea ? (
        <textarea
          value={valor}
          onChange={(e) => cambiar(e.target.value)}
          maxLength={max}
          required={requerido}
          rows={2}
          {...props}
        />
      ) : (
        <input
          type={tipo}
          value={valor}
          onChange={(e) => cambiar(e.target.value)}
          maxLength={max}
          required={requerido}
          {...props}
        />
      )}
    </label>
  );
}
function Partida({ p, indice, moneda, cambiar, quitar, puedeQuitar, ocupado, onError }) {
  const editar = (campo) => (valor) => cambiar(p.clave, { [campo]: valor, errores: [] });
  async function foto(e) {
    const archivo = e.target.files?.[0];
    e.target.value = '';
    if (!archivo) return;
    if (
      archivo.size > 1024 * 1024 ||
      !['image/jpeg', 'image/png', 'image/webp'].includes(archivo.type)
    ) {
      onError('Seleccione una imagen JPG, PNG o WEBP de hasta 1 MB.');
      return;
    }
    try {
      const data = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(',')[1]);
        reader.onerror = reject;
        reader.readAsDataURL(archivo);
      });
      cambiar(p.clave, { imagen_base64: data, mime_vista: archivo.type, errores: [] });
    } catch {
      onError('No fue posible leer la fotografía.');
    }
  }
  return (
    <fieldset className="mc-partida" disabled={ocupado}>
      <legend>
        Material {indice + 1}
        {p.fila ? ` · Fila Excel ${p.fila}` : ''}
      </legend>
      <div className="mc-partida-cabecera">
        <strong>{p.nombre_material || 'Nueva partida'}</strong>
        <button
          className="btn btn-secundario btn-sm"
          type="button"
          onClick={() => quitar(p.clave)}
          disabled={!puedeQuitar}
        >
          <Trash2 size={15} /> Quitar
        </button>
      </div>
      {p.errores?.length > 0 && (
        <p className="mc-mensaje mc-error">Revisar: {p.errores.join(' ')}</p>
      )}
      <div className="mc-grid">
        <Campo
          titulo="Materia / curso"
          valor={p.curso}
          cambiar={editar('curso')}
          max={150}
          requerido
        />
        <Campo
          titulo="Nombre del material"
          valor={p.nombre_material}
          cambiar={editar('nombre_material')}
          max={255}
          requerido
        />
        <div className="mc-ancho">
          <Campo
            titulo="Descripción y objetivo"
            valor={p.objetivo}
            cambiar={editar('objetivo')}
            max={2000}
            requerido
            multilinea
          />
        </div>
        <Campo
          titulo="Unidad de medida"
          valor={p.unidad_medida}
          cambiar={editar('unidad_medida')}
          max={60}
          requerido
          list="mc-unidades"
        />
        <Campo
          titulo="Cantidad"
          valor={p.cantidad}
          cambiar={editar('cantidad')}
          tipo="number"
          min="0.001"
          max="1000000"
          step="0.001"
          requerido
        />
        <Campo
          titulo={`Precio unitario (${moneda})`}
          valor={p.precio_unitario}
          cambiar={editar('precio_unitario')}
          tipo="number"
          min="0"
          max="1000000000"
          step="0.01"
          requerido
        />
        <div className="mc-subtotal">
          <span>Subtotal estimado</span>
          <strong>{dinero(centavosPartida(p), moneda)}</strong>
        </div>
        <Campo
          titulo="Posible proveedor"
          valor={p.proveedor}
          cambiar={editar('proveedor')}
          max={200}
        />
        <Campo
          titulo="Fecha estimada de entrega"
          valor={p.fecha_estimada}
          cambiar={editar('fecha_estimada')}
          tipo="date"
          min="2000-01-01"
          max="2100-12-31"
        />
        <div className="mc-ancho">
          <Campo
            titulo="Enlace del producto"
            valor={p.enlace}
            cambiar={editar('enlace')}
            tipo="url"
            max={2000}
            placeholder="https://..."
          />
        </div>
        <div className="mc-ancho">
          <Campo
            titulo="Observaciones"
            valor={p.observaciones}
            cambiar={editar('observaciones')}
            max={2000}
            multilinea
          />
        </div>
      </div>
      <div className="mc-foto-control">
        {p.imagen_base64 && (
          <img
            className="mc-foto"
            alt={`Referencia del material ${indice + 1}`}
            src={`data:${p.mime_vista};base64,${p.imagen_base64}`}
          />
        )}
        <label className="mc-archivo">
          <ImagePlus size={17} />{' '}
          {p.imagen_base64 ? 'Cambiar fotografía' : 'Adjuntar imagen de referencia'}
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={foto} />
        </label>
        {p.imagen_base64 && (
          <button
            type="button"
            className="btn btn-secundario btn-sm"
            onClick={() => cambiar(p.clave, { imagen_base64: '' })}
          >
            Quitar fotografía
          </button>
        )}
        <small>Opcional · JPG, PNG o WEBP · hasta 1 MB antes de optimizar</small>
      </div>
    </fieldset>
  );
}

export default function FormularioMateriales({
  token,
  usuario,
  catalogos,
  detalle,
  importarExcel = false,
  onVolver,
  onGuardado,
}) {
  const [confirmar, dialogo] = useConfirmacion();
  const existente = detalle?.solicitud;
  const inicial = detalle?.materiales || [{}];
  const contador = useRef(inicial.length + 1);
  const [partidas, setPartidas] = useState(() => inicial.map((p, i) => nuevaPartida(i + 1, p)));
  const [alcance, setAlcance] = useState(() => ({
    id_periodo: String(
      existente?.id_periodo || catalogos.periodos.find((p) => p.abierto)?.id_periodo || ''
    ),
    codigo_carrera: String(existente?.codigo_carrera || ''),
    id_sede: String(existente?.id_sede || ''),
    moneda: existente?.moneda || 'CRC',
  }));
  const [nombre, setNombre] = useState(existente?.nombre_solicitante || usuario?.nombre || '');
  const [archivo, setArchivo] = useState(null);
  const [importado, setImportado] = useState(false);
  const [avisos, setAvisos] = useState([]);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const asignaciones = catalogos.asignaciones.filter((a) => a.puede_solicitar);
  const seleccionables = {
    ...catalogos,
    carreras: catalogos.carreras.filter(
      (c) =>
        c.activo && (catalogos.es_admin || asignaciones.some((a) => a.codigo_carrera === c.codigo))
    ),
    sedes: catalogos.sedes.filter(
      (s) =>
        catalogos.es_admin ||
        asignaciones.some(
          (a) =>
            String(a.id_sede) === String(s.id_sede) && a.codigo_carrera === alcance.codigo_carrera
        )
    ),
  };
  const completo =
    alcance.id_periodo && alcance.codigo_carrera && alcance.id_sede && alcance.moneda;
  const total = partidas.reduce((s, p) => s + centavosPartida(p), 0n);
  function cambiarAlcance(campo, valor) {
    setAlcance((a) => ({
      ...a,
      [campo]: valor,
      ...(campo === 'codigo_carrera' ? { id_sede: '' } : {}),
    }));
  }
  function cambiarPartida(clave, datos) {
    setPartidas((ps) => ps.map((p) => (p.clave === clave ? { ...p, ...datos } : p)));
  }
  function agregar() {
    const clave = contador.current++;
    setPartidas((ps) => (ps.length < 100 ? [...ps, nuevaPartida(clave)] : ps));
  }
  async function descartar() {
    const aceptado = await confirmar({
      titulo: 'Descartar partidas importadas',
      texto: '¿Descartar las partidas importadas y sus cambios?',
      textoAceptar: 'Descartar',
      peligro: true,
    });
    if (!aceptado) return;
    setPartidas([nuevaPartida(contador.current++)]);
    setImportado(false);
    setAvisos([]);
    setArchivo(null);
    setError('');
  }
  async function previsualizar() {
    if (!archivo || !completo) return;
    const hayDatos = partidas.some(
      (p) => p.nombre_material || p.curso || p.objetivo || p.imagen_base64 || p.precio_unitario
    );
    if (hayDatos) {
      const aceptado = await confirmar({
        titulo: 'Reemplazar partidas',
        texto: 'La vista previa reemplazará las partidas actuales sin guardar. ¿Continuar?',
        textoAceptar: 'Reemplazar',
        peligro: true,
      });
      if (!aceptado) return;
    }
    setOcupado(true);
    setError('');
    try {
      const data = await solicitarMateriales(
        token,
        `/importar/preview${consultaMateriales(alcance)}`,
        { method: 'POST', archivo }
      );
      setPartidas(data.materiales.map((p) => nuevaPartida(contador.current++, p)));
      setAvisos(data.avisos || []);
      setImportado(true);
      if (catalogos.es_admin && data.solicitante_sugerido) setNombre(data.solicitante_sugerido);
    } catch (e) {
      setError(e.message);
    } finally {
      setOcupado(false);
    }
  }
  async function plantilla() {
    setOcupado(true);
    setError('');
    try {
      await descargarMateriales(
        token,
        `/plantilla-institucional${consultaMateriales(alcance)}`,
        'Insumos para Cursos I Cuatri 2027.xlsx'
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setOcupado(false);
    }
  }
  async function guardar(e) {
    e.preventDefault();
    if (importarExcel && !importado) return;
    setError('');
    setOcupado(true);
    try {
      const materiales = serializarPartidas(partidas);
      const body = existente
        ? { version: existente.version, materiales }
        : { ...alcance, nombre_solicitante: nombre, materiales };
      // El límite JSON es 6 MB en la API: evita enviar cargas que ya sabemos que no caben.
      if (new Blob([JSON.stringify(body)]).size > 6 * 1024 * 1024)
        throw new Error(
          'La solicitud supera 6 MB antes de optimizar. Reduzca las fotografías o divida las partidas.'
        );
      const resultado = await solicitarMateriales(
        token,
        existente ? `/solicitudes/${existente.id_solicitud}` : '/solicitudes',
        { method: existente ? 'PUT' : 'POST', body }
      );
      onGuardado(resultado.id_solicitud);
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
            {existente
              ? `Editar solicitud #${existente.id_solicitud}`
              : importarExcel ? 'Importar materiales desde Excel' : 'Nueva solicitud de materiales'}
          </h2>
          <p>
            {existente
              ? 'Actualice las partidas antes de enviar nuevamente a revisión.'
              : importarExcel
                ? 'Seleccione el alcance, importe el Excel y revise las partidas antes de guardar.'
                : 'Una solicitud agrupa materiales de una carrera, sede, cuatrimestre, solicitante y moneda.'}
          </p>
        </div>
        <button
          type="button"
          className="btn btn-secundario"
          onClick={async () => {
            if (
              await confirmar({
                titulo: 'Salir sin guardar',
                texto: '¿Salir sin guardar los cambios?',
                textoAceptar: 'Salir',
                peligro: true,
              })
            )
              onVolver();
          }}
          disabled={ocupado}
        >
          Volver
        </button>
      </div>
      <MensajeMateriales error={error} />
      <form onSubmit={guardar}>
        <fieldset className="mc-bloque" disabled={ocupado}>
          <legend>Datos de la solicitud</legend>
          {existente ? (
            <dl className="mc-datos">
              <div>
                <dt>Solicitante</dt>
                <dd>{existente.nombre_solicitante}</dd>
              </div>
              <div>
                <dt>Carrera</dt>
                <dd>{existente.carrera}</dd>
              </div>
              <div>
                <dt>Sede</dt>
                <dd>{existente.sede}</dd>
              </div>
              <div>
                <dt>Período</dt>
                <dd>{periodoTexto(existente)}</dd>
              </div>
              <div>
                <dt>Moneda</dt>
                <dd>{existente.moneda}</dd>
              </div>
            </dl>
          ) : (
            <>
              <Campo
                titulo="Nombre del solicitante"
                valor={nombre}
                cambiar={setNombre}
                requerido
                max={150}
                readOnly={!catalogos.es_admin}
              />
              <FiltroAlcance
                catalogos={seleccionables}
                valor={alcance}
                cambiar={cambiarAlcance}
                filtro={false}
                bloquear={importado}
              />
              {importado && (
                <small>
                  El alcance queda fijo para esta importación. Para cambiarlo, descarte la vista
                  previa.
                </small>
              )}
            </>
          )}
        </fieldset>
        {!existente && importarExcel && (
          <fieldset className="mc-bloque" disabled={ocupado}>
            <legend>Importar desde Excel</legend>
            <p>
              Seleccione primero la carrera, sede, cuatrimestre y moneda. Use la hoja GENERAL con
              los encabezados institucionales en la fila 4. La vista previa no registra datos; debe
              guardar el borrador.
            </p>
            <div className="mc-acciones">
              <button
                type="button"
                className="btn btn-secundario"
                onClick={plantilla}
                disabled={!completo || ocupado}
              >
                <FileSpreadsheet size={17} /> Descargar plantilla
              </button>
              <label className="mc-archivo">
                <Upload size={17} /> {archivo ? archivo.name : 'Elegir Excel (.xlsx)'}
                <input
                  type="file"
                  accept=".xlsx"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f && f.size > 5 * 1024 * 1024) {
                      setError('El archivo supera 5 MB.');
                      setArchivo(null);
                    } else {
                      setArchivo(f || null);
                      setError('');
                    }
                    e.target.value = '';
                  }}
                />
              </label>
              <button
                type="button"
                className="btn btn-contorno"
                onClick={previsualizar}
                disabled={!archivo || !completo || ocupado}
              >
                Revisar archivo
              </button>
              {importado && (
                <button type="button" className="btn btn-secundario" onClick={descartar}>
                  Descartar importación
                </button>
              )}
            </div>
            {avisos.length > 0 && (
              <div className="mc-mensaje" role="status">
                <strong>Revise antes de guardar:</strong>
                <ul>
                  {avisos.map((a, i) => (
                    <li key={i}>{a}</li>
                  ))}
                </ul>
              </div>
            )}
          </fieldset>
        )}
        {(!importarExcel || importado) && (
          <>
            <datalist id="mc-unidades">
              {['Unidad', 'Metro', 'Caja', 'Paquete', 'Litro', 'Kilogramo', 'Juego', 'Rollo'].map(
                (u) => (
                  <option key={u} value={u} />
                )
              )}
            </datalist>
            <div className="mc-cabecera mc-seccion">
              <div>
                <h3>Partidas de materiales</h3>
                <p>Los precios son estimados. Los campos con * son obligatorios.</p>
              </div>
              <button
                type="button"
                className="btn btn-secundario"
                onClick={agregar}
                disabled={ocupado || partidas.length >= 100}
              >
                <Plus size={17} /> Agregar material
              </button>
            </div>
            {partidas.map((p, i) => (
              <Partida
                key={p.clave}
                p={p}
                indice={i}
                moneda={alcance.moneda}
                cambiar={cambiarPartida}
                quitar={(clave) => setPartidas((ps) => ps.filter((x) => x.clave !== clave))}
                puedeQuitar={partidas.length > 1}
                ocupado={ocupado}
                onError={setError}
              />
            ))}
            <div className="mc-total">
              <div>
                <small>{partidas.length} partidas · Total estimado</small>
                <strong>{dinero(total, alcance.moneda)}</strong>
              </div>
              <button
                type="submit"
                className="btn btn-primario"
                disabled={ocupado || (!existente && !completo)}
              >
                {ocupado ? 'Procesando…' : existente ? 'Guardar cambios' : 'Guardar borrador'}
              </button>
            </div>
          </>
        )}
        {error && (
          <p role="alert" className="mc-mensaje mc-error">
            {error}
          </p>
        )}
      </form>
      {dialogo}
    </div>
  );
}
