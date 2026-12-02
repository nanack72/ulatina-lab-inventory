// Respuestas finales de la API: siempre JSON y sin detalles internos.
function rutaNoEncontrada(req, res) {
  res.status(404).json({
    success: false,
    message: 'El recurso solicitado no existe.',
  });
}

function manejadorErrores(error, req, res, next) {
  if (res.headersSent) return next(error);

  console.error(`Error no controlado en ${req.method} ${req.originalUrl}:`, error);

  const estado = Number(error.status || error.statusCode);
  const esDelCliente = estado >= 400 && estado < 500;

  return res.status(esDelCliente ? estado : 500).json({
    success: false,
    message: esDelCliente
      ? 'La solicitud no es válida.'
      : 'Ocurrió un error interno. Intente nuevamente más tarde.',
  });
}

module.exports = { rutaNoEncontrada, manejadorErrores };
