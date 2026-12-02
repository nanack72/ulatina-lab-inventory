import { useCallback, useEffect, useRef, useState } from 'react';
import { asistenteDisponible, consultarAsistente } from '../../services/iaService';
import { historialParaEnviar } from '../../utils/asistente';

// Estado de la conversación. Vive fuera del panel para que cerrarlo no la borre.
// `activo` evita consultar la disponibilidad hasta que se abra el asistente.
export function useAsistente(token, activo) {
  const [disponible, setDisponible] = useState(null);
  const [mensajes, setMensajes] = useState([]);
  const [pregunta, setPregunta] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const enviandoRef = useRef(false);
  const controladorRef = useRef(null);

  useEffect(() => {
    if (!activo) return undefined;
    const controlador = new AbortController();
    asistenteDisponible(token, controlador.signal)
      .then(setDisponible)
      .catch((err) => {
        if (controlador.signal.aborted) return;
        setDisponible(false);
        setError(err.message);
      });
    return () => controlador.abort();
  }, [token, activo]);

  useEffect(() => () => controladorRef.current?.abort(), []);

  const enviar = useCallback(
    async (texto) => {
      const contenido = texto.trim();
      if (!contenido || enviandoRef.current) return;

      enviandoRef.current = true;
      setEnviando(true);
      setError('');
      const historial = historialParaEnviar(mensajes);
      setMensajes((anteriores) => [...anteriores, { role: 'user', content: contenido }]);
      setPregunta('');

      const controlador = new AbortController();
      controladorRef.current = controlador;

      try {
        const resultado = await consultarAsistente(contenido, historial, token, controlador.signal);
        setMensajes((anteriores) => [
          ...anteriores,
          { role: 'assistant', content: resultado.respuesta, herramientas: resultado.herramientas },
        ]);
      } catch (err) {
        if (controlador.signal.aborted) return;
        setMensajes((anteriores) => anteriores.slice(0, -1));
        setPregunta(contenido);
        setError(err.message);
      } finally {
        enviandoRef.current = false;
        setEnviando(false);
      }
    },
    [mensajes, token]
  );

  const limpiar = useCallback(() => {
    if (enviandoRef.current) return;
    setMensajes([]);
    setError('');
  }, []);

  return {
    disponible,
    mensajes,
    pregunta,
    setPregunta,
    enviando,
    error,
    cerrarError: () => setError(''),
    enviar,
    limpiar,
  };
}
