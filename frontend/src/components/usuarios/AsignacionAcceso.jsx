import { useState } from 'react';
import { Search, ChevronLeft, ChevronRight, ShieldCheck } from 'lucide-react';
import { generarPaginas } from '../../utils/inventario';
import {
  asignarSedes,
  asignarLaboratorios,
  filtrarLaboratorios,
} from '../../utils/asignacionesUsuarios';

const LABORATORIOS_POR_PAGINA = 5;

export default function AsignacionAcceso({
  formulario,
  opciones,
  esSuperadministrador,
  onFormulario,
}) {
  const [busquedaLaboratorios, setBusquedaLaboratorios] = useState('');
  const [filtroSedeLaboratorios, setFiltroSedeLaboratorios] = useState('');
  const [paginaLaboratorios, setPaginaLaboratorios] = useState(1);

  function cambiarSede(idSede, seleccionada) {
    if (!seleccionada && filtroSedeLaboratorios === String(idSede)) setFiltroSedeLaboratorios('');
    setPaginaLaboratorios(1);
    onFormulario((anterior) =>
      asignarSedes(
        anterior,
        seleccionada ? [...anterior.sedes, idSede] : anterior.sedes.filter((id) => id !== idSede),
        opciones.laboratorios
      )
    );
  }

  function cambiarTodasSedes(seleccionar) {
    if (!seleccionar) setFiltroSedeLaboratorios('');
    setPaginaLaboratorios(1);
    onFormulario((anterior) =>
      asignarSedes(
        anterior,
        seleccionar ? opciones.sedes.map((sede) => sede.id_sede) : [],
        opciones.laboratorios
      )
    );
  }

  function cambiarLaboratorio(idLaboratorio, seleccionado) {
    onFormulario((anterior) =>
      asignarLaboratorios(anterior, [idLaboratorio], opciones.laboratorios, seleccionado)
    );
  }

  function cambiarTodosLaboratorios(seleccionar) {
    onFormulario((anterior) =>
      asignarLaboratorios(
        anterior,
        laboratoriosFiltrados.map((laboratorio) => laboratorio.id_laboratorio),
        opciones.laboratorios,
        seleccionar
      )
    );
  }

  const laboratoriosDisponibles = opciones.laboratorios.filter((laboratorio) =>
    formulario.sedes.includes(laboratorio.id_sede)
  );
  const sedesParaFiltrar = opciones.sedes.filter((sede) => formulario.sedes.includes(sede.id_sede));
  const sedeLaboratoriosActiva = sedesParaFiltrar.some(
    (sede) => String(sede.id_sede) === filtroSedeLaboratorios
  )
    ? filtroSedeLaboratorios
    : '';
  const hayFiltroLaboratorios = Boolean(busquedaLaboratorios.trim() || sedeLaboratoriosActiva);
  const laboratoriosDeSede = sedeLaboratoriosActiva
    ? laboratoriosDisponibles.filter(
        (laboratorio) => String(laboratorio.id_sede) === sedeLaboratoriosActiva
      )
    : laboratoriosDisponibles;
  const laboratoriosFiltrados = filtrarLaboratorios(laboratoriosDeSede, busquedaLaboratorios);
  const paginasLaboratorios = Math.max(
    1,
    Math.ceil(laboratoriosFiltrados.length / LABORATORIOS_POR_PAGINA)
  );
  const paginaLaboratoriosActual = Math.min(paginaLaboratorios, paginasLaboratorios);
  const inicioLaboratorios = (paginaLaboratoriosActual - 1) * LABORATORIOS_POR_PAGINA;
  const finLaboratorios = Math.min(
    inicioLaboratorios + LABORATORIOS_POR_PAGINA,
    laboratoriosFiltrados.length
  );
  const laboratoriosPagina = laboratoriosFiltrados.slice(inicioLaboratorios, finLaboratorios);

  const sedesSeleccionadas = opciones.sedes.filter((sede) =>
    formulario.sedes.includes(sede.id_sede)
  ).length;
  const laboratoriosSeleccionados = laboratoriosDisponibles.filter((lab) =>
    formulario.laboratorios.includes(lab.id_laboratorio)
  ).length;
  const seleccionadosVisibles = laboratoriosFiltrados.filter((lab) =>
    formulario.laboratorios.includes(lab.id_laboratorio)
  ).length;

  return (
    <section className="mod-bloque">
      <h3 className="mod-bloque-titulo">
        <span className="mod-bloque-numero" aria-hidden="true">
          3
        </span>
        Acceso por sede y laboratorio
      </h3>
      {esSuperadministrador ? (
        <div className="usu-acceso-global">
          <ShieldCheck size={23} aria-hidden="true" />
          <div>
            <strong>Acceso a todas las sedes y laboratorios</strong>
            <p>
              El rol Superadministrador incluye acceso automático, también a las sedes y
              laboratorios que se agreguen después.
            </p>
          </div>
        </div>
      ) : (
        <div className="usu-asignaciones-grid">
          <fieldset className="usu-asignaciones">
            <legend>Sedes asignadas</legend>
            <div className="usu-seleccion-cabecera">
              <span className="usu-contador" role="status">
                {sedesSeleccionadas} de {opciones.sedes.length} seleccionadas
              </span>
              <div className="usu-seleccion-botones">
                <button
                  type="button"
                  className="btn btn-contorno btn-sm"
                  disabled={
                    opciones.sedes.length === 0 || sedesSeleccionadas === opciones.sedes.length
                  }
                  onClick={() => cambiarTodasSedes(true)}
                >
                  Seleccionar todas
                </button>
                <button
                  type="button"
                  className="btn btn-secundario btn-sm"
                  disabled={sedesSeleccionadas === 0}
                  onClick={() => cambiarTodasSedes(false)}
                >
                  Quitar todas
                </button>
              </div>
            </div>
            {opciones.sedes.length === 0 ? (
              <p className="usu-ayuda">No hay sedes registradas.</p>
            ) : (
              <div className="usu-lista-opciones" role="group" aria-label="Opciones de sedes">
                {opciones.sedes.map((sede) => (
                  <label key={sede.id_sede} className="usu-opcion">
                    <input
                      type="checkbox"
                      checked={formulario.sedes.includes(sede.id_sede)}
                      onChange={(e) => cambiarSede(sede.id_sede, e.target.checked)}
                    />
                    <span>{sede.nombre}</span>
                  </label>
                ))}
              </div>
            )}
          </fieldset>

          <fieldset className="usu-asignaciones">
            <legend>Laboratorios asignados</legend>
            <div className="usu-seleccion-cabecera">
              <span className="usu-contador" role="status">
                {laboratoriosSeleccionados} de {laboratoriosDisponibles.length} asignados
              </span>
              <div className="usu-seleccion-botones">
                <button
                  type="button"
                  className="btn btn-contorno btn-sm"
                  disabled={
                    laboratoriosFiltrados.length === 0 ||
                    seleccionadosVisibles === laboratoriosFiltrados.length
                  }
                  onClick={() => cambiarTodosLaboratorios(true)}
                >
                  {hayFiltroLaboratorios ? 'Seleccionar resultados' : 'Seleccionar todos'}
                </button>
                <button
                  type="button"
                  className="btn btn-secundario btn-sm"
                  disabled={seleccionadosVisibles === 0}
                  onClick={() => cambiarTodosLaboratorios(false)}
                >
                  {hayFiltroLaboratorios ? 'Quitar resultados' : 'Quitar todos'}
                </button>
              </div>
            </div>
            <div className="usu-filtros-laboratorios">
              <label className="usu-buscador-laboratorios">
                <Search size={16} aria-hidden="true" />
                <span className="inv-sr-only">Buscar laboratorios por nombre, código o sede</span>
                <input
                  type="search"
                  placeholder="Buscar por nombre, código o sede…"
                  autoComplete="off"
                  maxLength={150}
                  value={busquedaLaboratorios}
                  disabled={laboratoriosDisponibles.length === 0}
                  onChange={(e) => {
                    setBusquedaLaboratorios(e.target.value);
                    setPaginaLaboratorios(1);
                  }}
                />
              </label>
              <label className="usu-filtro-sede-laboratorios">
                <span className="inv-sr-only">Filtrar laboratorios por sede asignada</span>
                <select
                  value={sedeLaboratoriosActiva}
                  disabled={sedesParaFiltrar.length === 0}
                  onChange={(evento) => {
                    setFiltroSedeLaboratorios(evento.target.value);
                    setPaginaLaboratorios(1);
                  }}
                >
                  <option value="">Todas las sedes</option>
                  {sedesParaFiltrar.map((sede) => (
                    <option key={sede.id_sede} value={String(sede.id_sede)}>
                      {sede.nombre}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {hayFiltroLaboratorios && laboratoriosDisponibles.length > 0 && (
              <p className="usu-ayuda usu-resultados" role="status">
                {laboratoriosFiltrados.length} resultados. Los botones solo afectan estos
                resultados.
              </p>
            )}
            {formulario.sedes.length === 0 ? (
              <p className="usu-ayuda">Seleccione primero una sede.</p>
            ) : laboratoriosDisponibles.length === 0 ? (
              <p className="usu-ayuda">Las sedes seleccionadas no tienen laboratorios.</p>
            ) : laboratoriosFiltrados.length === 0 ? (
              <p className="usu-ayuda">
                No se encontraron laboratorios con los filtros seleccionados.
              </p>
            ) : (
              <div
                className="usu-lista-opciones usu-lista-laboratorios"
                role="group"
                aria-label="Opciones de laboratorios"
              >
                {laboratoriosPagina.map((laboratorio) => (
                  <label key={laboratorio.id_laboratorio} className="usu-opcion">
                    <input
                      type="checkbox"
                      checked={formulario.laboratorios.includes(laboratorio.id_laboratorio)}
                      onChange={(e) =>
                        cambiarLaboratorio(laboratorio.id_laboratorio, e.target.checked)
                      }
                    />
                    <span>
                      {laboratorio.nombre}
                      <small>
                        {laboratorio.nombre_sede}
                        {' · '}
                        {laboratorio.codigo}
                      </small>
                    </span>
                  </label>
                ))}
              </div>
            )}
            {laboratoriosFiltrados.length > 0 && (
              <div className="usu-pie-laboratorios">
                <span className="usu-contador" role="status">
                  Mostrando {inicioLaboratorios + 1}–{finLaboratorios} de{' '}
                  {laboratoriosFiltrados.length}
                </span>
                <nav
                  className="usu-paginacion-laboratorios"
                  aria-label="Páginas de laboratorios asignables"
                >
                  <button
                    type="button"
                    aria-label="Página anterior de laboratorios"
                    disabled={paginaLaboratoriosActual <= 1}
                    onClick={() => setPaginaLaboratorios(paginaLaboratoriosActual - 1)}
                  >
                    <ChevronLeft size={15} aria-hidden="true" />
                  </button>
                  {generarPaginas(paginaLaboratoriosActual, paginasLaboratorios).map(
                    (numero, indice) =>
                      numero === '...' ? (
                        <span key={`puntos-labs-${indice}`} aria-hidden="true">
                          …
                        </span>
                      ) : (
                        <button
                          type="button"
                          key={numero}
                          className={paginaLaboratoriosActual === numero ? 'activa' : ''}
                          aria-label={`Página ${numero} de laboratorios`}
                          aria-current={paginaLaboratoriosActual === numero ? 'page' : undefined}
                          onClick={() => setPaginaLaboratorios(numero)}
                        >
                          {numero}
                        </button>
                      )
                  )}
                  <button
                    type="button"
                    aria-label="Página siguiente de laboratorios"
                    disabled={paginaLaboratoriosActual >= paginasLaboratorios}
                    onClick={() => setPaginaLaboratorios(paginaLaboratoriosActual + 1)}
                  >
                    <ChevronRight size={15} aria-hidden="true" />
                  </button>
                </nav>
              </div>
            )}
          </fieldset>
        </div>
      )}
    </section>
  );
}
