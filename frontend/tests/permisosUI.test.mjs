import test from 'node:test';
import assert from 'node:assert/strict';

import {
  normalizarRolUI,
  esSuperadministrador,
  esRolOperativo,
  puedeVerReportes,
  puedeGestionarMantenimientos,
  puedeReportarIncidencias,
  puedeGestionarIncidencias,
} from '../src/utils/permisosUI.js';

test('normalizarRolUI tolera tildes, mayúsculas, espacios y objetos de rol', () => {
  assert.equal(normalizarRolUI('  Técnico '), 'tecnico');
  assert.equal(normalizarRolUI('SuperAdministrador'), 'superadministrador');
  assert.equal(normalizarRolUI({ nombre: 'Profesor' }), 'profesor');
  assert.equal(normalizarRolUI(null), '');
});

test('roles operativos pueden ver reportes y gestionar mantenimientos e incidencias', () => {
  for (const rol of [
    'Superadministrador',
    'Administrador',
    'Coordinador',
    'Director',
    'Técnico',
    'Tecnico',
  ]) {
    const usuario = { rol };
    assert.equal(esRolOperativo(usuario), true, rol);
    assert.equal(puedeVerReportes(usuario), true, rol);
    assert.equal(puedeGestionarMantenimientos(usuario), true, rol);
    assert.equal(puedeReportarIncidencias(usuario), true, rol);
    assert.equal(puedeGestionarIncidencias(usuario), true, rol);
    assert.equal(esSuperadministrador(usuario), rol === 'Superadministrador');
  }
});

test('Profesor y Docente pueden reportar incidencias, pero no gestionar estados, mantenimientos ni reportes', () => {
  for (const rol of ['Profesor', 'Profesora', 'Docente']) {
    const usuario = { rol };
    assert.equal(puedeReportarIncidencias(usuario), true, rol);
    assert.equal(puedeGestionarIncidencias(usuario), false, rol);
    assert.equal(puedeGestionarMantenimientos(usuario), false, rol);
    assert.equal(puedeVerReportes(usuario), false, rol);
    assert.equal(esSuperadministrador(usuario), false, rol);
  }
});

test('Consulta TI y roles personalizados de consulta quedan en modo solo lectura', () => {
  for (const rol of ['Consulta TI', 'Auditor', 'Invitado', '']) {
    const usuario = { rol };
    assert.equal(puedeReportarIncidencias(usuario), false, rol);
    assert.equal(puedeGestionarIncidencias(usuario), false, rol);
    assert.equal(puedeGestionarMantenimientos(usuario), false, rol);
    assert.equal(puedeVerReportes(usuario), false, rol);
  }
});
