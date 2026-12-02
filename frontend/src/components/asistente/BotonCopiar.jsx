import { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { copiarRespuesta } from '../../utils/copiarRespuesta';

export default function BotonCopiar({ contenido, nodoRef }) {
  const [estado, setEstado] = useState('reposo');
  const temporizador = useRef(null);

  useEffect(() => () => clearTimeout(temporizador.current), []);

  async function copiar() {
    const copiado = await copiarRespuesta(contenido, nodoRef.current);
    setEstado(copiado ? 'copiado' : 'error');
    clearTimeout(temporizador.current);
    temporizador.current = setTimeout(() => setEstado('reposo'), 2200);
  }

  const etiquetas = { reposo: 'Copiar', copiado: 'Copiado', error: 'No se pudo copiar' };

  return (
    <button
      type="button"
      className={`asi-copiar ${estado === 'copiado' ? 'asi-copiar--listo' : ''}`}
      onClick={copiar}
      aria-label="Copiar respuesta"
      title="Copiar la respuesta para pegarla en un informe"
    >
      {estado === 'copiado' ? (
        <Check size={14} aria-hidden="true" />
      ) : (
        <Copy size={14} aria-hidden="true" />
      )}
      <span aria-live="polite">{etiquetas[estado]}</span>
    </button>
  );
}
