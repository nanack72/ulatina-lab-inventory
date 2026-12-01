const express = require('express');
const router = express.Router();
const { verificarToken } = require('../middlewares/authMiddleware');

const { obtenerSedes } = require('../controllers/sedesController');

// Los catálogos solo se entregan a sesiones iniciadas.
router.use(verificarToken);
router.get('/', obtenerSedes);

module.exports = router;
