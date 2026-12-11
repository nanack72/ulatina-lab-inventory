// Mensaje que se muestra mientras se descarga una pantalla.
export default function PantallaCarga() {
  return (
    <div className="carga-pantalla" role="status" aria-live="polite">
      <span className="carga-pantalla__giro" aria-hidden="true" />
      Cargando…
    </div>
  );
}
