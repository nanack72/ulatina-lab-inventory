const express = require('express');
const router = express.Router();
const { verificarToken } = require('../middlewares/authMiddleware');

const { obtenerEstados } = require('../controllers/estadosController');

// Los catálogos solo se entregan a sesiones iniciadas.
router.use(verificarToken);
router.get('/', obtenerEstados);

module.exports = router;
