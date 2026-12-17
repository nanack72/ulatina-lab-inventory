const { test } = require('node:test');
const assert = require('node:assert/strict');
const { alcance, validarPartida, validarLista, transicion, fecha, moneda, decimal, nombrePeriodo } = require('../src/utils/validacionMateriales');
const partida = { curso: 'Redes', objetivo: 'Prácticas', nombre_material: 'Cable UTP', unidad_medida: 'Metro', cantidad: '2.125', precio_unitario: '350.50', proveedor: 'Proveedor de prueba', enlace: 'https://example.org/material', fecha_estimada: '2027-02-01' };
const autor = { editar: true, revisar: false, abierto: true };
const revisor = { editar: false, revisar: true, abierto: false };
test('valida los campos del Excel y conserva decimales sin redondearlos en JS', () => {
  const resultado = validarPartida(partida);
  assert.equal(resultado.cantidad, '2.125');
  assert.equal(resultado.precio_unitario, '350.50');
  assert.equal(resultado.observaciones, null);
  assert.equal(resultado.enlace, partida.enlace);
});
test('rechaza cantidades, precios, enlaces y campos no válidos', () => {
  for (const cambio of [{ cantidad: '0' }, { cantidad: '-1' }, { cantidad: '1.1111' }, { precio_unitario: 'NaN' }, { precio_unitario: '-1' }, { precio_unitario: '3.001' }, { nombre_material: '   ' }, { enlace: 'javascript:alert(1)' }, { enlace: 'https://a:b@example.org' }, { fecha_estimada: '2027-02-30' }]) {
    assert.throws(() => validarPartida({ ...partida, ...cambio }));
  }
  assert.throws(() => validarLista([]));
  assert.throws(() => validarLista(Array(101).fill(partida)));
  assert.throws(() => validarLista([partida, { ...partida, curso: '' }]), /Partida 2/);
});
test('no permite manipular identificadores ni mezclar monedas', () => {
  assert.deepEqual(alcance({ id_periodo: '1', codigo_carrera: '20007', id_sede: '2', moneda: 'CRC' }), { id_periodo: 1, codigo_carrera: '20007', id_sede: 2, moneda: 'CRC' });
  assert.throws(() => alcance({ id_periodo: '1 OR 1=1', codigo_carrera: '20007', id_sede: 2, moneda: 'CRC' }));
  assert.throws(() => moneda('EUR'));
  assert.equal(moneda('USD'), 'USD');
});
test('el flujo impide aprobación por solicitante y modificaciones fuera de estado', () => {
  transicion('borrador', 'enviada', autor);
  transicion('devuelta', 'enviada', autor);
  transicion('enviada', 'en_revision', revisor);
  transicion('en_revision', 'devuelta', revisor);
  transicion('en_revision', 'aprobada', revisor);
  transicion('aprobada', 'remitida', revisor);
  assert.throws(() => transicion('enviada', 'aprobada', autor));
  assert.throws(() => transicion('borrador', 'aprobada', revisor));
  assert.throws(() => transicion('borrador', 'enviada', { ...autor, abierto: false }));
  assert.throws(() => transicion('remitida', 'devuelta', revisor));
});
test('admite fechas reales y precios de cero, con límites explícitos', () => {
  assert.equal(fecha('2028-02-29'), '2028-02-29');
  assert.throws(() => fecha('2027-02-29'));
  assert.equal(decimal('0', 'Precio', 2, 100, true), '0');
  assert.throws(() => decimal('101', 'Precio', 2, 100, true));
  assert.equal(nombrePeriodo({ anio: 2027, cuatrimestre: 1 }), 'I Cuatrimestre 2027');
});
