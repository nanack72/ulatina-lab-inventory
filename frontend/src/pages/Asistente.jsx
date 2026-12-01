import { useEffect, useRef, useState } from 'react';
import { Sparkles, Send, Trash2 } from 'lucide-react';
import Notificacion from '../components/comunes/Notificacion';
import { asistenteDisponible, consultarAsistente } from '../services/iaService';
import { SUGERENCIAS_ASISTENTE, fuentesConsultadas, historialParaEnviar } from '../utils/asistente';
import '../styles/asistente.css';

const MAX_PREGUNTA = 500;

export default function Asistente({ token }) {
  const [disponible, setDisponible] = useState(null);
  const [mensajes, setMensajes] = useState([]);
  const [pregunta, setPregunta] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const finRef = useRef(null);
  const enviandoRef = useRef(false);
  const controladorRef = useRef(null);

  useEffect(() => {
    const controlador = new AbortController();
    asistenteDisponible(token, controlador.signal)
      .then(setDisponible)
      .catch((err) => {
        if (controlador.signal.aborted) return;
        setDisponible(false);
        setError(err.message);
      });
    return () => controlador.abort();
  }, [token]);

  useEffect(() => () => controladorRef.current?.abort(), []);

  useEffect(() => {
    finRef.current?.scrollIntoView?.({ block: 'end' });
  }, [mensajes, enviando]);

  async function enviar(texto) {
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
  }

  function limpiar() {
    if (enviandoRef.current) return;
    setMensajes([]);
    setError('');
  }

  const sinMensajes = mensajes.length === 0;

  return (
    <div className="asi-pagina">
      <header className="inv-encabezado">
        <div className="inv-encabezado-texto">
          <h1>Asistente</h1>
          <p>Consulte el inventario y los mantenimientos con preguntas en lenguaje natural.</p>
        </div>
        <div className="inv-acciones">
          <button
            type="button"
            className="btn btn-lg btn-contorno"
            disabled={sinMensajes || enviando}
            onClick={limpiar}
          >
            <Trash2 size={16} aria-hidden="true" />
            Nueva conversación
          </button>
        </div>
      </header>

      {disponible === false && !error && (
        <Notificacion tipo="error">
          El asistente aún no está configurado. Avise al administrador del sistema.
        </Notificacion>
      )}

      <section className="inv-contenedor asi-chat" aria-label="Conversación con el asistente">
        <div className="asi-mensajes" role="log" aria-live="polite" aria-busy={enviando}>
          {sinMensajes && (
            <div className="asi-inicio">
              <span className="asi-inicio-icono" aria-hidden="true">
                <Sparkles size={22} />
              </span>
              <h2>¿Qué desea consultar?</h2>
              <p>
                Solo veo los equipos de las sedes y laboratorios que usted tiene asignados, y no
                puedo modificar nada.
              </p>
              <div className="asi-sugerencias">
                {SUGERENCIAS_ASISTENTE.map((sugerencia) => (
                  <button
                    key={sugerencia}
                    type="button"
                    disabled={!disponible || enviando}
                    onClick={() => enviar(sugerencia)}
                  >
                    {sugerencia}
                  </button>
                ))}
              </div>
            </div>
          )}

          {mensajes.map((mensaje, indice) => (
            <article
              key={indice}
              className={`asi-mensaje asi-mensaje--${mensaje.role === 'user' ? 'usuario' : 'asistente'}`}
            >
              <span className="inv-sr-only">
                {mensaje.role === 'user' ? 'Usted dijo:' : 'El asistente respondió:'}
              </span>
              <p>{mensaje.content}</p>
              {fuentesConsultadas(mensaje.herramientas).length > 0 && (
                <small className="asi-fuentes">
                  Consultó: {fuentesConsultadas(mensaje.herramientas).join(' · ')}
                </small>
              )}
            </article>
          ))}

          {enviando && (
            <div className="asi-mensaje asi-mensaje--asistente asi-pensando" role="status">
              <span className="asi-puntos" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              Consultando el inventario…
            </div>
          )}
          <div ref={finRef} />
        </div>

        {error && (
          <Notificacion tipo="error" alCerrar={() => setError('')}>
            {error}
          </Notificacion>
        )}

        <form
          className="asi-formulario"
          onSubmit={(evento) => {
            evento.preventDefault();
            enviar(pregunta);
          }}
        >
          <label className="inv-sr-only" htmlFor="asi-pregunta">
            Escriba su pregunta
          </label>
          <textarea
            id="asi-pregunta"
            rows={1}
            maxLength={MAX_PREGUNTA}
            placeholder="Escriba su pregunta…"
            value={pregunta}
            disabled={!disponible || enviando}
            onChange={(evento) => setPregunta(evento.target.value)}
            onKeyDown={(evento) => {
              if (evento.key === 'Enter' && !evento.shiftKey && !evento.nativeEvent.isComposing) {
                evento.preventDefault();
                enviar(pregunta);
              }
            }}
          />
          <button
            type="submit"
            className="btn btn-primario"
            disabled={!disponible || enviando || !pregunta.trim()}
          >
            <Send size={16} aria-hidden="true" />
            Enviar
          </button>
        </form>
        <p className="asi-aviso">
          Las respuestas las genera una IA y pueden contener errores. Verifique los datos
          importantes en el inventario.
        </p>
      </section>
    </div>
  );
}
