const pool = require('../config/database');
const { consultarAsistente, iaConfigurada, validarSolicitud } = require('../services/iaAsistente');

function estadoAsistente(req, res) {
  res.json({ success: true, disponible: iaConfigurada() });
}

async function consultar(req, res) {
  try {
    if (!iaConfigurada()) {
      return res.status(503).json({
        success: false,
        message: 'El asistente aún no está configurado. Avise al administrador del sistema.',
      });
    }
    const { pregunta, historial } = validarSolicitud(req.body);
    const resultado = await consultarAsistente({
      pregunta,
      historial,
      usuario: req.usuario,
      db: pool,
    });
    return res.json({ success: true, ...resultado });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ success: false, message: error.message });
    }
    console.error('Error en el asistente:', error);
    return res
      .status(500)
      .json({ success: false, message: 'No se pudo procesar la consulta al asistente.' });
  }
}

module.exports = { consultar, estadoAsistente };
