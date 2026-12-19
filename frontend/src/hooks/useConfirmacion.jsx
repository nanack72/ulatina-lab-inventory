import { useCallback, useRef, useState } from 'react';
import DialogoConfirmacion from '../components/comunes/DialogoConfirmacion';

// Uso: const [confirmar, dialogo] = useConfirmacion();
//      if (await confirmar({ titulo, texto, peligro: true })) { ... }
// Se pinta {dialogo} una sola vez dentro del componente.
export function useConfirmacion() {
  const [opciones, setOpciones] = useState(null);
  const resolver = useRef(null);

  const confirmar = useCallback(
    (datos) =>
      new Promise((resolve) => {
        resolver.current = resolve;
        setOpciones(datos);
      }),
    []
  );

  const cerrar = (resultado) => {
    resolver.current?.(resultado);
    resolver.current = null;
    setOpciones(null);
  };

  const dialogo = (
    <DialogoConfirmacion
      abierto={Boolean(opciones)}
      {...opciones}
      onAceptar={() => cerrar(true)}
      onCancelar={() => cerrar(false)}
    />
  );

  return [confirmar, dialogo];
}
