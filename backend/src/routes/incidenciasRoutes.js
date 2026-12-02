const express = require('express');
const router = express.Router();

const {
  crearIncidencia,
  obtenerIncidencias,
  actualizarEstadoIncidencia,
} = require('../controllers/incidenciasController');

const { verificarToken } = require('../middlewares/authMiddleware');
const { permitirRoles } = require('../middlewares/permisosMiddleware');

/**
 * Rutas para el Módulo de Reportes de Incidencias Técnicas.
 * Requieren JWT válido y control de roles por sede y laboratorio.
 */
const ROLES_OPERATIVOS = [
  'SuperAdministrador',
  'Superadministrador',
  'Administrador',
  'Coordinador',
  'Director',
  'Tecnico',
  'Técnico',
];

const ROLES_REPORTE_INCIDENCIA = [...ROLES_OPERATIVOS, 'Profesor', 'Profesora', 'Docente'];

router.use(verificarToken);

// 1. GET /api/incidencias -> Listar incidencias con filtros.
router.get('/', obtenerIncidencias);

// 2. POST /api/incidencias -> Registrar reporte de falla (operativos y docentes).
router.post('/', permitirRoles(...ROLES_REPORTE_INCIDENCIA), crearIncidencia);

// 3. PATCH /api/incidencias/:id/estado -> Modificar estado operativo.
router.patch('/:id/estado', permitirRoles(...ROLES_OPERATIVOS), actualizarEstadoIncidencia);

module.exports = router;
