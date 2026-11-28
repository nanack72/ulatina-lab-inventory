const express = require('express');
const router = express.Router();

const { obtenerCategorias } = require('../controllers/categoriasController');
const { verificarToken } = require('../middlewares/authMiddleware');

router.get('/', verificarToken, obtenerCategorias);

module.exports = router;
