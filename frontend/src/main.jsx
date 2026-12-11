import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './estilos.js';
import App from './App.jsx';
import CentroNotificaciones from './components/comunes/CentroNotificaciones.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
    <CentroNotificaciones />
  </StrictMode>
);
