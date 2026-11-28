const express = require('express');
const router = express.Router();

const { obtenerSedes } = require('../controllers/sedesController');
const { verificarToken } = require('../middlewares/authMiddleware');

router.get('/', verificarToken, obtenerSedes);

module.exports = router;
