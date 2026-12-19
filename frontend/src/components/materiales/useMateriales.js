import { useEffect, useState } from 'react';
import { solicitarMateriales } from '../../services/materialesCursosService';

export function useMateriales(token, ruta, recarga = 0) {
  const identidad = `${token}|${ruta}`;
  const clave = `${identidad}|${recarga}`;
  const [resultado, setResultado] = useState(null);
  useEffect(() => {
    if (!token || !ruta) return undefined;
    const controller = new AbortController();
    solicitarMateriales(token, ruta, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setResultado({ identidad, clave, data, error: '' });
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          setResultado({ identidad, clave, data: null, error: error.message });
      });
    return () => controller.abort();
  }, [token, ruta, identidad, clave]);
  if (!ruta) return { data: null, error: '', cargando: false };
  return resultado?.clave === clave
    ? { ...resultado, cargando: false }
    : {
        data: resultado?.identidad === identidad ? resultado.data : null,
        error: '',
        cargando: true,
      };
}
