const js = require('@eslint/js');
const globals = require('globals');

module.exports = [
  { ignores: ['node_modules/', 'uploads/'] },
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: {
      sourceType: 'commonjs',
      globals: globals.node,
    },
    rules: {
      'no-unused-vars': [
        'warn',
        { argsIgnorePattern: '^_', caughtErrors: 'none', ignoreRestSiblings: true },
      ],
    },
  },
  {
    // Los scripts de carga y mantenimiento no son parte de la API en ejecución.
    files: ['scripts/**/*.js'],
    rules: { 'no-unused-vars': 'off', 'no-useless-assignment': 'off' },
  },
  {
    // Express identifica los manejadores de error por sus cuatro parámetros.
    files: ['src/middlewares/erroresApi.js'],
    rules: { 'no-unused-vars': ['warn', { args: 'none' }] },
  },
];
