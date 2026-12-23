const express = require('express');
const { readFile } = require('node:fs/promises');
const path = require('node:path');
const multer = require('multer');
const pool = require('../config/database');
const { verificarToken } = require('../middlewares/authMiddleware');
const servicio = require('../services/materialesService');
const excel = require('../services/materialesExcel');
const { entero, alcance, errorSolicitud } = require('../utils/validacionMateriales');

const router = express.Router();
router.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
router.use(verificarToken);

// Conserva el contrato success/data/message que consume el frontend existente.
function responder(fn, status = 200) {
  return async (req, res, next) => {
    try {
      const data = await fn(req, res);
      if (!res.headersSent) res.status(status).json({ success: true, data });
    } catch (error) {
      if (res.headersSent) return next(error);
      if (error.status >= 400 && error.status < 500) {
        return res.status(error.status).json({ success: false, message: error.message });
      }
      if (error.code === '23505') return res.status(409).json({ success: false, message: 'Ya existe un registro con estos datos.' });
      if (['23503', '23514', '22001'].includes(error.code)) return res.status(400).json({ success: false, message: 'Revise los catálogos y valores de la solicitud.' });
      return next(error);
    }
  };
}
router.get('/acceso', responder(req => servicio.acceso(req.usuario)));
router.use(async (req, res, next) => {
  try {
    const a = await servicio.acceso(req.usuario);
    if (!a.autorizado) return res.status(403).json({ success: false, message: 'No tiene acceso al módulo de materiales para cursos.' });
    req.accesoMateriales = a;
    return next();
  } catch (error) { return next(error); }
});
// Límite de JSON especial únicamente después de autenticar y autorizar.
router.use('/solicitudes', express.json({ limit: '6mb' }));
router.use(express.json());
router.param('id', (req, res, next, id) => {
  try { req.idMateriales = entero(id); next(); }
  catch (error) { res.status(400).json({ success: false, message: error.message }); }
});
router.get('/catalogos', responder(req => servicio.catalogos(req.usuario)));
router.get('/solicitudes', responder(req => servicio.listar(req.usuario, req.query)));
router.get('/consolidado', responder(req => servicio.consolidado(req.usuario, req.query)));
router.post('/solicitudes', responder(req => servicio.crear(req.usuario, req.body || {}), 201));
router.get('/solicitudes/:id', responder(req => servicio.detalle(req.usuario, req.idMateriales)));
router.put('/solicitudes/:id', responder(req => servicio.editar(req.usuario, req.idMateriales, req.body || {})));
router.patch('/solicitudes/:id/estado', responder(req => servicio.cambiarEstado(req.usuario, req.idMateriales, req.body || {})));
router.get('/solicitudes/:id/historial/:evento', responder(req => servicio.detalleHistorial(req.usuario, req.idMateriales, entero(req.params.evento, 'Evento'))));
router.post('/periodos', responder(req => servicio.guardarPeriodo(req.usuario, req.body || {}), 201));
router.patch('/periodos/:id', responder(req => servicio.guardarPeriodo(req.usuario, req.body || {}, req.idMateriales)));
router.post('/carreras', responder(req => servicio.guardarCarrera(req.usuario, req.body || {}), 201));
router.put('/carreras/:codigo', responder(req => servicio.guardarCarrera(req.usuario, req.body || {}, req.params.codigo)));
router.get('/accesos', responder(req => servicio.listarAccesos(req.usuario)));
router.get('/configuracion/historial', responder(req => servicio.historialConfiguracion(req.usuario)));
router.post('/accesos', responder(req => servicio.guardarAcceso(req.usuario, req.body || {})));
router.delete('/accesos/:idUsuario/:carrera/:idSede', responder(async req => {
  await servicio.quitarAcceso(req.usuario, req.params);
  return null;
}));

const subir = multer({ storage: multer.memoryStorage(), limits: { fileSize: excel.MAX_ARCHIVO, files: 1, fields: 0, parts: 2 },
  fileFilter(req, file, cb) {
    if (!/\.xlsx$/i.test(file.originalname)) return cb(errorSolicitud('Seleccione un archivo .xlsx.'));
    cb(null, true);
  } }).single('archivo');
// El alcance se valida antes de aceptar el archivo en memoria.
router.post('/importar/preview', async (req, res, next) => {
  try {
    req.datosMateriales = alcance(req.query);
    req.alcanceMateriales = await servicio.verificarAlcance(pool, req.usuario, req.datosMateriales);
    next();
  } catch (error) {
    if (error.status >= 400 && error.status < 500) return res.status(error.status).json({ success: false, message: error.message });
    next(error);
  }
}, (req, res, next) => {
  subir(req, res, error => {
    if (!error && req.file) return next();
    const grande = error?.code === 'LIMIT_FILE_SIZE';
    return res.status(grande ? 413 : 400).json({ success: false, message: grande ? 'El Excel no debe superar 5 MB.' : 'Seleccione un único archivo .xlsx.' });
  });
}, responder(req => excel.importar(req.file.buffer, req.alcanceMateriales, req.usuario, req.datosMateriales.moneda, { esAdmin: servicio.esAdmin(req.usuario) })));

function enviarLibro(res, nombre, buffer) {
  res.set('Cache-Control', 'no-store');
  res.set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.set('Content-Disposition', `attachment; filename="${nombre}.xlsx"`);
  res.send(Buffer.from(buffer));
}
router.get('/plantilla', responder(async (req, res) => {
  const datos = alcance(req.query);
  const autorizados = await servicio.verificarAlcance(pool, req.usuario, datos);
  enviarLibro(res, 'Plantilla-materiales-cursos', await excel.plantilla(autorizados, datos.moneda, req.usuario.nombre));
}));
// El original institucional se entrega únicamente a usuarios con alcance de solicitud válido.
router.get('/plantilla-institucional', responder(async (req, res) => {
  const datos = alcance(req.query);
  await servicio.verificarAlcance(pool, req.usuario, datos);
  const archivo = path.join(__dirname, '../assets/plantilla-materiales-cursos.xlsx');
  enviarLibro(res, 'Insumos para Cursos I Cuatri 2027', await readFile(archivo));
}));
router.get('/exportar', responder(async (req, res) => {
  if (!req.accesoMateriales.puede_revisar) throw errorSolicitud('No tiene permisos para consolidar solicitudes para Compras.', 403);
  const datos = await servicio.filasExportacion(req.usuario, req.query);
  enviarLibro(res, `Materiales-${datos.periodo.anio}-C${datos.periodo.cuatrimestre}-${datos.moneda}`, await excel.exportar(datos));
}));
module.exports = router;
