import FiltroSelect from '../components/inventario/FiltroSelect';
import FiltrosUbicacion from '../components/comunes/FiltrosUbicacion';
import { useCallback, useState } from 'react';
import { Plus } from 'lucide-react';
import {
  EncabezadoModulo,
  Aviso,
  Indicador,
  BusquedaModulo,
  PaginacionModulo,
} from '../components/comunes/Modulo';
import { useListadoModulo } from '../hooks/useListadoModulo';
import { useBusquedaDiferida } from '../hooks/useBusquedaDiferida';
import TablaIncidencias from '../components/incidencias/TablaIncidencias';
import ModalReportarIncidencia from '../components/incidencias/ModalReportarIncidencia';
import { consultarIncidencias, actualizarEstadoIncidencia } from '../services/incidenciasService';
import { obtenerEquipos } from '../services/equiposService';
import { PRIORIDADES_INCIDENCIA, ESTADOS_INCIDENCIA } from '../utils/incidencias';
import { puedeReportarIncidencias, puedeGestionarIncidencias } from '../utils/permisosUI';

export default function Incidencias({ token, usuario }) {
  const puedeReportar = puedeReportarIncidencias(usuario);
  const puedeGestionar = puedeGestionarIncidencias(usuario);
  const [busqueda, setBusqueda] = useState(''),
    [prioridad, setPrioridad] = useState(''),
    [estado, setEstado] = useState('');
  const [limite, setLimite] = useState(10);
  const [ubicacion, setUbicacion] = useState({ sede: '', laboratorio: '' });
  const [pagina, setPagina] = useState(1),
    [abierto, setAbierto] = useState(false),
    [actualizando, setActualizando] = useState(null);
  const [errorAccion, setErrorAccion] = useState(''),
    [mensaje, setMensaje] = useState('');
  const busquedaDiferida = useBusquedaDiferida(busqueda);
  const cargar = useCallback(
    (signal) =>
      consultarIncidencias(
        {
          busqueda: busquedaDiferida,
          prioridad,
          estado,
          id_sede: ubicacion.sede,
          id_laboratorio: ubicacion.laboratorio,
        },
        token,
        signal
      ),
    [ubicacion.sede, ubicacion.laboratorio, busquedaDiferida, prioridad, estado, token]
  );
  const { datos, cargando, error, recargar } = useListadoModulo(cargar);
  const cargarEquipos = useCallback(
    (signal) => (abierto ? obtenerEquipos(token, signal) : Promise.resolve([])),
    [abierto, token]
  );
  const equipos = useListadoModulo(cargarEquipos);
  const lista = datos?.data || [],
    actual = Math.min(pagina, Math.max(1, Math.ceil(lista.length / limite)));
  async function cambiarEstado(id, valor) {
    if (actualizando !== null) return;
    setActualizando(id);
    setErrorAccion('');
    try {
      await actualizarEstadoIncidencia(id, valor, token);
      recargar();
      setMensaje('Estado de la incidencia actualizado.');
    } catch (err) {
      setErrorAccion(err.message);
    } finally {
      setActualizando(null);
    }
  }
  function filtro(setter, valor) {
    setter(valor);
    setPagina(1);
  }
  return (
    <div className="inv-pagina mod-pagina">
      <EncabezadoModulo
        titulo="Incidencias"
        descripcion="Registre y dé seguimiento a las fallas de los equipos de laboratorio."
        cargando={cargando}
        alActualizar={recargar}
      >
        {puedeReportar && (
          <button
            type="button"
            className="btn btn-lg btn-primario"
            onClick={() => {
              setMensaje('');
              setAbierto(true);
            }}
          >
            <Plus size={17} aria-hidden="true" />
            Reportar incidencia
          </button>
        )}
      </EncabezadoModulo>
      <Aviso error>{errorAccion || error}</Aviso>
      <Aviso>{mensaje}</Aviso>
      <section className="mod-indicadores" aria-label="Resumen de los resultados filtrados">
        <Indicador
          titulo="Críticas / altas"
          valor={lista.filter((i) => ['Crítica', 'Critica', 'Alta'].includes(i.prioridad)).length}
          detalle="Requieren atención prioritaria"
          tono="rojo"
        />
        <Indicador
          titulo="Abiertas"
          valor={lista.filter((i) => i.estado_incidencia === 'Abierta').length}
          detalle="Pendientes de revisión"
          tono="ambar"
        />
        <Indicador
          titulo="En revisión"
          valor={lista.filter((i) => i.estado_incidencia === 'En Revisión').length}
          detalle="En atención técnica"
        />
        <Indicador
          titulo="Resueltas"
          valor={lista.filter((i) => i.estado_incidencia === 'Resuelta').length}
          detalle="Solucionadas"
        />
      </section>
      <section className="inv-contenedor" aria-label="Listado de incidencias">
        <div className="inv-barra-filtros">
          <BusquedaModulo
            etiqueta="Buscar por equipo, placa o falla…"
            valor={busqueda}
            onChange={(v) => filtro(setBusqueda, v)}
          />
          <div className="inv-selectores">
            <FiltrosUbicacion
              compacto
              token={token}
              valor={ubicacion}
              onChange={(valor) => {
                setUbicacion(valor);
                setPagina(1);
              }}
            />
            <FiltroSelect
              etiqueta="Prioridad"
              valor={prioridad}
              opciones={PRIORIDADES_INCIDENCIA}
              onChange={(valor) => filtro(setPrioridad, valor)}
            />
            <FiltroSelect
              etiqueta="Estado"
              valor={estado}
              opciones={ESTADOS_INCIDENCIA}
              onChange={(valor) => filtro(setEstado, valor)}
            />
          </div>
        </div>
        <TablaIncidencias
          incidencias={lista.slice((actual - 1) * limite, actual * limite)}
          cargando={cargando}
          alCambiarEstado={cambiarEstado}
          actualizandoId={actualizando}
          puedeCambiarEstado={puedeGestionar}
        />
        <PaginacionModulo
          pagina={actual}
          total={lista.length}
          limite={limite}
          singular="incidencia"
          plural="incidencias"
          alCambiarLimite={(valor) => {
            setLimite(valor);
            setPagina(1);
          }}
          alCambiar={setPagina}
          cargando={cargando}
        />
      </section>
      {abierto && puedeReportar && (
        <ModalReportarIncidencia
          abierto
          alCerrar={() => setAbierto(false)}
          alGuardarExitoso={() => {
            setAbierto(false);
            setMensaje('Incidencia registrada.');
            recargar();
          }}
          equiposDisponibles={equipos.datos || []}
          errorEquipos={equipos.error}
          cargandoEquipos={equipos.cargando}
          token={token}
        />
      )}
    </div>
  );
}
