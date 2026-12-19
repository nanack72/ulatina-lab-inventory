import { useState } from 'react';
import { Plus, RefreshCw, FileSpreadsheet, ClipboardList, Search, Settings } from 'lucide-react';
import { consultaMateriales, descargarMateriales } from '../services/materialesCursosService';
import { useMateriales } from '../components/materiales/useMateriales';
import {
  centavosMonto,
  dinero,
  fechaHora,
  periodoTexto,
} from '../components/materiales/utilidadesMateriales';
import {
  EstadoMateriales,
  FiltroAlcance,
  MensajeMateriales,
} from '../components/materiales/ControlesMateriales';
import FormularioMateriales from '../components/materiales/FormularioMateriales';
import DetalleMateriales from '../components/materiales/DetalleMateriales';
import AdministracionMateriales from '../components/materiales/AdministracionMateriales';
import '../styles/materialesCursos.css';

const FILTROS = { id_periodo: '', codigo_carrera: '', id_sede: '', moneda: '', estado: '', q: '' };
function Solicitudes({ token, usuario, catalogos }) {
  const [borrador, setBorrador] = useState(FILTROS);
  const [filtros, setFiltros] = useState(FILTROS);
  const [pagina, setPagina] = useState(1);
  const [recarga, setRecarga] = useState(0);
  const [vista, setVista] = useState(null);
  const r = useMateriales(
    token,
    vista ? null : `/solicitudes${consultaMateriales({ ...filtros, pagina })}`,
    recarga
  );
  const puedeSolicitar =
    catalogos.es_admin || catalogos.asignaciones.some((a) => a.puede_solicitar);
  const periodoAbierto = catalogos.periodos.some((p) => p.abierto);
  const cambio = () => setRecarga((n) => n + 1);
  function volver() {
    setVista(null);
    cambio();
  }
  if (vista?.tipo === 'nueva')
    return (
      <FormularioMateriales
        token={token}
        usuario={usuario}
        catalogos={catalogos}
        onVolver={volver}
        onGuardado={(id) => {
          setVista({ tipo: 'detalle', id });
          cambio();
        }}
      />
    );
  if (vista?.tipo === 'detalle')
    return (
      <DetalleMateriales
        key={vista.id}
        token={token}
        usuario={usuario}
        catalogos={catalogos}
        id={vista.id}
        onVolver={volver}
        onCambio={cambio}
      />
    );
  return (
    <div className="mc-panel">
      <div className="mc-cabecera">
        <div>
          <h2>Solicitudes de materiales</h2>
          <p>Consulte los materiales y las necesidades de adquisición para cada curso.</p>
        </div>
        <div className="mc-acciones">
          <button type="button" className="btn btn-secundario" onClick={cambio}>
            <RefreshCw size={16} /> Actualizar
          </button>
          {puedeSolicitar && (
            <button
              type="button"
              className="btn btn-primario"
              onClick={() => setVista({ tipo: 'nueva' })}
              disabled={!periodoAbierto}
            >
              <Plus size={18} /> Nueva solicitud
            </button>
          )}
        </div>
      </div>
      {puedeSolicitar && !periodoAbierto && (
        <MensajeMateriales mensaje="No hay cuatrimestres abiertos para registrar solicitudes. Solicite a Coordinación que habilite un período." />
      )}
      <form
        className="mc-bloque"
        onSubmit={(e) => {
          e.preventDefault();
          setFiltros({ ...borrador });
          setPagina(1);
          cambio();
        }}
      >
        <FiltroAlcance
          catalogos={catalogos}
          valor={borrador}
          cambiar={(k, v) => setBorrador((b) => ({ ...b, [k]: v }))}
          incluirEstado
        />
        <div className="mc-busqueda">
          <label>
            Buscar por material, curso, carrera o solicitante
            <input
              value={borrador.q}
              maxLength={150}
              onChange={(e) => setBorrador((b) => ({ ...b, q: e.target.value }))}
              placeholder="Ej. cable de red"
            />
          </label>
          <button type="submit" className="btn btn-primario">
            <Search size={16} /> Buscar
          </button>
          <button
            type="button"
            className="btn btn-secundario"
            onClick={() => {
              setBorrador(FILTROS);
              setFiltros(FILTROS);
              setPagina(1);
              cambio();
            }}
          >
            Limpiar
          </button>
        </div>
      </form>
      {r.cargando && <p role="status">Cargando solicitudes…</p>}
      {r.error && <MensajeMateriales error={r.error} />}
      {r.data && (
        <>
          <div className="mc-tabla-wrap">
            <table className="mc-tabla">
              <thead>
                <tr>
                  <th>Solicitud</th>
                  <th>Carrera / sede</th>
                  <th>Cuatrimestre</th>
                  <th>Estado</th>
                  <th>Partidas</th>
                  <th>Monto estimado</th>
                  <th>Actualizada</th>
                  <th>Acción</th>
                </tr>
              </thead>
              <tbody>
                {r.data.solicitudes.map((s) => (
                  <tr key={s.id_solicitud}>
                    <td>
                      <strong>#{s.id_solicitud}</strong>
                      <small>{s.solicitante}</small>
                    </td>
                    <td>
                      {s.carrera}
                      <small>{s.sede}</small>
                    </td>
                    <td>{periodoTexto(s)}</td>
                    <td>
                      <EstadoMateriales estado={s.estado} />
                    </td>
                    <td>{s.partidas}</td>
                    <td>{dinero(s.monto, s.moneda)}</td>
                    <td>{fechaHora(s.actualizado_en)}</td>
                    <td>
                      <button
                        className="btn btn-secundario btn-sm"
                        type="button"
                        onClick={() => setVista({ tipo: 'detalle', id: s.id_solicitud })}
                      >
                        Ver detalle
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!r.data.total && (
            <p className="mc-vacio">No hay solicitudes con los filtros seleccionados.</p>
          )}
          <div className="mc-paginacion">
            <span>
              {r.data.total} solicitudes · Página {r.data.pagina} de{' '}
              {Math.max(1, Math.ceil(r.data.total / r.data.limite))}
            </span>
            <div className="mc-acciones">
              <button
                type="button"
                className="btn btn-secundario btn-sm"
                disabled={r.data.pagina <= 1}
                onClick={() => setPagina(r.data.pagina - 1)}
              >
                Anterior
              </button>
              <button
                type="button"
                className="btn btn-secundario btn-sm"
                disabled={r.data.pagina * r.data.limite >= r.data.total}
                onClick={() => setPagina(r.data.pagina + 1)}
              >
                Siguiente
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
function Consolidado({ token, catalogos }) {
  const [filtros, setFiltros] = useState(() => ({
    id_periodo: String(catalogos.periodos[0]?.id_periodo || ''),
    codigo_carrera: '',
    id_sede: '',
    moneda: 'CRC',
  }));
  const [recarga, setRecarga] = useState(0);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');
  const r = useMateriales(
    token,
    filtros.id_periodo ? `/consolidado${consultaMateriales(filtros)}` : null,
    recarga
  );
  const puedeExportar = catalogos.es_admin || catalogos.asignaciones.some((a) => a.puede_revisar);
  const filas = r.data || [];
  const monedas = filtros.moneda ? [filtros.moneda] : ['CRC', 'USD'];
  async function exportar() {
    setOcupado(true);
    setError('');
    setMensaje('');
    const p = catalogos.periodos.find((p) => String(p.id_periodo) === filtros.id_periodo);
    try {
      await descargarMateriales(
        token,
        `/exportar${consultaMateriales(filtros)}`,
        `Materiales-${p?.anio || 'periodo'}-C${p?.cuatrimestre || ''}-${filtros.moneda}.xlsx`
      );
      setMensaje(
        'Archivo generado. Revise el Excel antes de remitirlo a Compras por el medio institucional.'
      );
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
          <h2>Consolidado por cuatrimestre</h2>
          <p>Visualice montos solicitados y aprobados, agrupados por carrera y moneda.</p>
        </div>
        <div className="mc-acciones">
          <button
            type="button"
            className="btn btn-secundario"
            onClick={() => setRecarga((n) => n + 1)}
          >
            <RefreshCw size={16} /> Actualizar
          </button>
          {puedeExportar && (
            <button
              type="button"
              className="btn btn-primario"
              disabled={ocupado || !filtros.id_periodo || !filtros.moneda}
              onClick={exportar}
            >
              <FileSpreadsheet size={18} /> {ocupado ? 'Generando…' : 'Exportar para Compras'}
            </button>
          )}
        </div>
      </div>
      <div className="mc-bloque">
        <FiltroAlcance
          catalogos={catalogos}
          valor={filtros}
          cambiar={(k, v) => {
            setFiltros((f) => ({ ...f, [k]: v }));
            setError('');
            setMensaje('');
          }}
        />
        {!filtros.id_periodo && <p>Seleccione un cuatrimestre para calcular los montos.</p>}
        {!filtros.moneda && (
          <p>
            Para exportar, seleccione una moneda. No se suman ni convierten montos de monedas
            distintas.
          </p>
        )}
      </div>
      <MensajeMateriales error={error || r.error} mensaje={mensaje} />
      {r.cargando && <p role="status">Calculando totales…</p>}
      {r.data && (
        <>
          <div className="mc-indicadores">
            {monedas.map((m) => {
              const grupo = filas.filter((f) => f.moneda === m);
              const total = grupo.reduce((s, f) => s + centavosMonto(f.monto_solicitado), 0n);
              const aprobado = grupo.reduce((s, f) => s + centavosMonto(f.monto_aprobado), 0n);
              return (
                <div className="mc-indicador" key={m}>
                  <span>Solicitado · {m}</span>
                  <strong>{dinero(total, m)}</strong>
                  <span>Aprobado o remitido</span>
                  <b>{dinero(aprobado, m)}</b>
                </div>
              );
            })}
          </div>
          <div className="mc-tabla-wrap">
            <table className="mc-tabla">
              <thead>
                <tr>
                  <th>Carrera</th>
                  <th>Moneda</th>
                  <th>Solicitudes registradas</th>
                  <th>Aprobadas o remitidas</th>
                  <th>Monto solicitado</th>
                  <th>Monto aprobado</th>
                </tr>
              </thead>
              <tbody>
                {filas.map((f) => (
                  <tr key={`${f.codigo_carrera}-${f.moneda}`}>
                    <td>{f.carrera}</td>
                    <td>{f.moneda}</td>
                    <td>{f.solicitudes}</td>
                    <td>{f.aprobadas}</td>
                    <td>{dinero(f.monto_solicitado, f.moneda)}</td>
                    <td>
                      <strong>{dinero(f.monto_aprobado, f.moneda)}</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!filas.length && (
            <p className="mc-vacio">No hay solicitudes dentro del alcance seleccionado.</p>
          )}
        </>
      )}
      <p className="mc-nota">
        El monto solicitado excluye borradores y cancelaciones. El exportable incluye únicamente
        solicitudes aprobadas o remitidas en el alcance de revisión del usuario; no envía
        automáticamente una orden de compra. El Excel conserva las columnas institucionales y
        contiene una hoja GENERAL y una hoja Totales. Para un usuario que solo solicita, el
        consolidado muestra sus propias solicitudes.
      </p>
    </div>
  );
}
export default function MaterialesCursos({ token, usuario }) {
  const [recargaCatalogos, setRecargaCatalogos] = useState(0);
  const [pestana, setPestana] = useState('solicitudes');
  const r = useMateriales(token, '/catalogos', recargaCatalogos);
  const catalogos = r.data;
  return (
    <div className="mc-pagina">
      <header className="mc-titulo">
        <div className="mc-titulo-icono">
          <ClipboardList size={26} />
        </div>
        <div>
          <h1>Materiales para cursos</h1>
          <p>Gestión de solicitudes de materiales e insumos por cuatrimestre.</p>
        </div>
      </header>
      {r.cargando && (
        <div className="mc-panel" role="status">
          Cargando módulo de materiales…
        </div>
      )}
      {r.error && (
        <div className="mc-panel">
          <MensajeMateriales error={r.error} />
          <button
            type="button"
            className="btn btn-secundario"
            onClick={() => setRecargaCatalogos((n) => n + 1)}
          >
            Reintentar
          </button>
        </div>
      )}
      {catalogos && (
        <>
          <nav className="mc-pestanas" aria-label="Secciones de materiales">
            {[
              ['solicitudes', 'Solicitudes', ClipboardList],
              ['consolidado', 'Consolidado', FileSpreadsheet],
              ...(catalogos.es_admin ? [['configuracion', 'Configuración', Settings]] : []),
            ].map(([k, nombre, Icono]) => (
              <button
                key={k}
                type="button"
                className={pestana === k ? 'mc-pestana-activa' : ''}
                aria-current={pestana === k ? 'page' : undefined}
                onClick={() => setPestana(k)}
              >
                <Icono size={17} />
                {nombre}
              </button>
            ))}
          </nav>
          {pestana === 'solicitudes' && (
            <Solicitudes token={token} usuario={usuario} catalogos={catalogos} />
          )}
          {pestana === 'consolidado' && <Consolidado token={token} catalogos={catalogos} />}
          {pestana === 'configuracion' && catalogos.es_admin && (
            <AdministracionMateriales
              token={token}
              catalogos={catalogos}
              recargarCatalogos={() => setRecargaCatalogos((n) => n + 1)}
            />
          )}
        </>
      )}
    </div>
  );
}
