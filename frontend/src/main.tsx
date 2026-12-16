import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
// Plantilla Gradient Able (codedthemes, MIT): estilos, fuente Poppins e íconos
import './plantilla/fonts/poppins.css';
import './plantilla/fonts/phosphor/duotone/style.css';
import './plantilla/fonts/feather.css';
import './plantilla/css/style.css';
import './plantilla/css/style-preset.css';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
