// Revisa la configuración mínima antes de aceptar peticiones.
// En producción un problema detiene el arranque; en desarrollo solo se advierte.
const SECRETOS_DE_EJEMPLO = new Set([
  'tu_secreto_super_seguro_para_jwt',
  'cambiar_por_un_secreto_largo_y_aleatorio',
  'secret',
  'changeme',
]);

function problemasDeEntorno(env = process.env) {
  const problemas = [];
  const secreto = env.JWT_SECRET || '';

  if (!secreto) {
    problemas.push('JWT_SECRET no está configurado.');
  } else if (SECRETOS_DE_EJEMPLO.has(secreto.toLowerCase())) {
    problemas.push('JWT_SECRET usa el valor de ejemplo; genere uno propio.');
  } else if (secreto.length < 32) {
    problemas.push('JWT_SECRET debe tener al menos 32 caracteres.');
  }

  if (!env.DATABASE_URL) {
    problemas.push('DATABASE_URL no está configurado.');
  }

  return problemas;
}

function validarEntorno(env = process.env) {
  const problemas = problemasDeEntorno(env);

  if (!problemas.length) return;

  const detalle = problemas.map((p) => `  - ${p}`).join('\n');

  if (env.NODE_ENV === 'production') {
    console.error(`Configuración insegura o incompleta:\n${detalle}`);
    process.exit(1);
  }

  console.warn(`Advertencia de configuración:\n${detalle}`);
}

module.exports = { problemasDeEntorno, validarEntorno };
