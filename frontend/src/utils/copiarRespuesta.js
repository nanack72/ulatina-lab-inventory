import { textoPlano } from './markdownAsistente.js';

// Para Word o Google Docs las tablas deben pegarse como tablas con bordes.
function htmlParaPegar(nodo) {
  const copia = nodo.cloneNode(true);
  copia.querySelectorAll('button').forEach((boton) => boton.remove());
  copia.querySelectorAll('table').forEach((tabla) => {
    tabla.setAttribute('border', '1');
    tabla.setAttribute('cellpadding', '5');
    tabla.setAttribute('style', 'border-collapse:collapse');
  });
  return copia.innerHTML;
}

function copiarConSeleccion(texto) {
  const campo = document.createElement('textarea');
  campo.value = texto;
  campo.setAttribute('readonly', '');
  campo.style.cssText = 'position:fixed;top:0;left:-9999px;opacity:0';
  document.body.appendChild(campo);
  campo.select();
  try {
    return document.execCommand('copy');
  } finally {
    campo.remove();
  }
}

// Devuelve true si se pudo copiar. Con un nodo, copia también el formato (tablas,
// negritas, listas); sin él, o si el navegador no lo permite, copia texto plano.
export async function copiarRespuesta(contenido, nodo) {
  const texto = textoPlano(contenido);
  try {
    if (nodo && navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/plain': new Blob([texto], { type: 'text/plain' }),
          'text/html': new Blob([htmlParaPegar(nodo)], { type: 'text/html' }),
        }),
      ]);
      return true;
    }
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    return copiarConSeleccion(texto);
  }
}
