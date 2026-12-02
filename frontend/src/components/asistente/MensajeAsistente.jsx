import { useRef } from 'react';
import { Database, Sparkles } from 'lucide-react';
import ContenidoRespuesta from './ContenidoRespuesta';
import BotonCopiar from './BotonCopiar';
import { fuentesConsultadas } from '../../utils/asistente';

export function AvatarIA() {
  return (
    <span className="asi-avatar" aria-hidden="true">
      <Sparkles size={16} />
    </span>
  );
}

export function MensajeAsistente({ mensaje }) {
  const contenidoRef = useRef(null);
  const fuentes = fuentesConsultadas(mensaje.herramientas);

  return (
    <article className="asi-fila asi-fila--asistente">
      <AvatarIA />
      <div className="asi-tarjeta">
        <header className="asi-tarjeta-cabecera">
          <span className="asi-tarjeta-titulo">Asistente IA</span>
          <BotonCopiar contenido={mensaje.content} nodoRef={contenidoRef} />
        </header>
        <ContenidoRespuesta contenido={mensaje.content} innerRef={contenidoRef} />
        {fuentes.length > 0 && (
          <footer className="asi-fuentes">
            <Database size={12} aria-hidden="true" />
            <span>Fuentes: {fuentes.join(' · ')}</span>
          </footer>
        )}
      </div>
    </article>
  );
}

export function MensajeUsuario({ mensaje }) {
  return (
    <article className="asi-fila asi-fila--usuario">
      <span className="inv-sr-only">Usted:</span>
      <div className="asi-burbuja">{mensaje.content}</div>
    </article>
  );
}

export function IndicadorAnalizando() {
  return (
    <div className="asi-fila asi-fila--asistente" role="status">
      <AvatarIA />
      <div className="asi-tarjeta asi-analizando">
        <span className="asi-puntos" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <span className="asi-analizando-texto">Analizando su consulta…</span>
      </div>
    </div>
  );
}
