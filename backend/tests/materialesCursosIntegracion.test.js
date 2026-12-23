// Usa una base PGlite aislada, nunca DATABASE_URL ni datos institucionales.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const vm = require('node:vm');
const { PGlite } = require('@electric-sql/pglite');
const ExcelJS = require('exceljs');
const sharp = require('sharp');
const excel = require('../src/services/materialesExcel');

const admin = { idUsuario: 1, rol: 'Superadministrador', nombre: 'Admin ficticio' };
const autor = { idUsuario: 2, rol: 'Tecnico', nombre: 'Solicitante ficticio' };
const revisor = { idUsuario: 3, rol: 'Coordinador', nombre: 'Revisor ficticio' };
const otro = { idUsuario: 4, rol: 'Tecnico', nombre: 'Otro ficticio' };
const item = { curso: 'Redes', objetivo: 'Prácticas de laboratorio', nombre_material: 'Cable UTP', unidad_medida: 'Metro', cantidad: '2.125', precio_unitario: '350.50' };

async function servicioAislado() {
  const db = new PGlite();
  try {
    await db.exec(`CREATE ROLE pes_owner; CREATE ROLE pes_runtime;
      GRANT USAGE, CREATE ON SCHEMA public TO pes_owner;
      GRANT USAGE ON SCHEMA public TO pes_runtime;
      SET ROLE pes_owner;
      CREATE TABLE public.usuario (id_usuario integer PRIMARY KEY, nombre_completo varchar(150) NOT NULL, correo_institucional varchar(150) NOT NULL, activo boolean NOT NULL DEFAULT true);
      CREATE TABLE public.sede (id_sede integer PRIMARY KEY, nombre varchar(150) NOT NULL);
      INSERT INTO public.usuario (id_usuario,nombre_completo,correo_institucional) VALUES (1,'Admin ficticio','admin@example.org'),(2,'Solicitante ficticio','autor@example.org'),(3,'Revisor ficticio','revisor@example.org'),(4,'Otro ficticio','otro@example.org');
      INSERT INTO public.sede VALUES (1,'Heredia'),(2,'San Pedro');
      GRANT SELECT ON public.usuario, public.sede TO pes_runtime;
      RESET ROLE;`);
    await db.exec(readFileSync(path.resolve(__dirname, '../../database/migrations/014_materiales_cursos.sql'), 'utf8'));
    // Una segunda ejecución de la migración no duplica catálogos ni abre el período.
    const migracion015 = readFileSync(path.resolve(__dirname, '../../database/migrations/015_materiales_historial_configuracion.sql'), 'utf8');
    await db.exec(migracion015);
    await db.exec(migracion015);
    await db.exec('SET ROLE pes_runtime');
    const adapter = { query: (sql, params) => db.query(sql, params), release() {} };
    const pool = { ...adapter, connect: async () => adapter };
    const archivo = path.resolve(__dirname, '../src/services/materialesService.js');
    const local = createRequire(archivo), mod = { exports: {} };
    vm.runInNewContext(readFileSync(archivo, 'utf8'), { module: mod, console, require: n => n === '../config/database' ? pool : local(n) });
    return { db, servicio: mod.exports };
  } catch (e) { await db.close(); throw e; }
}

test('migración, permisos por carrera/sede, historial, totales y exportación de aprobadas', async () => {
  const { db, servicio: s } = await servicioAislado();
  try {
    const cat = await s.catalogos(admin);
    assert.equal(cat.carreras.length, 8);
    assert.equal(cat.periodos.length, 1);
    const p = cat.periodos[0];
    const base = { id_periodo: p.id_periodo, codigo_carrera: '20007', id_sede: 1, moneda: 'CRC', materiales: [item] };
    assert.equal(p.abierto, false);
    await assert.rejects(s.crear(admin, base), /cerrado/);
    await s.guardarPeriodo(admin, { abierto: true }, p.id_periodo);
    await s.guardarAcceso(admin, { id_usuario: 2, codigo_carrera: '20007', id_sede: 1, puede_solicitar: true, puede_revisar: false });
    await s.guardarAcceso(admin, { id_usuario: 3, codigo_carrera: '20007', id_sede: 1, puede_solicitar: false, puede_revisar: true });
    await s.guardarAcceso(admin, { id_usuario: 4, codigo_carrera: '20005', id_sede: 1, puede_solicitar: true, puede_revisar: false });
    assert.equal((await s.acceso(autor)).autorizado, true);
    await assert.rejects(s.crear(autor, { ...base, id_sede: 2 }), /No tiene acceso/);
    await assert.rejects(s.crear(autor, { ...base, codigo_carrera: '20005' }), /No tiene acceso/);
    await assert.rejects(s.crear(revisor, base), /No tiene acceso/);
    const creado = await s.crear(autor, { ...base, nombre_solicitante: 'Suplantación' });
    const id = creado.id_solicitud;
    assert.equal((await s.detalle(autor, id)).solicitud.nombre_solicitante, autor.nombre);
    assert.equal(Number((await s.detalle(autor, id)).materiales[0].precio_total), 744.81);
    await assert.rejects(s.detalle(otro, id), /no autorizada/i);
    assert.equal((await s.listar(otro, {})).total, 0);
    await assert.rejects(s.cambiarEstado(autor, id, { version: 1, estado: 'aprobada' }), /No puede/);
    await s.cambiarEstado(autor, id, { version: 1, estado: 'enviada' });
    await assert.rejects(s.editar(autor, id, { version: 2, materiales: [item] }), /Solo puede editar/);
    await s.cambiarEstado(revisor, id, { version: 2, estado: 'devuelta', comentario: 'Ajustar cantidad' });
    await assert.rejects(s.editar(autor, id, { version: 2, materiales: [item] }), /cambió/);
    await s.editar(autor, id, { version: 3, materiales: [{ ...item, cantidad: '4' }] });
    await s.cambiarEstado(autor, id, { version: 4, estado: 'enviada' });
    await s.guardarPeriodo(admin, { abierto: false }, p.id_periodo);
    await s.cambiarEstado(revisor, id, { version: 5, estado: 'aprobada' });
    const resumen = await s.consolidado(revisor, { id_periodo: p.id_periodo, moneda: 'CRC' });
    assert.equal(Number(resumen[0].monto_aprobado), 1402);
    assert.equal((await s.filasExportacion(revisor, { id_periodo: p.id_periodo, moneda: 'CRC' })).filas.length, 1);
    await assert.rejects(s.filasExportacion(otro, { id_periodo: p.id_periodo, moneda: 'CRC' }), /No hay partidas/);
    await s.cambiarEstado(revisor, id, { version: 6, estado: 'remitida' });
    const detalle = await s.detalle(admin, id);
    assert.equal(detalle.solicitud.estado, 'remitida');
    assert.equal(detalle.historial.length, 7);
    await s.quitarAcceso(admin, { idUsuario: 2, carrera: '20007', idSede: 1 });
    assert.equal((await s.acceso(autor)).autorizado, false);
    await assert.rejects(s.detalle(autor, id), /no autorizada/i);
  } finally { await db.close(); }
});

test('paginación de solicitudes: 10, 20 y 50, alcance y límite inválido', async () => {
  const { db, servicio: s } = await servicioAislado();
  try {
    const p = (await s.catalogos(admin)).periodos[0];
    await s.guardarPeriodo(admin, { abierto: true }, p.id_periodo);
    const base = { id_periodo: p.id_periodo, codigo_carrera: '20007', id_sede: 1, moneda: 'CRC', materiales: [item] };
    for (let i = 0; i < 12; i += 1) await s.crear(admin, base);
    const primera = await s.listar(admin, {});
    assert.equal(primera.limite, 10);
    assert.equal(primera.total, 12);
    assert.equal(primera.solicitudes.length, 10);
    const segunda = await s.listar(admin, { pagina: '2', limite: '10' });
    assert.equal(segunda.solicitudes.length, 2);
    assert.equal(segunda.pagina, 2);
    assert.ok(segunda.solicitudes.every(f => !primera.solicitudes.some(g => f.id_solicitud === g.id_solicitud)));
    for (const limite of [20, 50]) {
      const resultado = await s.listar(admin, { pagina: '99', limite: String(limite) });
      assert.equal(resultado.pagina, 1);
      assert.equal(resultado.limite, limite);
      assert.equal(resultado.solicitudes.length, 12);
    }
    await assert.rejects(s.listar(admin, { limite: '15' }), /Límite no válido/);
    assert.equal((await s.listar(otro, { limite: '50' })).total, 0);
  } finally { await db.close(); }
});

test('la configuración deja historial con el responsable y no se puede modificar', async () => {
  const { db, servicio: s } = await servicioAislado();
  try {
    const p = (await s.catalogos(admin)).periodos[0];
    await s.guardarPeriodo(admin, { abierto: true }, p.id_periodo);
    await s.guardarPeriodo(admin, { abierto: false }, p.id_periodo);
    await s.guardarPeriodo(admin, { anio: 2027, cuatrimestre: 2, abierto: false });
    await s.guardarCarrera(admin, { codigo: '99999', nombre: 'Carrera de prueba', activo: true });
    await s.guardarCarrera(admin, { nombre: 'Carrera renombrada', activo: false }, '99999');
    const permiso = { id_usuario: 2, codigo_carrera: '20007', id_sede: 1, puede_solicitar: true, puede_revisar: false };
    await s.guardarAcceso(admin, permiso);
    await s.guardarAcceso(admin, { ...permiso, puede_revisar: true });
    await s.quitarAcceso(admin, { idUsuario: '2', carrera: '20007', idSede: '1' });
    await s.quitarAcceso(admin, { idUsuario: '2', carrera: '20007', idSede: '1' });
    const eventos = await s.historialConfiguracion(admin);
    assert.deepEqual(
      eventos.map(e => `${e.entidad}:${e.accion}`).reverse(),
      ['periodo:abrir', 'periodo:cerrar', 'periodo:crear', 'carrera:crear', 'carrera:actualizar', 'acceso:crear', 'acceso:actualizar', 'acceso:quitar']
    );
    assert.ok(eventos.every(e => e.responsable === admin.nombre));
    assert.equal(eventos.at(-1).referencia, '2027-C1');
    await assert.rejects(s.historialConfiguracion(autor), /Superadministrador/);
    await assert.rejects(db.query('UPDATE public.materiales_configuracion_historial SET referencia = $1', ['x']), /permission denied/);
    await assert.rejects(db.query('DELETE FROM public.materiales_configuracion_historial'), /permission denied/);
  } finally { await db.close(); }
});

test('Excel: plantilla, vista previa, imagen anclada en P5, totales y alcance', async () => {
  const contexto = { codigo: '20007', carrera: 'Sistemas y TICs', sede: 'Heredia', anio: 2027, cuatrimestre: 1 };
  const libro = new ExcelJS.Workbook();
  await libro.xlsx.load(await excel.plantilla(contexto, 'CRC', autor.nombre));
  const hoja = libro.getWorksheet('GENERAL');
  hoja.getCell('E5').value = item.objetivo; hoja.getCell('F5').value = item.nombre_material;
  hoja.getCell('G5').value = item.unidad_medida; hoja.getCell('H5').value = 2.125; hoja.getCell('I5').value = 350.5;
  hoja.getCell('L5').value = item.curso;
  const foto = await sharp({ create: { width: 40, height: 30, channels: 3, background: '#205c49' } }).png().toBuffer();
  const imagen = libro.addImage({ buffer: foto, extension: 'png' });
  hoja.addImage(imagen, { tl: { col: 15, row: 4 }, ext: { width: 40, height: 30 } });
  const buffer = Buffer.from(await libro.xlsx.writeBuffer());
  const previa = await excel.importar(buffer, contexto, autor, 'CRC');
  assert.equal(previa.materiales.length, 1);
  assert.equal(previa.materiales[0].fila, 5);
  assert.ok(previa.materiales[0].imagen_base64);
  assert.deepEqual(previa.materiales[0].errores, []);
  await assert.rejects(excel.importar(buffer, { ...contexto, codigo: '20005', carrera: 'Civil' }, autor, 'CRC'), /carrera no coincide/);
  await assert.rejects(excel.importar(buffer, contexto, autor, 'USD'), /moneda/);
  const salida = new ExcelJS.Workbook();
  await salida.xlsx.load(await excel.exportar({ periodo: contexto, moneda: 'CRC', filas: [{ ...item, codigo_carrera: '20007', carrera: contexto.carrera, sede: contexto.sede, solicitante: autor.nombre, precio_total: '744.81', imagen: Buffer.from(previa.materiales[0].imagen_base64, 'base64') }] }));
  assert.equal(salida.getWorksheet('GENERAL').getCell('J5').value.result, 744.81);
  assert.equal(salida.getWorksheet('Totales').getCell('C4').value.result, 744.81);
  assert.equal(salida.getWorksheet('GENERAL').getImages().length, 1);
});
