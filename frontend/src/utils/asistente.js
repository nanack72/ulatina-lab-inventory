export const SUGERENCIAS_ASISTENTE = [
  '¿Cuántos equipos no están operativos?',
  '¿Qué equipos requieren revisión por antigüedad?',
  'Muéstrame los mantenimientos abiertos',
  '¿Cuáles son los pasos para registrar un equipo?',
];

const ETIQUETAS_HERRAMIENTAS = {
  buscar_equipos: 'Inventario de equipos',
  resumen_inventario: 'Resumen del inventario',
  listar_mantenimientos: 'Bitácora de mantenimiento',
};

// Fuentes consultadas, sin repetir y en el orden en que se usaron.
export function fuentesConsultadas(herramientas = []) {
  return [...new Set(herramientas)].map((nombre) => ETIQUETAS_HERRAMIENTAS[nombre]).filter(Boolean);
}

// El servidor solo necesita el texto de cada turno, no las fuentes ni los errores.
export function historialParaEnviar(mensajes) {
  return mensajes
    .filter((mensaje) => !mensaje.error)
    .map(({ role, content }) => ({ role, content }));
}

// Limita el campo a cinco líneas visuales, incluyendo padding y bordes.
export function ajustarAlturaPregunta(campo, obtenerEstilo = getComputedStyle) {
  const estilo = obtenerEstilo(campo);
  const numero = (valor) => Number.parseFloat(valor) || 0;
  const bordes = numero(estilo.borderTopWidth) + numero(estilo.borderBottomWidth);
  const padding = numero(estilo.paddingTop) + numero(estilo.paddingBottom);
  const maximo = Math.ceil(numero(estilo.lineHeight) * 5 + padding + bordes);
  const minimo = Math.ceil(numero(estilo.minHeight));
  campo.style.overflowY = 'hidden';
  campo.style.height = '0px';
  const necesaria = campo.scrollHeight + bordes;
  campo.style.height = `${Math.max(minimo, Math.min(necesaria, maximo))}px`;
  campo.style.overflowY = necesaria > maximo ? 'auto' : 'hidden';
}
