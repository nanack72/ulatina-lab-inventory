// Intérprete mínimo del formato que suelen devolver los modelos: títulos, listas,
// tablas, negritas, cursivas y código. Produce datos, no HTML: React escapa todo el
// texto, así que nada que venga del modelo o del inventario se ejecuta.

const FILA_TABLA = /^\s*\|.*\|\s*$/;
const SEPARADOR_TABLA = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
const TITULO = /^\s{0,3}(#{1,4})\s+(.+?)\s*#*\s*$/;
const ITEM_LISTA = /^\s*[-*•]\s+(.*)$/;
const ITEM_NUMERADO = /^\s*\d+[.)]\s+(.*)$/;
const REGLA = /^\s*([-*_])(\s*\1){2,}\s*$/;
const INLINE = /(\*\*[^*\n]+\*\*|__[^_\n]+__|`[^`\n]+`|\*[^*\s][^*\n]*?\*)/g;

function celdas(linea) {
  const texto = linea.trim().replace(/^\|/, '').replace(/\|$/, '');
  return texto.split('|').map((celda) => celda.trim());
}

function alineaciones(linea) {
  return celdas(linea).map((celda) => {
    if (celda.startsWith(':') && celda.endsWith(':')) return 'center';
    if (celda.endsWith(':')) return 'right';
    return 'left';
  });
}

export function parsearInline(texto) {
  const partes = [];
  let ultimo = 0;
  for (const coincidencia of texto.matchAll(INLINE)) {
    const [token] = coincidencia;
    if (coincidencia.index > ultimo) {
      partes.push({ tipo: 'texto', texto: texto.slice(ultimo, coincidencia.index) });
    }
    if (token.startsWith('**') || token.startsWith('__')) {
      partes.push({ tipo: 'negrita', texto: token.slice(2, -2) });
    } else if (token.startsWith('`')) {
      partes.push({ tipo: 'codigo', texto: token.slice(1, -1) });
    } else {
      partes.push({ tipo: 'cursiva', texto: token.slice(1, -1) });
    }
    ultimo = coincidencia.index + token.length;
  }
  if (ultimo < texto.length) partes.push({ tipo: 'texto', texto: texto.slice(ultimo) });
  return partes;
}

export function parsearMarkdown(contenido) {
  const lineas = String(contenido ?? '')
    .replace(/\r\n?/g, '\n')
    .split('\n');
  const bloques = [];
  let parrafo = [];

  const cerrarParrafo = () => {
    if (parrafo.length) bloques.push({ tipo: 'parrafo', lineas: parrafo });
    parrafo = [];
  };

  for (let i = 0; i < lineas.length; i += 1) {
    const linea = lineas[i];

    if (!linea.trim()) {
      cerrarParrafo();
      continue;
    }

    const titulo = linea.match(TITULO);
    if (titulo) {
      cerrarParrafo();
      bloques.push({ tipo: 'titulo', nivel: titulo[1].length, texto: titulo[2] });
      continue;
    }

    if (REGLA.test(linea)) {
      cerrarParrafo();
      bloques.push({ tipo: 'regla' });
      continue;
    }

    if (FILA_TABLA.test(linea) && i + 1 < lineas.length && SEPARADOR_TABLA.test(lineas[i + 1])) {
      cerrarParrafo();
      const encabezado = celdas(linea);
      const alinear = alineaciones(lineas[i + 1]);
      const filas = [];
      i += 2;
      while (i < lineas.length && FILA_TABLA.test(lineas[i])) {
        const fila = celdas(lineas[i]);
        while (fila.length < encabezado.length) fila.push('');
        filas.push(fila.slice(0, encabezado.length));
        i += 1;
      }
      i -= 1;
      bloques.push({ tipo: 'tabla', encabezado, alinear, filas });
      continue;
    }

    const lista = linea.match(ITEM_LISTA);
    const numerada = linea.match(ITEM_NUMERADO);
    if (lista || numerada) {
      cerrarParrafo();
      const ordenada = Boolean(numerada);
      const patron = ordenada ? ITEM_NUMERADO : ITEM_LISTA;
      const items = [];
      while (i < lineas.length && patron.test(lineas[i])) {
        items.push(lineas[i].match(patron)[1].trim());
        i += 1;
      }
      i -= 1;
      bloques.push({ tipo: ordenada ? 'lista-numerada' : 'lista', items });
      continue;
    }

    parrafo.push(linea.trim());
  }

  cerrarParrafo();
  return bloques;
}

// Texto para pegar en un informe: sin símbolos de formato y con las tablas separadas
// por tabuladores, que Excel y Word reconocen como columnas.
export function textoPlano(contenido) {
  const linea = (texto) =>
    parsearInline(texto)
      .map((parte) => parte.texto)
      .join('');

  return parsearMarkdown(contenido)
    .map((bloque) => {
      switch (bloque.tipo) {
        case 'titulo':
          return linea(bloque.texto);
        case 'parrafo':
          return bloque.lineas.map(linea).join('\n');
        case 'lista':
          return bloque.items.map((item) => `- ${linea(item)}`).join('\n');
        case 'lista-numerada':
          return bloque.items.map((item, n) => `${n + 1}. ${linea(item)}`).join('\n');
        case 'tabla':
          return [bloque.encabezado, ...bloque.filas]
            .map((fila) => fila.map(linea).join('\t'))
            .join('\n');
        default:
          return '';
      }
    })
    .filter(Boolean)
    .join('\n\n');
}
