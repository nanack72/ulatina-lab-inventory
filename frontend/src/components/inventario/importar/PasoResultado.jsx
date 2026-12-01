import { AlertCircle, CheckCircle2, RefreshCw, TriangleAlert } from 'lucide-react';

export default function PasoResultado({
  resumen,
  fotosPendientes,
  filasPendientes,
  ocupado,
  onReintentarFotos,
}) {
  return (
    <div className="imp-resultado" role="status">
      {fotosPendientes.length > 0 && (
        <div className="imp-alerta imp-error">
          <TriangleAlert size={18} aria-hidden="true" />
          <div>
            <strong>Equipos guardados, fotos pendientes: {fotosPendientes.length}</strong>
            <p>
              Reintente sin importar los equipos de nuevo. Si cierra, podrá agregar las fotos desde
              el detalle del equipo.
            </p>
            <ul>
              {fotosPendientes.map((foto, i) => (
                <li key={i}>
                  {foto.nombre}: {foto.archivo.name} — {foto.error}
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="btn btn-secundario btn-sm"
              disabled={ocupado}
              onClick={onReintentarFotos}
            >
              <RefreshCw size={14} aria-hidden="true" />
              Reintentar fotos pendientes
            </button>
          </div>
        </div>
      )}

      {resumen.importados > 0 ? (
        <CheckCircle2 size={38} aria-hidden="true" />
      ) : (
        <AlertCircle size={38} aria-hidden="true" className="imp-icono-error" />
      )}

      <h3>{resumen.mensaje}</h3>

      <div className="imp-cifras">
        <span className="imp-cifra imp-cifra--ok">
          <strong>{resumen.importados}</strong> importados
        </span>
        <span className={`imp-cifra${resumen.rechazados ? ' imp-cifra--error' : ''}`}>
          <strong>{resumen.rechazados}</strong> rechazados
        </span>
        <span className="imp-cifra">
          <strong>{filasPendientes}</strong> sin importar
        </span>
      </div>

      <p>
        {resumen.rechazados > 0
          ? 'Vuelva a la revisión para corregir los equipos rechazados. Los ya importados no se enviarán de nuevo.'
          : filasPendientes > 0
            ? 'Quedan equipos que no seleccionó; puede revisarlos ahora o cerrar.'
            : 'Los equipos importados ya están disponibles en Inventario.'}
      </p>
    </div>
  );
}
