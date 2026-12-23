import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Plus, RefreshCw, FileSpreadsheet, ClipboardList, Search, Upload } from 'lucide-react';
import { consultaMateriales, descargarMateriales } from '../services/materialesCursosService';
import { useMateriales } from '../components/materiales/useMateriales';
import {
  ESTADOS,
  centavosMonto,
  dinero,
  fechaHora,
  periodoTexto,
} from '../components/materiales/utilidadesMateriales';
import {
  EstadoMateriales,
  MensajeMateriales,
} from '../components/materiales/ControlesMateriales';
import FormularioMateriales from '../components/materiales/FormularioMateriales';
import DetalleMateriales from '../components/materiales/DetalleMateriales';
import FiltroSelect from '../components/inventario/FiltroSelect';
import Paginacion from '../components/inventario/Paginacion';
import PantallaCarga from '../components/comunes/PantallaCarga';
import '../styles/materialesCursos.css';

const FILTROS = { id_periodo: '', codigo_carrera: '', id_sede: '', moneda: '', estado: '', q: '' };
function FiltrosMateriales({ catalogos, valor, cambiar, incluirEstado = false }) {
  const selectores = [
    ['id_periodo', 'Cuatrimestre', catalogos.periodos.map((p) => ({
      valor: String(p.id_periodo), texto: `${periodoTexto(p)}${p.abierto ? '' : ' · Cerrado'}`,
    }))],
    ['codigo_carrera', 'Carrera', catalogos.carreras.map((c) => ({
      valor: String(c.codigo), texto: `${c.nombre} (${c.codigo})`,
    }))],
    ['id_sede', 'Sede', catalogos.sedes.map((s) => ({
      valor: String(s.id_sede), texto: s.nombre,
    }))],
    ['moneda', 'Moneda', [{ valor: 'CRC', texto: 'CRC · Colones' }, { valor: 'USD', texto: 'USD · Dólares' }]],
    ...(incluirEstado ? [['estado', 'Estado', Object.entries(ESTADOS).map(([valor, texto]) => ({ valor, texto }))]] : []),
  ];
  return (
    <div className="inv-selectores">
      {selectores.map(([clave, etiqueta, opciones]) => (
        <FiltroSelect key={clave} etiqueta={etiqueta} valor={valor[clave]} opciones={opciones}
          onChange={(v) => cambiar(clave, v)} />
      ))}
    </div>
  );
}
function Solicitudes({ token, usuario, catalogos, acciones }) {
  const [filtros, setFiltros] = useState(FILTROS);
  const [pagina, setPagina] = useState(1);
  const [limite, setLimite] = useState(10);
  const [recarga, setRecarga] = useState(0);
  const [vista, setVista] = useState(null);
  const r = useMateriales(
    token,
    vista ? null : `/solicitudes${consultaMateriales({ ...filtros, pagina, limite })}`,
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
  if (vista?.tipo === 'nueva' || vista?.tipo === 'importar')
    return (
      <FormularioMateriales
        token={token}
        usuario={usuario}
        catalogos={catalogos}
        importarExcel={vista.tipo === 'importar'}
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
    <div className="mc-panel mc-listado">
      {acciones &&
        createPortal(
          <>
              <button
                type="button"
                className="btn btn-lg btn-icono"
                onClick={cambio}
                disabled={r.cargando}
                title="Actualizar solicitudes"
                aria-label="Actualizar solicitudes"
              >
                <RefreshCw size={17} aria-hidden="true" />
              </button>
              {puedeSolicitar && (
                <button
                  type="button"
                  className="btn btn-lg btn-contorno"
                  onClick={() => setVista({ tipo: 'importar' })}
                  disabled={!periodoAbierto}
                >
                  <Upload size={17} aria-hidden="true" /> <span>Importar materiales</span>
                </button>
              )}
              {puedeSolicitar && (
                <button
                  type="button"
                  className="btn btn-lg btn-primario inv-boton-registrar"
                  onClick={() => setVista({ tipo: 'nueva' })}
                  disabled={!periodoAbierto}
                >
                  <Plus size={17} aria-hidden="true" /> <span>Nueva solicitud</span>
                </button>
              )}
          </>,
          acciones
        )}
      {puedeSolicitar && !periodoAbierto && (
        <MensajeMateriales mensaje="No hay cuatrimestres abiertos para registrar solicitudes. Solicite a Coordinación que habilite un período." />
      )}
      <div className="inv-barra-filtros mc-barra-filtros">
        <div className="inv-buscador">
          <Search size={18} aria-hidden="true" />
          <input type="search" value={filtros.q} maxLength={150}
            aria-label="Buscar por material, curso, carrera o solicitante"
            placeholder="Buscar material, curso, carrera o solicitante..."
            onChange={(e) => {
              setFiltros((f) => ({ ...f, q: e.target.value }));
              setPagina(1);
            }} />
        </div>
        <FiltrosMateriales catalogos={catalogos} valor={filtros} incluirEstado
          cambiar={(k, v) => {
            setFiltros((f) => ({ ...f, [k]: v }));
            setPagina(1);
          }} />
      </div>
      {Object.values(filtros).some(Boolean) && (
        <div className="inv-filtros-activos">
          <button type="button" className="inv-limpiar" onClick={() => {
            setFiltros(FILTROS);
            setPagina(1);
          }}>Limpiar filtros</button>
        </div>
      )}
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
          <Paginacion
            pagina={r.data.pagina}
            total={r.data.total}
            limite={r.data.limite}
            onCambiar={setPagina}
            onCambiarLimite={(nuevoLimite) => {
              setLimite(nuevoLimite);
              setPagina(1);
            }}
            cargando={r.cargando}
            singular="solicitud"
            plural="solicitudes"
          />
        </>
      )}
    </div>
  );
}
function Consolidado({ token, catalogos, acciones }) {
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
      </div>
      {acciones &&
        createPortal(
          <>
              <button
                type="button"
                className="btn btn-lg btn-icono"
                onClick={() => setRecarga((n) => n + 1)}
                disabled={r.cargando}
                title="Actualizar consolidado"
                aria-label="Actualizar consolidado"
              >
                <RefreshCw size={17} aria-hidden="true" />
              </button>
              {puedeExportar && (
                <button
                  type="button"
                  className="btn btn-lg btn-primario inv-boton-registrar"
                  disabled={ocupado || !filtros.id_periodo || !filtros.moneda}
                  onClick={exportar}
                >
                  <FileSpreadsheet size={18} /> {ocupado ? 'Generando…' : 'Exportar para Compras'}
                </button>
              )}
          </>,
          acciones
        )}
      <div className="mc-bloque mc-consolidado-filtros">
        <FiltrosMateriales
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
  const [acciones, setAcciones] = useState(null);
  const r = useMateriales(token, '/catalogos', recargaCatalogos);
  const catalogos = r.data;
  if (r.cargando && !catalogos) return <PantallaCarga />;
  return (
    <div className="mc-pagina">
      <header className="inv-encabezado mc-titulo">
        <div className="inv-encabezado-texto">
          <h1>Materiales para cursos</h1>
          <p>Gestión de solicitudes de materiales e insumos por cuatrimestre.</p>
        </div>
        <div className="inv-acciones" ref={setAcciones} />
      </header>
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
            <Solicitudes token={token} usuario={usuario} catalogos={catalogos} acciones={acciones} />
          )}
          {pestana === 'consolidado' && (
            <Consolidado token={token} catalogos={catalogos} acciones={acciones} />
          )}
        </>
      )}
    </div>
  );
}
