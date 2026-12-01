const express = require('express');
const router = express.Router();
const { verificarToken } = require('../middlewares/authMiddleware');

const { obtenerCategorias } = require('../controllers/categoriasController');

// Los catálogos solo se entregan a sesiones iniciadas.
router.use(verificarToken);
router.get('/', obtenerCategorias);

module.exports = router;
