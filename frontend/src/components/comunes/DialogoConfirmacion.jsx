import { useEffect, useId, useRef } from 'react';
import '../../styles/configuracion.css';

// Confirmación propia (reemplaza a window.confirm) para acciones que piden estar seguro.
export default function DialogoConfirmacion({
  abierto,
  titulo = 'Confirmar acción',
  texto = '',
  textoAceptar = 'Aceptar',
  textoCancelar = 'Cancelar',
  peligro = false,
  onAceptar,
  onCancelar,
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
    <dialog ref={dialogo} className="cfg-dialogo" aria-labelledby={id} onClose={onCancelar}>
      <h2 id={id}>{titulo}</h2>
      {texto && <p className="cfg-confirmacion">{texto}</p>}
      <div className="cfg-modal-acciones">
        <button autoFocus={peligro} type="button" className="btn btn-secundario" onClick={onCancelar}>
          {textoCancelar}
        </button>
        <button
          autoFocus={!peligro}
          type="button"
          className={peligro ? 'btn btn-peligro' : 'btn btn-primario'}
          onClick={onAceptar}
        >
          {textoAceptar}
        </button>
      </div>
    </dialog>
  );
}
