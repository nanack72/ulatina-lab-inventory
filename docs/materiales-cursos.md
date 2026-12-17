# Materiales para cursos — ampliación posterior a la PES

## 1. Alcance y decisiones

Primera versión para centralizar las necesidades de materiales antes de cada cuatrimestre. Implementa registro/edición de solicitudes y partidas, fotos de referencia, permisos por carrera y sede, importación con vista previa, consolidación, exportación a Excel, gestión de cuatrimestres y carreras, y trazabilidad de revisión. No realiza compras, pagos, envíos de correo ni control de existencias de consumibles. No incorpora herramientas de IA para materiales. No altera los módulos existentes ni requiere nuevas dependencias.

El origen es `Insumos para Cursos I Cuatri 2027.xlsx`, hojas `GENERAL` y `Totales`. Se conserva el orden B:R y el encabezado de la fila 4: solicitante, código, objetivo, material, UM, cantidad, precio unitario, precio total, proveedor, curso, cuatrimestre, entrega, sede, imagen, enlace y observaciones. Los nombres de las hojas se mantienen; el diseño de exportación es una reconstrucción compatible, no una reproducción exacta de logotipos, fórmulas o formato original.

Se detectaron 220 posiciones numeradas, sin partidas de materiales completadas, y códigos de carrera inconsistentes en GENERAL para Sistemas y Física Matemática. Los códigos iniciales se tomaron de Totales: 20014 Electromedicina, 20002 Electrónica, 20004 Mecánica, 20003 Electromecánica, 20005 Civil, 20007 Sistemas y TICs, 20006 Industrial y 70003 Física Matemática. Confirmarlos antes del uso institucional. El Excel tiene vínculos a otros libros: no se siguen ni se evalúan, y no se incorporan sus datos al sistema. No se copian sus nombres de personas ni se crean cuentas a partir del archivo.

Decisiones provisionales que debe confirmar Coordinación:
- Una solicitud tiene una carrera, sede, período, solicitante y moneda; puede incluir varias partidas de diferentes cursos. Cada partida conserva su curso, objetivo, unidad de medida y demás datos. El curso y la unidad se escriben como texto (unidades sugeridas en la UI) hasta confirmar los catálogos institucionales. No se han agregado tablas independientes de cursos y unidades.
- Una imagen de referencia opcional por partida; solo JPG/PNG/WEBP, hasta 1 MB original, se optimiza a JPEG. Hasta 100 partidas por solicitud y 2 MB acumulados de imágenes optimizadas; JSON hasta 6 MB. Excel hasta 5 MB comprimido, 25 MB expandido y 100 partidas útiles por importación. Exportación hasta 1000 partidas o 20 MB de imágenes; filtrar por carrera o sede si se supera el límite.
- CRC y USD se gestionan por separado, sin conversiones ni sumas entre monedas. No se presume presupuesto máximo ni impuestos específicos. Los totales se calculan con NUMERIC en PostgreSQL y redondeo por partida a dos decimales; no se acepta el total del cliente como fuente de verdad.
- Período I Cuatrimestre 2027 precargado, cerrado por defecto. El administrador lo abre explícitamente cuando corresponda.
- Solo el Superadministrador administra carreras, cuatrimestres y asignaciones. Los demás usuarios necesitan permisos propios del módulo por carrera y sede; asignar solicitar y/o revisar. No se agregan roles globales ni se cambian permisos de inventario. Un solicitante solo gestiona sus propias solicitudes. Un revisor consulta/revisa/consolida en sus alcances. El Superadministrador puede operar globalmente. Al importar en nombre de una persona, el Superadministrador puede indicar el solicitante; el actor autenticado queda registrado. Confirmar si la universidad quiere separación obligatoria entre solicitante y aprobador: esta primera versión permite ambos permisos en la misma cuenta.

## 2. Instalar sin tocar la entrega académica

El patch se preparó sobre la estructura de la rama `arianna` (versión base sin IA). No lo apliques directamente en `main`, `arianna`, ramas de demo ni producción. No se verificó su aplicación en la rama con IA.

1. Guarda el patch fuera del repositorio, por ejemplo en Descargas. Desde la raíz de tu clon, verifica que no haya cambios pendientes. Actualiza la rama base y crea una rama nueva:

```bash
git status --short
git fetch origin
git switch arianna
git pull --ff-only origin arianna
git switch -c feature/materiales-cursos
git apply --check "$HOME/Downloads/materiales-cursos.patch"
git apply "$HOME/Downloads/materiales-cursos.patch"
git status --short
git diff --check
```

Si `git status --short` muestra cambios previos, guárdalos en un commit o stash antes de cambiar de rama. Si `git apply --check` falla, no uses `--reject`, no fuerces el patch y no continúes a la BD; revisa las diferencias de la rama. La migración ya queda incorporada al repositorio en `database/migrations/014_materiales_cursos.sql`.

2. Crea una rama de Neon **de pruebas**, a partir de una base que tenga el esquema de la PES, no una base vacía. Configura `backend/.env` para que su `DATABASE_URL` apunte a esa rama de pruebas, usando la cuenta de ejecución `pes_runtime`. Conserva el resto de variables requeridas por tu backend. No compartas secretos. Verifica en Neon el nombre de la rama seleccionada y la base de datos destino. Evita las credenciales de producción y no cambies `.env` en las ramas de demo.

3. En SQL Editor de Neon ejecuta el contenido de `014_materiales_cursos.sql` usando la cuenta administradora `neondb_owner` (o una cuenta que pueda `SET ROLE pes_owner`). Se presuponen los roles `pes_owner` y `pes_runtime`, así como las tablas `public.usuario` y `public.sede` de la instalación existente. Se crean seis tablas `materiales_*`, índices, secuencias, permisos mínimos y catálogo provisional. La migración es transaccional y el sembrado no duplica filas; no sustituye datos previos. No ejecutes el SQL dos veces en destinos distintos por accidente. Si el propietario de tu esquema tiene otro nombre, adapta los roles explícitamente antes de ejecutar.

```sql
SELECT tablename FROM pg_tables
WHERE schemaname = 'public' AND tablename LIKE 'materiales_%'
ORDER BY tablename;
SELECT codigo, nombre, activo FROM public.materiales_carrera ORDER BY nombre;
SELECT id_periodo, anio, cuatrimestre, abierto FROM public.materiales_periodo;
```

Debes ver seis tablas, ocho carreras y el período 2027-1 cerrado si la instalación es nueva. El SQL independiente incluido en el paquete es una copia exacta del incorporado por el patch: no son dos migraciones diferentes.

4. Instala las dependencias existentes si hace falta:

```bash
npm --prefix backend ci
npm --prefix frontend ci
```

Mantén las versiones académicas actualizadas que ya incorporan el ajuste de unzipper; el patch no modifica los package.json ni los lockfiles.

5. Ejecuta las pruebas nuevas primero. Las pruebas unitarias no necesitan BD. La prueba de integración usa una PGlite aislada con datos ficticios, no tu DATABASE_URL.

```bash
node --test backend/tests/materialesCursosValidacion.test.js frontend/tests/materialesCursos.test.mjs
node --test backend/tests/materialesCursosIntegracion.test.js
npm --prefix backend run lint
npm --prefix frontend run lint
npm --prefix frontend run build
```

Luego, si el entorno de pruebas está configurado correctamente, ejecuta también las suites existentes:

```bash
npm --prefix backend test
npm --prefix frontend test
npm --prefix backend audit
npm --prefix frontend audit
```

6. Abre dos terminales desde la raíz:

```bash
npm --prefix backend run dev
```

```bash
npm --prefix frontend run dev
```

Entra por la URL de Vite que imprima la terminal (habitualmente http://localhost:5173). Inicia sesión con un Superadministrador de pruebas y abre Materiales para cursos. Si no aparece o hay errores, revisa la API, rama y roles de la base, y que el servidor se haya reiniciado tras aplicar el patch.

## 3. Validación funcional antes de desplegar

- Configuración del módulo: verificar los códigos con Coordinación, abrir el período 2027-1; asignar permisos explícitos a un solicitante y a un revisor ficticios, usando una carrera y sede que existan. Probar con otra cuenta/carrera/sede y verificar que no puede obtener solicitudes ajenas incluso llamando a la API.
- Crear una solicitud desde el formulario con dos materiales. Probar cantidad fraccionaria, precio, curso, objetivo, fecha y fotografía. Verificar que el backend calcula los importes. Guardar borrador y editar. Confirmar que el historial conserva responsable, versión y datos anteriores/nuevos. Probar editar desde otra pestaña para verificar conflicto de versión.
- Crear otra solicitud: seleccionar alcance, descargar plantilla, llenar E, F, G, H, I y L como mínimo, insertar foto opcional en P. El precio total J es calculado y se ignora al importar. Los datos de un mismo archivo deben pertenecer al mismo alcance; corregir los códigos inconsistentes y separar archivos si mezclan carreras, sedes, períodos, monedas o solicitantes. La vista previa no guarda. Revisar los avisos, guardar borrador. Probar archivo vacío, códigos incorrectos, fórmula en campo obligatorio, imagen fuera de P y carga excesiva.
- Enviar a revisión, iniciar revisión, devolver con comentario, editar, reenviar, aprobar. Probar que el solicitante no puede aprobar sin permiso de revisión y que una solicitud remitida queda bloqueada. Cerrar el período y comprobar que no permite creación, edición o envío de borradores, pero sí revisar lo ya enviado.
- En Consolidado seleccionar período y moneda; comprobar montos y exportar. Solo se exportan aprobadas/remitidas en el alcance de revisión. Abrir Excel y validar GENERAL, Totales, imágenes, cantidades y subtotales; no usarlo para compras reales hasta la aceptación de Coordinación. Marcar Remitida a Compras solo después del envío institucional por separado.
- Probar menú móvil, sesión no autorizada, revocación de asignaciones, inventario, importación de equipos y demás módulos existentes.

## 4. Endpoints nuevos

Todas las rutas bajo `/api/materiales-cursos` usan la autenticación existente y autorización en el backend. `/acceso` determina la visibilidad del menú; ocultarlo no sustituye la autorización. Las rutas restantes comprueban acceso al módulo y, donde corresponde, carrera/sede, estado o perfil.

| Método | Ruta | Función |
|---|---|---|
| GET | /acceso | Visibilidad y permisos del módulo |
| GET | /catalogos | Carreras, sedes, períodos y asignaciones autorizados |
| GET | /solicitudes | Búsqueda, filtros y paginación |
| POST | /solicitudes | Crear borrador |
| GET/PUT | /solicitudes/:id | Detalle/edición de partidas |
| PATCH | /solicitudes/:id/estado | Transiciones del flujo |
| GET | /solicitudes/:id/historial/:evento | Cambios de un evento autorizado |
| POST/PATCH | /periodos, /periodos/:id | Crear/abrir/cerrar período |
| POST/PUT | /carreras, /carreras/:codigo | Crear/editar carrera |
| GET/POST | /accesos | Consultar y asignar accesos |
| DELETE | /accesos/:idUsuario/:carrera/:idSede | Quitar asignación |
| GET | /plantilla | Descargar plantilla por alcance |
| POST | /importar/preview | Vista previa XLSX multipart, campo archivo |
| GET | /consolidado | Montos agrupados por carrera y moneda |
| GET | /exportar | Excel de aprobadas/remitidas |

## 5. Estado de comprobación y despliegue

Esta entrega es código de primera integración, no una versión validada para producción. Se verificaron los archivos de entrada del patch contra la rama base consultada, la aplicación del patch en copia limpia, la sintaxis de los archivos JavaScript/JSX y nueve pruebas unitarias de validación, cálculos y flujo. No se pudo instalar dependencias en el entorno de generación por falta de conexión a npm; no se ejecutaron allí la migración real, las pruebas PGlite/ExcelJS/Sharp, el lint, el build ni la prueba de navegador. Ejecútalos en tu entorno antes de fusionar o desplegar. El Excel recibido está vacío de partidas, por lo que no se ha comprobado una importación institucional real. No se ha modificado tu remoto, Neon, Render ni las ramas académicas.

Una vez aprobada la validación, conserva un commit independiente, prepara una rama de pruebas para integrar con la versión de IA si se necesita, resuelve posibles diferencias de MainLayout y app.js, y vuelve a ejecutar las pruebas. No hay cambio de IA en este patch. Si algo falla, mantén las ramas de entrega académica intactas. Evita borrar tablas con datos institucionales; para abandonar una prueba aislada puedes descartar la rama de Neon de pruebas y la rama Git de funcionalidad después de guardar lo que necesites.
