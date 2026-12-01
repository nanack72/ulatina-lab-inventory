export const SUGERENCIAS_ASISTENTE = [
  '¿Cuántos equipos no están operativos?',
  '¿Qué equipos requieren revisión por antigüedad?',
  'Muéstrame los mantenimientos abiertos',
  '¿Qué equipos están en mantenimiento ahora?',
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
