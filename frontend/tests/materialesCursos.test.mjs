import test from 'node:test';
import assert from 'node:assert/strict';
import { centavosPartida, centavosMonto, dinero, accionesEstado, nuevaPartida, serializarPartidas } from '../src/components/materiales/utilidadesMateriales.js';
import { consultaMateriales } from '../src/services/materialesCursosService.js';

test('calcula cantidades fraccionarias y redondea a centavos igual que PostgreSQL', () => {
  assert.equal(centavosPartida({ cantidad: '2.125', precio_unitario: '350.50' }), 74481n);
  assert.equal(centavosPartida({ cantidad: '0.005', precio_unitario: '1.00' }), 1n);
  assert.equal(centavosMonto('744.81'), 74481n);
  assert.equal(centavosPartida({ cantidad: '1', precio_unitario: '' }), 0n);
  assert.equal(dinero(1250n, 'CRC'), '₡12,50');
  assert.equal(dinero(1250n, 'USD'), 'US$12,50');
});
test('la interfaz refleja el flujo de estados sin ofrecer acciones prohibidas', () => {
  assert.deepEqual(accionesEstado({ estado: 'borrador', abierto: true, puede_editar: true, puede_revisar: false }).map(x => x[0]), ['enviada', 'cancelada']);
  assert.deepEqual(accionesEstado({ estado: 'borrador', abierto: false, puede_editar: true, puede_revisar: false }).map(x => x[0]), ['cancelada']);
  assert.deepEqual(accionesEstado({ estado: 'en_revision', abierto: false, puede_editar: false, puede_revisar: true }).map(x => x[0]), ['devuelta', 'aprobada']);
  assert.deepEqual(accionesEstado({ estado: 'remitida', abierto: true, puede_editar: true, puede_revisar: true }), []);
});
test('serializa únicamente las partidas, no datos internos del formulario o campos calculados', () => {
  const fila = nuevaPartida(4, { curso: 'Redes', nombre_material: 'Cable', cantidad: 2, precio_unitario: 100, errores: ['x'] });
  fila.precio_total = '100000';
  const [dato] = serializarPartidas([fila]);
  assert.equal(dato.cantidad, '2');
  assert.equal(dato.precio_unitario, '100');
  assert.equal(dato.imagen_base64, null);
  assert.equal('clave' in dato, false);
  assert.equal('precio_total' in dato, false);
});
test('codifica filtros sin incluir campos vacíos', () => {
  assert.equal(consultaMateriales({ q: 'Redes & cables', id_sede: '', pagina: 1 }), '?q=Redes+%26+cables&pagina=1');
});

test('el módulo de materiales usa el diálogo propio y no los cuadros nativos del navegador', async () => {
  const { readdirSync, readFileSync } = await import('node:fs');
  const carpeta = new URL('../src/components/materiales/', import.meta.url);
  const archivos = readdirSync(carpeta).filter((nombre) => nombre.endsWith('.jsx'));
  assert.ok(archivos.length > 0);
  for (const nombre of archivos) {
    const codigo = readFileSync(new URL(nombre, carpeta), 'utf8');
    assert.ok(!/window\.(confirm|alert|prompt)\(/.test(codigo), `${nombre} usa un cuadro nativo`);
  }
});
