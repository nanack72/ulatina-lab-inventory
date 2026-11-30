import FiltrosUbicacion from '../components/comunes/FiltrosUbicacion';
import { useCallback, useRef, useState } from 'react';
import { FileSpreadsheet } from 'lucide-react';
import {
  EncabezadoModulo,
  Aviso,
  Indicador,
  Insignia,
  PaginacionModulo,
} from '../components/comunes/Modulo';
import { useListadoModulo } from '../hooks/useListadoModulo';
import {
  consultarResumenGeneral,
  consultarFallasFrecuentes,
  descargarReporteExcel,
} from '../services/reportesService';
import {
  formatearNumero,
  formatearFechaReporte,
  calcularPorcentajeSeguro,
} from '../utils/reportes';

export default function Reportes({ token }) {
  const cargar = useCallback((signal) => consultarResumenGeneral(token, signal), [token]);
  const { datos, cargando, error, recargar } = useListadoModulo(cargar);
  const [descargando, setDescargando] = useState(false),
    [errorDescarga, setErrorDescarga] = useState(''),
    [pagina, setPagina] = useState(1);
  const [limite, setLimite] = useState(10);
  const [ubicacion, setUbicacion] = useState({ sede: '', laboratorio: '' });
  const [fechaDesde, setFechaDesde] = useState('');
  const [fechaHasta, setFechaHasta] = useState('');
  const [vistaFallas, setVistaFallas] = useState('equipos');
  const [paginaFallas, setPaginaFallas] = useState(1);
  const ocupado = useRef(false);
  const tabEquiposRef = useRef(null);
  const tabLabsRef = useRef(null);
  const rangoInvalido = Boolean(fechaDesde && fechaHasta && fechaDesde > fechaHasta);
  const hayFiltrosActivos = Boolean(
    ubicacion.sede || ubicacion.laboratorio || fechaDesde || fechaHasta
  );

  const cargarFallas = useCallback(
    (signal) => {
      if (rangoInvalido) {
        return Promise.resolve(null);
      }
      return consultarFallasFrecuentes(
        token,
        {
          id_sede: ubicacion.sede,
          id_laboratorio: ubicacion.laboratorio,
          fecha_desde: fechaDesde,
          fecha_hasta: fechaHasta,
        },
        signal
      );
    },
    [token, ubicacion.sede, ubicacion.laboratorio, fechaDesde, fechaHasta, rangoInvalido]
  );
  const {
    datos: fallas,
    cargando: cargandoFallas,
    error: errorFallas,
    recargar: recargarFallas,
  } = useListadoModulo(cargarFallas);

  function actualizarTodo() {
    recargar();
    recargarFallas();
  }

  function limpiarFiltros() {
    setUbicacion({ sede: '', laboratorio: '' });
    setFechaDesde('');
    setFechaHasta('');
    setErrorDescarga('');
    setPagina(1);
    setPaginaFallas(1);
  }

  function cambiarTabFallas(nuevaVista) {
    setVistaFallas(nuevaVista);
    setPaginaFallas(1);
  }

  function manejarTecladoTabs(evento) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(evento.key)) return;
    evento.preventDefault();
    const siguiente =
      evento.key === 'Home'
        ? 'equipos'
        : evento.key === 'End'
          ? 'laboratorios'
          : vistaFallas === 'equipos'
            ? 'laboratorios'
            : 'equipos';
    cambiarTabFallas(siguiente);
    const destino = siguiente === 'equipos' ? tabEquiposRef.current : tabLabsRef.current;
    destino?.focus();
    destino?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  async function descargar() {
    if (ocupado.current) return;
    if (rangoInvalido) {
      setErrorDescarga('La fecha inicial no puede ser posterior a la final.');
      return;
    }
    ocupado.current = true;
    setDescargando(true);
    setErrorDescarga('');
    try {
      await descargarReporteExcel(token, {
        id_sede: ubicacion.sede,
        id_laboratorio: ubicacion.laboratorio,
        fecha_desde: fechaDesde,
        fecha_hasta: fechaHasta,
      });
    } catch (err) {
      setErrorDescarga(err.message);
    } finally {
      ocupado.current = false;
      setDescargando(false);
    }
  }
  const total = datos?.total_equipos || 0,
    estados = datos?.equipos_por_estado || {},
    mantenimiento = datos?.mantenimientos || {},
    laboratorios = datos?.equipos_por_laboratorio || [];
  const filtrados = laboratorios.filter(
      (l) =>
        (!ubicacion.sede || String(l.id_sede) === ubicacion.sede) &&
        (!ubicacion.laboratorio || String(l.id_laboratorio) === ubicacion.laboratorio)
    ),
    actual = Math.min(pagina, Math.max(1, Math.ceil(filtrados.length / limite)));

  const fallasEquipos = fallas?.por_equipo || [];
  const fallasLabs = fallas?.por_laboratorio || [];
  const resumenFallas = fallas?.resumen || {
    total_fallas: 0,
    total_correctivos: 0,
    total_incidencias: 0,
    equipos_con_fallas: 0,
    equipos_recurrentes: 0,
    laboratorios_afectados: 0,
  };
  const umbralRecurrente = fallas?.umbral_recurrente || 2;
  const listaFallasActiva = vistaFallas === 'equipos' ? fallasEquipos : fallasLabs;
  const paginaFallasActual = Math.min(
    paginaFallas,
    Math.max(1, Math.ceil(listaFallasActiva.length / limite))
  );

  return (
    <div className="inv-pagina mod-pagina">
      <EncabezadoModulo
        titulo="Reportes"
        descripcion="Consulte la distribución del inventario, las fallas frecuentes y el resumen de mantenimientos."
        alActualizar={actualizarTodo}
        cargando={cargando || cargandoFallas}
      >
        <button
          type="button"
          className="btn btn-lg btn-primario"
          onClick={descargar}
          disabled={descargando || cargando || !!error}
        >
          <FileSpreadsheet size={17} aria-hidden="true" />
          {descargando ? 'Generando Excel…' : 'Exportar a Excel'}
        </button>
      </EncabezadoModulo>
      <Aviso error>
        {error ||
          errorDescarga ||
          (rangoInvalido ? 'La fecha inicial no puede ser posterior a la final.' : errorFallas)}
      </Aviso>
      {cargando ? (
        <div className="mod-vacio" role="status">
          Cargando reportes…
        </div>
      ) : (
        datos && (
          <>
            <section className="mod-indicadores" aria-label="Resumen del inventario">
              <Indicador
                titulo="Total de equipos"
                valor={formatearNumero(total)}
                detalle="Equipos dentro de su alcance"
              />
              <Indicador
                titulo="Operativos"
                valor={formatearNumero(estados.operativo)}
                detalle="Listos para uso"
              />
              <Indicador
                titulo="En mantenimiento"
                valor={formatearNumero(estados.en_mantenimiento)}
                detalle="En revisión o reparación"
                tono="ambar"
              />
              <Indicador
                titulo="Dañados"
                valor={formatearNumero(estados.danado)}
                detalle="Requieren intervención"
                tono="rojo"
              />
            </section>
            <section
              className="inv-contenedor mod-subpanel"
              aria-labelledby="resumen-intervenciones"
            >
              <h2 id="resumen-intervenciones">Resumen de mantenimientos</h2>
              <div className="mod-indicadores">
                <Indicador
                  titulo="Preventivos"
                  valor={formatearNumero(mantenimiento.preventivos)}
                  detalle="Intervenciones preventivas"
                />
                <Indicador
                  titulo="Correctivos"
                  valor={formatearNumero(mantenimiento.correctivos)}
                  detalle="Reparaciones registradas"
                  tono="ambar"
                />
                <Indicador
                  titulo="Total"
                  valor={formatearNumero(mantenimiento.total)}
                  detalle="Intervenciones registradas"
                />
              </div>
            </section>
            <section className="inv-contenedor" aria-label="Distribución por laboratorio">
              <div className="inv-barra-filtros">
                <h2 className="mod-titulo-tabla">
                  Equipos por laboratorio y filtros de análisis y exportación
                </h2>
                <div className="inv-selectores mod-filtros-reporte">
                  <FiltrosUbicacion
                    compacto
                    token={token}
                    valor={ubicacion}
                    onChange={(valor) => {
                      setUbicacion(valor);
                      setPagina(1);
                      setPaginaFallas(1);
                    }}
                  />
                  <label className="mod-filtro-fecha" htmlFor="rep-fecha-desde">
                    <span>Desde</span>
                    <input
                      id="rep-fecha-desde"
                      type="date"
                      value={fechaDesde}
                      max={fechaHasta || undefined}
                      onChange={(e) => {
                        setFechaDesde(e.target.value);
                        setErrorDescarga('');
                        setPaginaFallas(1);
                      }}
                    />
                  </label>
                  <label className="mod-filtro-fecha" htmlFor="rep-fecha-hasta">
                    <span>Hasta</span>
                    <input
                      id="rep-fecha-hasta"
                      type="date"
                      value={fechaHasta}
                      min={fechaDesde || undefined}
                      onChange={(e) => {
                        setFechaHasta(e.target.value);
                        setErrorDescarga('');
                        setPaginaFallas(1);
                      }}
                    />
                  </label>
                  {hayFiltrosActivos && (
                    <button
                      type="button"
                      className="btn btn-secundario"
                      onClick={limpiarFiltros}
                    >
                      Limpiar filtros
                    </button>
                  )}
                </div>
              </div>
              <p className="mod-nota-exportacion">
                Los filtros se aplican a las métricas de <strong>Fallas frecuentes</strong> y a la
                exportación a Excel (<strong>Inventario</strong>, <strong>Mantenimientos</strong>,{' '}
                <strong>Incidencias</strong> y <strong>Fallas frecuentes</strong>).
              </p>
              <div
                className="mod-tabla-wrap"
                role="region"
                aria-labelledby="caption-equipos-laboratorio"
                tabIndex={0}
              >
                <table className="inv-tabla mod-tabla">
                  <caption id="caption-equipos-laboratorio" className="mod-sr">
                    Equipos por laboratorio
                  </caption>
                  <thead>
                    <tr>
                      {['Código', 'Laboratorio', 'Equipos', 'Porcentaje del total'].map((t) => (
                        <th scope="col" key={t}>
                          {t}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filtrados.slice((actual - 1) * limite, actual * limite).map((l) => {
                      const porcentaje = calcularPorcentajeSeguro(l.cantidad_equipos, total);
                      return (
                        <tr key={l.id_laboratorio}>
                          <th scope="row">{l.codigo}</th>
                          <td>{l.nombre}</td>
                          <td>{formatearNumero(l.cantidad_equipos)}</td>
                          <td>
                            <span>{porcentaje}%</span>
                            <div
                              className="mod-barra"
                              style={{ '--porcentaje': porcentaje + '%' }}
                              aria-hidden="true"
                            >
                              <span />
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {!filtrados.length && (
                  <p className="mod-vacio">No hay laboratorios para mostrar.</p>
                )}
              </div>
              <PaginacionModulo
                limite={limite}
                singular="laboratorio"
                plural="laboratorios"
                alCambiarLimite={(valor) => {
                  setLimite(valor);
                  setPagina(1);
                  setPaginaFallas(1);
                }}
                pagina={actual}
                total={filtrados.length}
                alCambiar={setPagina}
              />
            </section>
            <section
              className="inv-contenedor mod-subpanel"
              aria-labelledby="fallas-frecuentes-titulo"
            >
              <div className="mod-fallas-encabezado">
                <div>
                  <h2 id="fallas-frecuentes-titulo">Fallas frecuentes por equipo y laboratorio</h2>
                  <p className="mod-fallas-subtitulo">
                    Consolida mantenimientos correctivos e incidencias activas o resueltas para
                    respaldar decisiones de reparación o reemplazo. Se marca como recurrente todo
                    equipo con {umbralRecurrente} o más fallas.
                  </p>
                </div>
                <div
                  className="mod-tabs-lista"
                  role="tablist"
                  aria-label="Vista de fallas frecuentes"
                  onKeyDown={manejarTecladoTabs}
                >
                  <button
                    ref={tabEquiposRef}
                    type="button"
                    role="tab"
                    id="tab-fallas-equipos"
                    aria-selected={vistaFallas === 'equipos'}
                    tabIndex={vistaFallas === 'equipos' ? 0 : -1}
                    onClick={() => cambiarTabFallas('equipos')}
                  >
                    Por equipo ({formatearNumero(fallasEquipos.length)})
                  </button>
                  <button
                    ref={tabLabsRef}
                    type="button"
                    role="tab"
                    id="tab-fallas-laboratorios"
                    aria-selected={vistaFallas === 'laboratorios'}
                    tabIndex={vistaFallas === 'laboratorios' ? 0 : -1}
                    onClick={() => cambiarTabFallas('laboratorios')}
                  >
                    Por laboratorio ({formatearNumero(fallasLabs.length)})
                  </button>
                </div>
              </div>
              <div className="mod-indicadores mod-fallas-kpis">
                <Indicador
                  titulo="Fallas en el período"
                  valor={formatearNumero(resumenFallas.total_fallas)}
                  detalle={`${formatearNumero(resumenFallas.total_correctivos)} correctivos · ${formatearNumero(resumenFallas.total_incidencias)} incidencias`}
                  tono={resumenFallas.total_fallas > 0 ? 'ambar' : undefined}
                />
                <Indicador
                  titulo="Equipos recurrentes"
                  valor={formatearNumero(resumenFallas.equipos_recurrentes)}
                  detalle={`Con ${umbralRecurrente} o más fallas registradas`}
                  tono={resumenFallas.equipos_recurrentes > 0 ? 'rojo' : undefined}
                />
                <Indicador
                  titulo="Laboratorios afectados"
                  valor={formatearNumero(resumenFallas.laboratorios_afectados)}
                  detalle={`${formatearNumero(resumenFallas.equipos_con_fallas)} equipos con al menos una falla`}
                />
              </div>
              {cargandoFallas ? (
                <p className="mod-vacio" role="status">
                  Calculando métricas de fallas frecuentes…
                </p>
              ) : (
                <>
                  <div
                    role="tabpanel"
                    aria-labelledby="tab-fallas-equipos"
                    hidden={vistaFallas !== 'equipos'}
                  >
                    <div className="mod-tabpanel-cuerpo">
                      <div
                        className="mod-tabla-wrap"
                        role="region"
                        aria-labelledby="caption-fallas-equipos"
                        tabIndex={0}
                      >
                        <table className="inv-tabla mod-tabla">
                          <caption id="caption-fallas-equipos" className="mod-sr">
                            Equipos con más fallas registradas
                          </caption>
                          <thead>
                            <tr>
                              {[
                                'Equipo',
                                'Laboratorio',
                                'Estado',
                                'Correctivos',
                                'Incidencias',
                                'Total fallas',
                                'Última falla',
                              ].map((t) => (
                                <th scope="col" key={t}>
                                  {t}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {fallasEquipos
                              .slice(
                                (paginaFallasActual - 1) * limite,
                                paginaFallasActual * limite
                              )
                              .map((eq) => (
                                <tr key={eq.id_equipo}>
                                  <th scope="row">
                                    <strong>{eq.nombre}</strong>
                                    <small>
                                      {eq.placa_institucional || 'Sin placa'}
                                      {eq.anio ? ` · Año ${eq.anio}` : ''}
                                    </small>
                                  </th>
                                  <td>
                                    {eq.codigo_laboratorio}
                                    <small>{eq.laboratorio}</small>
                                  </td>
                                  <td>{eq.estado}</td>
                                  <td>{formatearNumero(eq.correctivos)}</td>
                                  <td>{formatearNumero(eq.incidencias)}</td>
                                  <td>
                                    <Insignia
                                      tono={
                                        eq.total_fallas >= 3
                                          ? 'rojo'
                                          : eq.recurrente
                                            ? 'ambar'
                                            : 'neutral'
                                      }
                                    >
                                      {formatearNumero(eq.total_fallas)}
                                      {eq.total_fallas >= 3
                                        ? ' · Crítico'
                                        : eq.recurrente
                                          ? ' · Recurrente'
                                          : ''}
                                    </Insignia>
                                  </td>
                                  <td>{formatearFechaReporte(eq.ultima_falla)}</td>
                                </tr>
                              ))}
                          </tbody>
                        </table>
                        {!fallasEquipos.length && (
                          <p className="mod-vacio">
                            No se registran fallas de equipos para los filtros seleccionados.
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                  <div
                    role="tabpanel"
                    aria-labelledby="tab-fallas-laboratorios"
                    hidden={vistaFallas !== 'laboratorios'}
                  >
                    <div className="mod-tabpanel-cuerpo">
                      <div
                        className="mod-tabla-wrap"
                        role="region"
                        aria-labelledby="caption-fallas-laboratorios"
                        tabIndex={0}
                      >
                        <table className="inv-tabla mod-tabla">
                          <caption id="caption-fallas-laboratorios" className="mod-sr">
                            Fallas frecuentes agrupadas por laboratorio
                          </caption>
                          <thead>
                            <tr>
                              {[
                                'Código',
                                'Laboratorio',
                                'Equipos afectados',
                                'Recurrentes',
                                'Correctivos',
                                'Incidencias',
                                'Total fallas',
                              ].map((t) => (
                                <th scope="col" key={t}>
                                  {t}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {fallasLabs
                              .slice(
                                (paginaFallasActual - 1) * limite,
                                paginaFallasActual * limite
                              )
                              .map((lab) => (
                                <tr key={lab.id_laboratorio}>
                                  <th scope="row">{lab.codigo}</th>
                                  <td>
                                    {lab.nombre}
                                    <small>{lab.sede}</small>
                                  </td>
                                  <td>{formatearNumero(lab.equipos_afectados)}</td>
                                  <td>{formatearNumero(lab.equipos_recurrentes)}</td>
                                  <td>{formatearNumero(lab.correctivos)}</td>
                                  <td>{formatearNumero(lab.incidencias)}</td>
                                  <td>
                                    <Insignia
                                      tono={
                                        lab.total_fallas >= 5
                                          ? 'rojo'
                                          : lab.total_fallas >= 2
                                            ? 'ambar'
                                            : 'neutral'
                                      }
                                    >
                                      {formatearNumero(lab.total_fallas)}
                                    </Insignia>
                                  </td>
                                </tr>
                              ))}
                          </tbody>
                        </table>
                        {!fallasLabs.length && (
                          <p className="mod-vacio">
                            No se registran fallas por laboratorio para los filtros seleccionados.
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                  <PaginacionModulo
                    limite={limite}
                    singular={vistaFallas === 'equipos' ? 'equipo' : 'laboratorio'}
                    plural={vistaFallas === 'equipos' ? 'equipos' : 'laboratorios'}
                    alCambiarLimite={(valor) => {
                      setLimite(valor);
                      setPagina(1);
                      setPaginaFallas(1);
                    }}
                    pagina={paginaFallasActual}
                    total={listaFallasActiva.length}
                    alCambiar={setPaginaFallas}
                  />
                </>
              )}
            </section>
          </>
        )
      )}
    </div>
  );
}
