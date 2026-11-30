const express = require('express');
const router = express.Router();

const { obtenerEstados } = require('../controllers/estadosController');
const { verificarToken } = require('../middlewares/authMiddleware');

router.get('/', verificarToken, obtenerEstados);

module.exports = router;
