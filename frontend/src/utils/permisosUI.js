// Reglas de visibilidad y acciones de interfaz alineadas con el control RBAC del backend.

const ROLES_OPERATIVOS = new Set([
  'superadministrador',
  'administrador',
  'coordinador',
  'director',
  'tecnico',
]);

const ROLES_DOCENTES = new Set(['profesor', 'profesora', 'docente']);

export function normalizarRolUI(rol) {
  const nombre =
    typeof rol === 'object' && rol !== null ? (rol.nombre ?? rol.nombre_rol ?? '') : (rol ?? '');

  return String(nombre)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

export function esSuperadministrador(usuario) {
  return normalizarRolUI(usuario?.rol) === 'superadministrador';
}

export function esRolOperativo(usuario) {
  return ROLES_OPERATIVOS.has(normalizarRolUI(usuario?.rol));
}

export function puedeVerReportes(usuario) {
  return esRolOperativo(usuario);
}

export function puedeGestionarMantenimientos(usuario) {
  return esRolOperativo(usuario);
}

export function puedeReportarIncidencias(usuario) {
  const rol = normalizarRolUI(usuario?.rol);
  return ROLES_OPERATIVOS.has(rol) || ROLES_DOCENTES.has(rol);
}

export function puedeGestionarIncidencias(usuario) {
  return esRolOperativo(usuario);
}
