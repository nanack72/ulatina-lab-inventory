import { useEffect, useRef, useState } from 'react';
import { Maximize2, Minimize2, RotateCcw, Sparkles, X } from 'lucide-react';
import ChatAsistente from './ChatAsistente';
import { useAsistente } from './useAsistente';
import '../../styles/asistente.css';
import '../../styles/asistenteFlotante.css';

export default function AsistenteFlotante({ token }) {
  const [abierto, setAbierto] = useState(false);
  const [expandido, setExpandido] = useState(false);
  const [montado, setMontado] = useState(false);
  const botonRef = useRef(null);
  const asistente = useAsistente(token, montado);

  function alternar() {
    setMontado(true);
    setAbierto((actual) => !actual);
  }

  function cerrar() {
    setAbierto(false);
    // El botón puede estar oculto mientras el chat está abierto (celulares).
    requestAnimationFrame(() => botonRef.current?.focus());
  }

  useEffect(() => {
    if (!abierto) return undefined;
    const alPulsar = (evento) => {
      if (evento.key === 'Escape') cerrar();
    };
    document.addEventListener('keydown', alPulsar);
    return () => document.removeEventListener('keydown', alPulsar);
  }, [abierto]);

  return (
    <>
      {montado && (
        <section
          className={`asi-panel ${expandido ? 'asi-panel--grande' : ''}`}
          role="dialog"
          aria-label="Asistente IA"
          hidden={!abierto}
        >
          <header className="asi-panel-cabecera">
            <span className="asi-panel-titulo">
              <Sparkles size={18} aria-hidden="true" />
              Asistente IA
            </span>
            <div className="asi-panel-acciones">
              <button
                type="button"
                aria-label="Nueva conversación"
                title="Nueva conversación"
                disabled={asistente.mensajes.length === 0 || asistente.enviando}
                onClick={asistente.limpiar}
              >
                <RotateCcw size={16} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="asi-panel-expandir"
                aria-label={expandido ? 'Reducir chat' : 'Expandir chat'}
                title={expandido ? 'Reducir' : 'Expandir'}
                onClick={() => setExpandido((actual) => !actual)}
              >
                {expandido ? (
                  <Minimize2 size={16} aria-hidden="true" />
                ) : (
                  <Maximize2 size={16} aria-hidden="true" />
                )}
              </button>
              <button type="button" aria-label="Cerrar asistente" title="Cerrar" onClick={cerrar}>
                <X size={18} aria-hidden="true" />
              </button>
            </div>
          </header>

          <ChatAsistente asistente={asistente} visible={abierto} />
        </section>
      )}

      <button
        ref={botonRef}
        type="button"
        className={`asi-fab ${abierto ? 'asi-fab--abierto' : ''}`}
        aria-label={abierto ? 'Cerrar asistente IA' : 'Abrir asistente IA'}
        aria-expanded={abierto}
        onClick={alternar}
      >
        {abierto ? <X size={24} aria-hidden="true" /> : <Sparkles size={24} aria-hidden="true" />}
        <span className="asi-fab-texto" aria-hidden="true">
          Asistente IA
        </span>
      </button>
    </>
  );
}
