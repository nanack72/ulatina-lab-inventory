import test from 'node:test';
import assert from 'node:assert/strict';

import { parsearInline, parsearMarkdown, textoPlano } from '../src/utils/markdownAsistente.js';

test('el texto plano con guiones se interpreta como párrafo y lista', () => {
  const bloques = parsearMarkdown('Hay 12 equipos.\n- PC Dell, Lab 1\n- Proyector, Lab 3');
  assert.deepEqual(bloques, [
    { tipo: 'parrafo', lineas: ['Hay 12 equipos.'] },
    { tipo: 'lista', items: ['PC Dell, Lab 1', 'Proyector, Lab 3'] },
  ]);
});

test('listas numeradas y con asteriscos se agrupan por tipo', () => {
  assert.deepEqual(parsearMarkdown('1. Uno\n2) Dos'), [
    { tipo: 'lista-numerada', items: ['Uno', 'Dos'] },
  ]);
  assert.deepEqual(parsearMarkdown('* A\n* B'), [{ tipo: 'lista', items: ['A', 'B'] }]);
});

test('las tablas se leen con encabezado, alineación y filas completas', () => {
  const [tabla] = parsearMarkdown(
    '| Equipo | Estado | Cant |\n|:--|:-:|--:|\n| PC | Activo | 3 |\n| Proyector | Baja |'
  );
  assert.equal(tabla.tipo, 'tabla');
  assert.deepEqual(tabla.encabezado, ['Equipo', 'Estado', 'Cant']);
  assert.deepEqual(tabla.alinear, ['left', 'center', 'right']);
  assert.deepEqual(tabla.filas, [
    ['PC', 'Activo', '3'],
    ['Proyector', 'Baja', ''],
  ]);
});

test('una línea con barras sin separador no se toma como tabla', () => {
  assert.deepEqual(parsearMarkdown('| solo una línea |'), [
    { tipo: 'parrafo', lineas: ['| solo una línea |'] },
  ]);
});

test('negritas, cursivas y código en línea', () => {
  assert.deepEqual(parsearInline('Hay **12** equipos *nuevos* con `P-1`.'), [
    { tipo: 'texto', texto: 'Hay ' },
    { tipo: 'negrita', texto: '12' },
    { tipo: 'texto', texto: ' equipos ' },
    { tipo: 'cursiva', texto: 'nuevos' },
    { tipo: 'texto', texto: ' con ' },
    { tipo: 'codigo', texto: 'P-1' },
    { tipo: 'texto', texto: '.' },
  ]);
});

test('los títulos y las reglas se reconocen', () => {
  assert.deepEqual(parsearMarkdown('## Resumen\n---\nTexto'), [
    { tipo: 'titulo', nivel: 2, texto: 'Resumen' },
    { tipo: 'regla' },
    { tipo: 'parrafo', lineas: ['Texto'] },
  ]);
});

test('el HTML del modelo queda como texto, nunca como marcado', () => {
  const [bloque] = parsearMarkdown('<img src=x onerror=alert(1)> **ok**');
  assert.equal(bloque.tipo, 'parrafo');
  assert.equal(bloque.lineas[0], '<img src=x onerror=alert(1)> **ok**');
  assert.ok(parsearInline(bloque.lineas[0]).every((p) => p.tipo !== 'html'));
});

test('textoPlano quita el formato y separa las columnas con tabulador', () => {
  const texto = textoPlano(
    '## Resumen\nHay **3** equipos.\n\n- A\n- B\n\n| Equipo | Cant |\n|--|--|\n| PC | 2 |'
  );
  assert.equal(texto, 'Resumen\n\nHay 3 equipos.\n\n- A\n- B\n\nEquipo\tCant\nPC\t2');
});

test('entradas vacías o raras no fallan', () => {
  assert.deepEqual(parsearMarkdown(''), []);
  assert.deepEqual(parsearMarkdown(null), []);
  assert.equal(textoPlano(undefined), '');
});
