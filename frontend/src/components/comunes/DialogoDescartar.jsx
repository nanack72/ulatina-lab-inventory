import { useEffect, useId, useRef } from 'react';
import '../../styles/configuracion.css';

// Confirmación propia (reemplaza a window.confirm) para salir con datos sin guardar.
export default function DialogoDescartar({
  abierto,
  titulo = 'Descartar los cambios',
  texto = 'Tiene datos sin guardar. Si sale ahora, se perderán.',
  textoSeguir = 'Seguir editando',
  textoDescartar = 'Salir y descartar',
  onSeguir,
  onDescartar,
}) {
  const dialogo = useRef(null);
  const id = useId();

  useEffect(() => {
    const el = dialogo.current;
    if (!el) return;
    if (abierto && !el.open) el.showModal();
    if (!abierto && el.open) el.close();
  }, [abierto]);

  return (
    <dialog ref={dialogo} className="cfg-dialogo" aria-labelledby={id} onClose={onSeguir}>
      <h2 id={id}>{titulo}</h2>
      <p className="cfg-confirmacion">{texto}</p>
      <div className="cfg-modal-acciones">
        <button autoFocus type="button" className="btn btn-secundario" onClick={onSeguir}>
          {textoSeguir}
        </button>
        <button type="button" className="btn btn-peligro" onClick={onDescartar}>
          {textoDescartar}
        </button>
      </div>
    </dialog>
  );
}
