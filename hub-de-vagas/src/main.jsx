import { StrictMode, Component } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import '@generated/theme-tokens.css';
import App from '@generated/App';

// Erro de renderização mostra a mensagem em vez de tela preta.
class Guard extends Component {
  constructor(p) { super(p); this.state = { err: null }; }
  static getDerivedStateFromError(err) { return { err }; }
  componentDidCatch(err, info) { console.error('Falha ao renderizar', err, info?.componentStack); }
  render() {
    const { err } = this.state;
    if (!err) return this.props.children;
    return (
      <div style={{ padding: 24, fontFamily: 'sans-serif', color: '#e5e7eb', background: '#111', minHeight: '100vh' }}>
        <p style={{ fontSize: 15, marginBottom: 8 }}>O Hub de Vagas encontrou um erro ao montar a tela.</p>
        <pre style={{ whiteSpace: 'pre-wrap', fontSize: 12, color: '#f87171' }}>{String(err?.stack ?? err)}</pre>
        <button onClick={() => location.reload()} style={{ marginTop: 12, padding: '6px 14px', borderRadius: 6, border: '1px solid #555', background: 'transparent', color: 'inherit', cursor: 'pointer' }}>Recarregar</button>
      </div>
    );
  }
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Guard><App /></Guard>
  </StrictMode>
);
