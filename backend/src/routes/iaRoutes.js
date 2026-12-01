const express = require('express');
const rateLimit = require('express-rate-limit');
const { verificarToken } = require('../middlewares/authMiddleware');
const { consultar, estadoAsistente } = require('../controllers/iaController');

const router = express.Router();

// Cada consulta cuesta dinero: se limita por usuario, no solo por IP.
const limitarConsultas = rateLimit({
  windowMs: 60 * 1000,
  limit: Number(process.env.IA_LIMITE_POR_MINUTO) || 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
  keyGenerator: (req) => `usuario-${req.usuario?.id_usuario ?? req.usuario?.idUsuario}`,
  message: {
    success: false,
    message: 'Hizo demasiadas consultas al asistente. Espere un momento.',
  },
});

router.use(verificarToken);
router.get('/estado', estadoAsistente);
router.post('/consultar', limitarConsultas, consultar);

module.exports = router;
