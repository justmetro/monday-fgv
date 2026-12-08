import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import '@generated/theme-tokens.css';
import { MondayContextProvider } from '@/context/MondayContextProvider';
import AppPainel from '@generated/App';
import AppCobranca from '@generated/AppCobranca';
import AppIndicadores from '@generated/AppIndicadores';

// O mesmo app tem três abas: Dashboard de Engajamento (/), Cobrança de Medições (/cobranca) e Motor de Indicadores (/indicadores).
const caminho = location.pathname.replace(/\/+$/, '');
const App = caminho.endsWith('/cobranca') ? AppCobranca : caminho.endsWith('/indicadores') ? AppIndicadores : AppPainel;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MondayContextProvider>
      <App />
    </MondayContextProvider>
  </StrictMode>
);
