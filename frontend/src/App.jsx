import Notificacion from './components/comunes/Notificacion';
import { Suspense, lazy, useEffect, useRef, useState } from 'react';

import Login from './pages/Login';
import PantallaCarga from './components/comunes/PantallaCarga';

// El sistema se descarga después del login, para que la pantalla de inicio de sesión abra más rápido.
const cargarSistema = () => import('./layouts/MainLayout');
const cargarInicio = () => import('./pages/Inicio');
const MainLayout = lazy(cargarSistema);

import { cerrarSesion as cerrarSesionAPI } from './services/authService';

export default function App() {
  const [sesion, setSesion] = useState(null);
  const [errorLogout, setErrorLogout] = useState('');

  // Evita enviar varias solicitudes de logout al mismo tiempo.
  const cerrandoSesionRef = useRef(false);

  // Guardar temporalmente la sesión autenticada.
  const manejarLogin = ({ token, usuario }) => {
    setErrorLogout('');
    setSesion({ token, usuario });
  };

  // Actualizar el token activo tras rotar credenciales en Mi perfil.
  const actualizarToken = (nuevoToken) => {
    if (!nuevoToken) return;
    setSesion((actual) => (actual ? { ...actual, token: nuevoToken } : actual));
  };

  // Cerrar sesión de forma segura en el backend.
  const cerrarSesion = async () => {
    if (cerrandoSesionRef.current || !sesion) {
      return;
    }

    cerrandoSesionRef.current = true;
    setErrorLogout('');

    try {
      // Revocar el token JWT en PostgreSQL.
      await cerrarSesionAPI(sesion.token);

      // Limpiar la sesión solamente después de
      // recibir la confirmación del servidor.
      setSesion(null);
    } catch (error) {
      // Si el servidor responde 401, el token
      // ya no es válido para usar rutas protegidas.
      if (error.status === 401) {
        setSesion(null);
        return;
      }

      console.error('Error al cerrar sesión:', error);

      // Si falla la conexión o el servidor,
      // conservamos la sesión actual.
      setErrorLogout(error.message || 'No fue posible cerrar la sesión. Intentá nuevamente.');
    } finally {
      cerrandoSesionRef.current = false;
    }
  };

  // Adelantar la descarga del sistema mientras la persona escribe sus credenciales.
  useEffect(() => {
    if (sesion) return undefined;
    const adelantar = () => {
      cargarSistema();
      cargarInicio();
    };
    if ('requestIdleCallback' in window) {
      const id = window.requestIdleCallback(adelantar);
      return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(adelantar, 1500);
    return () => clearTimeout(id);
  }, [sesion]);

  // Mostrar login cuando no hay sesión.
  if (!sesion) {
    return <Login onLogin={manejarLogin} />;
  }

  // Mostrar el sistema cuando el usuario inicia sesión.
  return (
    <>
      {errorLogout && <Notificacion tipo="error">{errorLogout}</Notificacion>}

      <Suspense fallback={<PantallaCarga />}>
        <MainLayout
          usuario={sesion.usuario}
          token={sesion.token}
          cerrarSesion={cerrarSesion}
          onTokenActualizado={actualizarToken}
        />
      </Suspense>
    </>
  );
}
