const ExcelJS = require('exceljs');
const JSZip = require('jszip');
const { leerImagenesEnCelda } = require('../utils/imagenesEnCelda');
const { optimizar } = require('./materialesImagenes');
const { MAX_PARTIDAS, MAX_IMAGENES, errorSolicitud, validarPartida, normalizar, nombrePeriodo } = require('../utils/validacionMateriales');

const MAX_ARCHIVO = 5 * 1024 * 1024;
const MAX_DESCOMPRIMIDO = 25 * 1024 * 1024;
// Columnas B:R y encabezado de fila 4 de la plantilla institucional recibida.
const ENCABEZADOS = [
  '#', 'Nombre del Solicitante', 'Código por carrera', 'Descripcion, objetivo de la solicitud',
  'Lista de materiales a solicitar', 'UM', 'Cantidad', 'PRECIO UNITARIO', 'PRECIO TOTAL',
  'Proveedor (posible)', 'Nombre de la Materia/Curso', 'Cuatrimestre', 'Fecha de Entrega estimada',
  'Sede asignada', 'Imagen de Referencia', 'Link', 'Observaciones',
];
const ALIAS_CARRERA = {
  '20014': ['electromedicina'], '20002': ['electronica'], '20004': ['mecanica'],
  '20003': ['electromecanica'], '20005': ['civil'], '20006': ['industrial'],
  '20007': ['sistemas', 'sistemas y tics', 'sistemas y tic', 'ingenieria en sistemas'],
  '70003': ['fisica mate', 'fisica matematica', 'fisica matematicas'],
};

// Precomprobar el tamaño expandido real antes de entregar el ZIP a ExcelJS.
// Los límites de archivo, recursos y hoja son independientes.
async function validarZip(buffer) {
  if (!Buffer.isBuffer(buffer) || !buffer.length || buffer.length > MAX_ARCHIVO) throw errorSolicitud('El Excel debe pesar hasta 5 MB.', 413);
  const zip = await JSZip.loadAsync(buffer);
  const entradas = Object.values(zip.files).filter(e => !e.dir);
  if (entradas.length > 300 || !zip.file('[Content_Types].xml') || !zip.file('xl/workbook.xml')) {
    throw errorSolicitud('Archivo XLSX no válido o demasiado complejo.');
  }
  let total = 0;
  const vinculosExternos = entradas.some(e => /^xl\/externalLinks\//i.test(e.name));
  for (const archivo of entradas) {
    if (/vbaProject\.bin$/i.test(archivo.name)) throw errorSolicitud('No se admiten archivos con macros.');
    await new Promise((resolve, reject) => {
      const stream = archivo.nodeStream();
      stream.on('data', chunk => {
        total += chunk.length;
        if (total > MAX_DESCOMPRIMIDO) {
          stream.destroy();
          reject(errorSolicitud('El Excel expandido supera el límite de 25 MB.', 413));
        }
      });
      stream.on('error', reject);
      stream.on('end', resolve);
    });
  }
  return { vinculosExternos };
}
function leerCelda(celda, esEnlace = false) {
  const v = celda.value;
  if (v == null) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'object') {
    if ('formula' in v || 'sharedFormula' in v || 'error' in v) {
      throw errorSolicitud(`Celda ${celda.address}: sustituya las fórmulas o errores por valores. El precio total se calcula automáticamente.`);
    }
    if (v.richText) return v.richText.map(p => p.text).join('').trim();
    if ('hyperlink' in v) return String(esEnlace ? v.hyperlink : v.text || '').trim();
  }
  return String(v).trim();
}
function sinPrefijo(nombre) { return normalizar(nombre).replace(/^(?:ingenieria en|ingenieria|ing|sede)\s+/, ''); }
function carreraCoincide(valor, datos) {
  if (!valor) return true; // El alcance se selecciona explícitamente en el formulario.
  if (valor === datos.codigo) return true;
  const m = valor.match(/^([A-Za-z0-9_]+)\s*[-–]\s*(.+)$/);
  if (m && m[1] !== datos.codigo) return false;
  const nombre = sinPrefijo(m ? m[2] : valor);
  return [sinPrefijo(datos.carrera), ...(ALIAS_CARRERA[datos.codigo] || [])].includes(nombre);
}
function periodoCoincide(valor, datos) {
  if (!valor) return true;
  const n = normalizar(valor);
  const romano = ['', 'i', 'ii', 'iii'][datos.cuatrimestre];
  return [romano, String(datos.cuatrimestre)].some(k =>
    [k, `${k} ${datos.anio}`, `${k} cuatri`, `${k} cuatrimestre`, `${k} cuatri ${datos.anio}`, `${k} cuatrimestre ${datos.anio}`].includes(n));
}
function fechaDesdeExcel(valor) {
  const m = valor.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : valor;
}
async function importar(buffer, datos, usuario, moneda, { esAdmin = false } = {}) {
  let metadatos;
  try { metadatos = await validarZip(buffer); } catch (error) {
    if (error.status) throw error;
    throw errorSolicitud('No se pudo leer el archivo XLSX.');
  }
  const libro = new ExcelJS.Workbook();
  try { await libro.xlsx.load(buffer); } catch { throw errorSolicitud('No se pudo abrir el archivo Excel.'); }
  const hoja = libro.getWorksheet('GENERAL');
  if (!hoja || hoja.rowCount > 2000 || hoja.columnCount > 40) throw errorSolicitud('Se requiere la hoja GENERAL de la plantilla (hasta 2000 filas y 40 columnas).');
  for (let i = 0; i < ENCABEZADOS.length; i += 1) {
    if (normalizar(leerCelda(hoja.getCell(4, i + 2))) !== normalizar(ENCABEZADOS[i])) {
      throw errorSolicitud('Los encabezados de la fila 4 no corresponden a la plantilla de Materiales para cursos.');
    }
  }
  const aviso = [];
  if (metadatos.vinculosExternos) aviso.push('El archivo contiene vínculos a otros libros. No se consultan ni se evalúan; se leen únicamente los datos escritos en GENERAL.');
  const titulo = normalizar(hoja.getCell('B3').text);
  const monedas = titulo.match(/\b(crc|usd)\b/g) || [];
  if (monedas.length && !monedas.includes(moneda.toLowerCase())) throw errorSolicitud('La moneda del archivo no coincide con la seleccionada.');
  if (!monedas.length) aviso.push(`El Excel no indica moneda: confirme que todos los precios están en ${moneda}.`);
  const filas = [];
  const solicitantes = new Set();
  for (let n = 5; n <= hoja.rowCount; n += 1) {
    const fila = hoja.getRow(n);
    const material = leerCelda(fila.getCell(6));
    // Las filas vacías del formato original incluyen solicitante y código; se ignoran.
    // Las filas de subtotales tienen fórmulas en J; tampoco son partidas.
    if (!material) {
      const esSubtotal = /^total(?:\s|$)/.test(normalizar(fila.getCell(9).text));
      if (!esSubtotal && [5,7,8,9,11,12,14,16,17,18].some(c => fila.getCell(c).value != null && fila.getCell(c).text.trim())) {
        throw errorSolicitud(`Fila ${n}: contiene datos de un material sin nombre. Complete o elimine esa partida.`);
      }
      continue;
    }
    if (filas.length >= MAX_PARTIDAS) throw errorSolicitud(`Importe hasta ${MAX_PARTIDAS} partidas por solicitud.`);
    const leer = (col, link = false) => leerCelda(fila.getCell(col), link);
    if (!carreraCoincide(leer(4), datos)) throw errorSolicitud(`Fila ${n}: el código o nombre de carrera no coincide con ${datos.codigo} - ${datos.carrera}. Separe las carreras y corrija los códigos.`);
    if (!periodoCoincide(leer(13), datos)) throw errorSolicitud(`Fila ${n}: el cuatrimestre no coincide con ${nombrePeriodo(datos)}.`);
    if (leer(15) && sinPrefijo(leer(15)) !== sinPrefijo(datos.sede)) throw errorSolicitud(`Fila ${n}: la sede no coincide con ${datos.sede}.`);
    const solicitante = leer(3);
    if (solicitante) solicitantes.add(solicitante);
    filas.push({ fila: n, nombre_material: material, objetivo: leer(5), unidad_medida: leer(7),
      cantidad: leer(8), precio_unitario: leer(9), proveedor: leer(11), curso: leer(12),
      fecha_estimada: fechaDesdeExcel(leer(14)), enlace: leer(17, true), observaciones: leer(18), imagen_base64: '', errores: [] });
  }
  if (!filas.length) throw errorSolicitud('La hoja GENERAL no contiene partidas de materiales.');
  if (new Set([...solicitantes].map(normalizar)).size > 1) throw errorSolicitud('El archivo contiene varios solicitantes. Sepárelo en una solicitud por persona, carrera, sede, cuatrimestre y moneda.');
  const solicitante = [...solicitantes][0] || null;
  if (solicitante && normalizar(solicitante) !== normalizar(usuario.nombre)) {
    aviso.push(esAdmin ? `El Excel indica como solicitante a ${solicitante}. Confirme el nombre antes de guardar.` : 'El nombre de solicitante del Excel difiere de su cuenta. Se registrará su nombre autenticado.');
  }
  const porFila = new Map(filas.map(f => [f.fila, f]));
  let totalFotos = 0;
  async function agregarImagen(numero, bufferFoto) {
    const f = porFila.get(numero);
    if (!f) return;
    if (f.imagen_base64) throw errorSolicitud(`Fila ${numero}: solo se admite una imagen de referencia por partida.`);
    const imagen = await optimizar(Buffer.from(bufferFoto || []));
    totalFotos += imagen.length;
    if (totalFotos > MAX_IMAGENES) throw errorSolicitud('Las imágenes optimizadas superan 2 MB. Divida la solicitud.');
    f.imagen_base64 = imagen.toString('base64');
  }
  for (const dibujo of hoja.getImages()) {
    const inicio = dibujo.range?.tl;
    const fila = Math.floor(inicio?.nativeRow ?? inicio?.row ?? -1) + 1;
    if (!porFila.has(fila)) continue;
    const columna = Math.floor(inicio?.nativeCol ?? inicio?.col ?? -1) + 1;
    if (columna !== 16) { aviso.push(`Fila ${fila}: se ignoró una imagen fuera de la columna P (Imagen de Referencia).`); continue; }
    const imagen = libro.getImage(dibujo.imageId);
    await agregarImagen(fila, imagen?.buffer);
  }
  // Excel moderno puede guardar imágenes dentro de celdas. El helper existente
  // solo lee recursos internos; nunca descarga enlaces de terceros.
  try {
    const imagenes = await leerImagenesEnCelda(buffer, hoja.name, new Set(porFila.keys()));
    for (const imagen of imagenes) await agregarImagen(imagen.fila, imagen.buffer);
  } catch (error) {
    if (error.status) throw error;
    aviso.push('No fue posible leer algunas imágenes insertadas dentro de celdas. Revise las fotos y adjúntelas manualmente.');
  }
  for (const f of filas) {
    try { validarPartida(f); } catch (error) { f.errores.push(error.message); }
  }
  return { materiales: filas, avisos: [...new Set(aviso)], solicitante_sugerido: esAdmin ? solicitante : null };
}

function prepararLibro(periodo, moneda) {
  const libro = new ExcelJS.Workbook();
  libro.creator = 'Sistema de Gestión de Laboratorios';
  libro.created = new Date();
  const hoja = libro.addWorksheet('GENERAL', { views: [{ state: 'frozen', ySplit: 4, xSplit: 2 }] });
  hoja.mergeCells('B3:I3');
  hoja.getCell('B3').value = `SOLICITUDES DE ORDENES DE COMPRA — ${nombrePeriodo(periodo)} — ${moneda}`;
  hoja.getCell('B3').font = { bold: true, size: 13, color: { argb: 'FF205C49' } };
  hoja.getRow(3).height = 25;
  ENCABEZADOS.forEach((h, i) => { hoja.getCell(4, i + 2).value = h; });
  hoja.getRow(4).height = 36;
  [3,8,27,25,38,35,14,14,18,18,28,30,23,20,22,20,36,35].forEach((w, i) => { hoja.getColumn(i + 1).width = w; });
  for (let c = 2; c <= 18; c += 1) {
    const celda = hoja.getCell(4, c);
    celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF205C49' } };
    celda.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    celda.alignment = { vertical: 'middle', wrapText: true };
  }
  hoja.getColumn(8).numFmt = '0.###';
  hoja.getColumn(9).numFmt = '#,##0.00';
  hoja.getColumn(10).numFmt = '#,##0.00';
  hoja.getColumn(14).numFmt = 'yyyy-mm-dd';
  hoja.getCell('J3').numFmt = '#,##0.00';
  const totales = libro.addWorksheet('Totales', { views: [{ state: 'frozen', ySplit: 3 }] });
  totales.mergeCells('B2:E2');
  totales.getCell('B2').value = `Resumen — ${nombrePeriodo(periodo)} — ${moneda}`;
  totales.getCell('B2').font = { bold: true, color: { argb: 'FF205C49' }, size: 13 };
  ['Carrera', 'Monto', 'Código', 'Moneda'].forEach((h, i) => { totales.getCell(3, i + 2).value = h; });
  [3,33,23,16,13].forEach((w, i) => { totales.getColumn(i + 1).width = w; });
  for (let c = 2; c <= 5; c += 1) {
    totales.getCell(3, c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF205C49' } };
    totales.getCell(3, c).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  }
  totales.getColumn(3).numFmt = '#,##0.00';
  return { libro, hoja, totales };
}
function aplicarFila(hoja, n) {
  const fila = hoja.getRow(n);
  fila.height = 32;
  for (let c = 2; c <= 18; c += 1) {
    const celda = fila.getCell(c);
    celda.alignment = { vertical: 'middle', wrapText: true };
    celda.border = { bottom: { style: 'hair', color: { argb: 'FFD9E4DD' } } };
    if (n % 2 === 0) celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF2F7F4' } };
  }
}
function plantilla(datos, moneda, nombre) {
  const { libro, hoja, totales } = prepararLibro(datos, moneda);
  for (let n = 5; n < 25; n += 1) {
    aplicarFila(hoja, n);
    hoja.getCell(n, 2).value = n - 4;
    hoja.getCell(n, 3).value = nombre;
    hoja.getCell(n, 4).value = `${datos.codigo} - ${datos.carrera}`;
    hoja.getCell(n, 13).value = nombrePeriodo(datos);
    hoja.getCell(n, 15).value = datos.sede;
    hoja.getCell(n, 10).value = { formula: `IF(OR(H${n}="",I${n}=""),"",ROUND(H${n}*I${n},2))` };
  }
  hoja.getCell('J3').value = { formula: 'SUBTOTAL(9,J5:J24)', result: 0 };
  totales.getCell('B4').value = datos.carrera;
  totales.getCell('C4').value = { formula: 'GENERAL!J3', result: 0 };
  totales.getCell('D4').value = datos.codigo;
  totales.getCell('E4').value = moneda;
  return libro.xlsx.writeBuffer();
}
function centavos(valor) {
  const [entera, decimal = ''] = String(valor).split('.');
  return BigInt(entera) * 100n + BigInt(decimal.padEnd(2, '0').slice(0, 2));
}
function numeroExcel(n) {
  // Excel conserva 15 dígitos significativos. No producir un consolidado con pérdida de céntimos.
  if (n > 999999999999999n) throw errorSolicitud('Monto demasiado grande para exportar con precisión de dos decimales.', 422);
  return Number(n) / 100;
}
async function exportar({ periodo, moneda, filas }) {
  const { libro, hoja, totales } = prepararLibro(periodo, moneda);
  const grupos = new Map();
  for (const f of filas) {
    if (!grupos.has(f.codigo_carrera)) grupos.set(f.codigo_carrera, { nombre: f.carrera, items: [] });
    grupos.get(f.codigo_carrera).items.push(f);
  }
  let n = 5, numero = 1, resumen = 4, total = 0n;
  for (const [codigo, grupo] of grupos) {
    const inicio = n;
    let subtotal = 0n;
    for (const f of grupo.items) {
      aplicarFila(hoja, n);
      const importe = centavos(f.precio_total);
      subtotal += importe;
      const valores = [numero++, f.solicitante, `${codigo} - ${f.carrera}`, f.objetivo, f.nombre_material, f.unidad_medida,
        Number(f.cantidad), Number(f.precio_unitario), { formula: `ROUND(H${n}*I${n},2)`, result: numeroExcel(importe) }, f.proveedor || '',
        f.curso, nombrePeriodo(periodo), f.fecha_estimada ? new Date(`${f.fecha_estimada}T00:00:00Z`) : null,
        f.sede, '', f.enlace || '', f.observaciones || ''];
      valores.forEach((v, i) => { hoja.getCell(n, i + 2).value = v; });
      if (f.imagen) {
        const id = libro.addImage({ buffer: f.imagen, extension: 'jpeg' });
        hoja.getRow(n).height = 72;
        hoja.addImage(id, { tl: { col: 15.08, row: n - 1 + 0.06 }, ext: { width: 100, height: 82 }, editAs: 'oneCell' });
      }
      n += 1;
    }
    hoja.getCell(n, 9).value = `TOTAL ${grupo.nombre}`;
    hoja.getCell(n, 10).value = { formula: `SUBTOTAL(9,J${inicio}:J${n - 1})`, result: numeroExcel(subtotal) };
    hoja.getRow(n).font = { bold: true, color: { argb: 'FF205C49' } };
    totales.getCell(resumen, 2).value = grupo.nombre;
    totales.getCell(resumen, 3).value = { formula: `GENERAL!J${n}`, result: numeroExcel(subtotal) };
    totales.getCell(resumen, 4).value = codigo;
    totales.getCell(resumen, 5).value = moneda;
    n += 1;
    resumen += 1;
    total += subtotal;
  }
  hoja.getCell('J3').value = { formula: `SUBTOTAL(9,J5:J${n - 1})`, result: numeroExcel(total) };
  totales.getCell(resumen, 2).value = 'TOTAL GENERAL';
  totales.getCell(resumen, 3).value = { formula: `SUM(C4:C${resumen - 1})`, result: numeroExcel(total) };
  totales.getRow(resumen).font = { bold: true, color: { argb: 'FF205C49' } };
  // SUBTOTAL ignora otros SUBTOTAL anidados y evita duplicar los importes por carrera.
  return libro.xlsx.writeBuffer();
}
module.exports = { MAX_ARCHIVO, ENCABEZADOS, validarZip, carreraCoincide, periodoCoincide, importar, plantilla, exportar, centavos, numeroExcel };
