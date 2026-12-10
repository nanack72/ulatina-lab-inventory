import { useEffect, useLayoutEffect, useRef } from 'react';
import { Send, Sparkles } from 'lucide-react';
import Notificacion from '../comunes/Notificacion';
import { SUGERENCIAS_ASISTENTE, ajustarAlturaPregunta } from '../../utils/asistente';
import {
  MensajeAsistente,
  MensajeUsuario,
  IndicadorAnalizando,
  AvatarIA,
} from './MensajeAsistente';

const MAX_PREGUNTA = 500;

export default function ChatAsistente({ asistente, visible }) {
  const { disponible, mensajes, pregunta, setPregunta, enviando, error, cerrarError, enviar } =
    asistente;
  const finRef = useRef(null);
  const mensajesRef = useRef(null);
  const campoRef = useRef(null);

  // Una respuesta nueva se lee desde su inicio; mientras se analiza, se muestra el final.
  useEffect(() => {
    const lista = mensajesRef.current;
    if (!visible || !lista) return;
    const ultimo = lista.querySelector('.asi-fila:last-of-type');
    const esRespuesta = !enviando && ultimo?.classList.contains('asi-fila--asistente');
    if (esRespuesta) lista.scrollTo?.({ top: Math.max(ultimo.offsetTop - 16, 0) });
    else finRef.current?.scrollIntoView?.({ block: 'end' });
  }, [mensajes, enviando, visible]);

  // Ajustar al escribir, pegar, enviar, reabrir y cambiar el ancho del panel.
  useLayoutEffect(() => {
    const campo = campoRef.current;
    if (!visible || !campo) return undefined;
    const ajustar = () => ajustarAlturaPregunta(campo);
    ajustar();
    let ancho = campo.offsetWidth;
    const observador = new ResizeObserver(() => {
      if (campo.offsetWidth === ancho) return;
      ajustar();
      ancho = campo.offsetWidth;
    });
    observador.observe(campo);
    return () => observador.disconnect();
  }, [pregunta, visible]);

  // El cursor vuelve al campo al abrir el chat y después de cada respuesta.
  useEffect(() => {
    if (visible && disponible && !enviando) campoRef.current?.focus({ preventScroll: true });
  }, [visible, disponible, enviando]);

  return (
    <>
      <div
        ref={mensajesRef}
        className="asi-mensajes"
        role="log"
        aria-live="polite"
        aria-busy={enviando}
      >
        {mensajes.length === 0 && (
          <div className="asi-inicio">
            <div className="asi-fila asi-fila--asistente">
              <AvatarIA />
              <div className="asi-tarjeta asi-saludo">
                <p>Hola, soy el asistente del inventario.</p>
                <p>
                  {disponible === false
                    ? 'Aún no está configurado. Avise al administrador del sistema.'
                    : 'Puedo consultar sus sedes y laboratorios y explicar cómo usar el sistema. No puedo modificar datos.'}
                </p>
              </div>
            </div>
            <div className="asi-sugerencias">
              {SUGERENCIAS_ASISTENTE.map((sugerencia) => (
                <button
                  key={sugerencia}
                  type="button"
                  disabled={!disponible || enviando}
                  onClick={() => enviar(sugerencia)}
                >
                  <Sparkles size={13} aria-hidden="true" />
                  {sugerencia}
                </button>
              ))}
            </div>
          </div>
        )}

        {mensajes.map((mensaje, indice) =>
          mensaje.role === 'user' ? (
            <MensajeUsuario key={indice} mensaje={mensaje} />
          ) : (
            <MensajeAsistente key={indice} mensaje={mensaje} />
          )
        )}

        {enviando && <IndicadorAnalizando />}
        <div ref={finRef} />
      </div>

      {error && (
        <Notificacion tipo="error" alCerrar={cerrarError}>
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
          ref={campoRef}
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
          className="asi-enviar"
          aria-label="Enviar pregunta"
          disabled={!disponible || enviando || !pregunta.trim()}
        >
          <Send size={18} aria-hidden="true" />
        </button>
      </form>
      <p className="asi-aviso">
        Las respuestas las genera una IA y pueden contener errores. Verifique los datos importantes.
      </p>
    </>
  );
}
