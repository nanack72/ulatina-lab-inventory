const sharp = require('sharp');
const { comprimirImagen } = require('../utils/compresionImagen');
const { MAX_IMAGEN, MAX_IMAGENES, errorSolicitud, validarLista } = require('../utils/validacionMateriales');

// Una imagen JPEG por partida para poder incluirla también en ExcelJS.
// Reutilizamos las validaciones por firma, límites de píxeles y orientación de Sharp.
async function optimizar(buffer) {
  if (!Buffer.isBuffer(buffer) || !buffer.length || buffer.length > 1024 * 1024) {
    throw errorSolicitud('La fotografía de referencia debe pesar hasta 1 MB.');
  }
  const resultado = await comprimirImagen(buffer, { maxAncho: 1000, maxAlto: 1000 });
  let salida = await sharp(resultado.buffer).flatten({ background: '#ffffff' }).jpeg({ quality: 76 }).toBuffer();
  if (salida.length > MAX_IMAGEN) {
    salida = await sharp(resultado.buffer).resize({ width: 700, height: 700, fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' }).jpeg({ quality: 60 }).toBuffer();
  }
  if (salida.length > MAX_IMAGEN) throw errorSolicitud('La imagen optimizada es demasiado grande.');
  return salida;
}
function decodificar(valor) {
  if (valor == null || valor === '') return null;
  if (typeof valor !== 'string' || valor.length > 1400000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(valor) || valor.length % 4 !== 0) {
    throw errorSolicitud('Fotografía de referencia no válida.');
  }
  return Buffer.from(valor, 'base64');
}
async function prepararPartidas(items) {
  const datos = validarLista(items);
  let total = 0;
  for (let i = 0; i < datos.length; i += 1) {
    try {
      const original = decodificar(items[i].imagen_base64);
      datos[i].imagen = original ? await optimizar(original) : null;
      total += datos[i].imagen?.length || 0;
      if (total > MAX_IMAGENES) throw errorSolicitud('Las fotografías optimizadas superan 2 MB por solicitud.');
    } catch (error) {
      throw errorSolicitud(`Partida ${i + 1}: ${error.message}`, error.status || 400);
    }
  }
  return datos;
}
module.exports = { optimizar, prepararPartidas };
