import { parsearInline, parsearMarkdown } from '../../utils/markdownAsistente';

function Inline({ texto }) {
  return parsearInline(texto).map((parte, indice) => {
    if (parte.tipo === 'negrita') return <strong key={indice}>{parte.texto}</strong>;
    if (parte.tipo === 'cursiva') return <em key={indice}>{parte.texto}</em>;
    if (parte.tipo === 'codigo') return <code key={indice}>{parte.texto}</code>;
    return parte.texto;
  });
}

function Bloque({ bloque }) {
  switch (bloque.tipo) {
    case 'titulo':
      return (
        <p className="asi-titulo">
          <Inline texto={bloque.texto} />
        </p>
      );
    case 'parrafo':
      return (
        <p>
          {bloque.lineas.map((linea, indice) => (
            <span key={indice}>
              {indice > 0 && <br />}
              <Inline texto={linea} />
            </span>
          ))}
        </p>
      );
    case 'lista':
    case 'lista-numerada': {
      const Etiqueta = bloque.tipo === 'lista' ? 'ul' : 'ol';
      return (
        <Etiqueta>
          {bloque.items.map((item, indice) => (
            <li key={indice}>
              <Inline texto={item} />
            </li>
          ))}
        </Etiqueta>
      );
    }
    case 'tabla':
      return (
        <div className="asi-tabla" tabIndex={0} role="region" aria-label="Tabla de resultados">
          <table>
            <thead>
              <tr>
                {bloque.encabezado.map((celda, indice) => (
                  <th key={indice} scope="col" style={{ textAlign: bloque.alinear[indice] }}>
                    <Inline texto={celda} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {bloque.filas.map((fila, f) => (
                <tr key={f}>
                  {fila.map((celda, indice) => (
                    <td key={indice} style={{ textAlign: bloque.alinear[indice] }}>
                      <Inline texto={celda} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case 'regla':
      return <hr />;
    default:
      return null;
  }
}

export default function ContenidoRespuesta({ contenido, innerRef }) {
  return (
    <div className="asi-contenido" ref={innerRef}>
      {parsearMarkdown(contenido).map((bloque, indice) => (
        <Bloque key={indice} bloque={bloque} />
      ))}
    </div>
  );
}
