# Seguridad de la base de datos

## Roles de PostgreSQL

En el entorno de desarrollo en Neon se utilizó `pes_owner` como rol propietario de las tablas y `pes_runtime` como cuenta de ejecución del backend. Esta separación permite que la aplicación opere con permisos limitados y que los cambios de estructura se realicen con una cuenta de administración.

Los roles de PostgreSQL se gestionan por separado de los perfiles de la aplicación. Una cuenta con perfil **Superadministrador** puede administrar el sistema web desde la interfaz.

## Permisos de ejecución

El rol de ejecución debe recibir los permisos que necesita la versión instalada para consultar y modificar los registros autorizados, usar las secuencias correspondientes y ejecutar las funciones requeridas. En el repositorio, `database/migrations` conserva el historial de cambios de estructura y permisos.

En una instalación nueva, restaure `01-esquema.sql` y configure los permisos del rol de ejecución en la base de destino. El esquema de entrega contiene la estructura y se exportó sin propietarios ni permisos. Las instrucciones de restauración están en el `README.md` de `02-base-de-datos`.

## Controles de la aplicación

El backend autentica las solicitudes mediante JWT y aplica controles según el rol y el alcance de acceso del usuario. El sistema incorpora la revocación del token al cerrar sesión y la invalidación de sesiones anteriores al cambiar o restablecer la contraseña.

## Verificación y entrega

Durante el desarrollo se verificaron la conexión a PostgreSQL, el inicio de sesión, la consulta y actualización de equipos, la generación de historiales y la restricción de acceso al inventario por laboratorio. También se comprobó la restauración del esquema de entrega en PostgreSQL 18 con datos ficticios.

Antes de habilitar un entorno institucional, verifique los permisos del rol de ejecución y el alcance de las cuentas de usuario en esa instalación. Use `02-datos-demostracion.sql` únicamente en una base de pruebas separada.
