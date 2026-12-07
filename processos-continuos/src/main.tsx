import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import '@generated/theme-tokens.css';
import { MondayContextProvider } from '@/context/MondayContextProvider';
import AppProcessos from '@generated/App';
import AppCobranca from '@generated/AppCobranca';

// O mesmo app tem duas abas: Processos Contínuos (/) e Cobrança de Medições (/cobranca).
const App = location.pathname.replace(/\/+$/, '').endsWith('/cobranca') ? AppCobranca : AppProcessos;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MondayContextProvider>
      <App />
    </MondayContextProvider>
  </StrictMode>
);
