import { useEffect, useMemo, useRef, useState } from 'react';
import { Moon, Sun, RotateCw, Search, ChevronDown, ChevronRight, Check, X, ArrowUpRight, Send, AlertTriangle, Settings2, ChevronsDownUp, ChevronsUpDown } from 'lucide-react';
import { useMondayContext } from '@/context/MondayContextProvider';
import { EstadoCobranca, RodarCobranca, DefinirModoCobranca, EnviarCobranca, EditarComentario, GestoresCobranca, DefinirDesativados, EnviadosCobranca, DefinirPalavrasFora } from './server/cobrancaPainel';

type Tipo = 'branco' | 'valor' | 'atraso' | 'dia' | 'vespera';
type Situacao = 'previa' | 'enviado' | 'erro' | 'ja_enviado' | 'resolvido';
type Aviso = { autor?: { id: string; nome: string; proprio: boolean }; gestor?: { id: string; nome: string }; editado?: boolean; chave: string; tipo: Tipo; etapa?: 'primeiro' | 'reforco'; projeto: string; quadroId: string; itemId: string; item: string; url: string; indicador: string; prazo: string | null; diasAtraso: number; pessoas: string[]; texto: string; situacao: Situacao; erro?: string };
type Problema = { projeto: string; motivo: string; url?: string };
type Exec = { _id: string; em: string; hoje: string; origem: string; modo: 'teste' | 'ativo'; pulado?: string; resumo: { projetos: number; quadros: number; medicoes: number; avisos: Record<Tipo, number>; enviados: number; erros: number }; avisos?: Aviso[]; problemas?: Problema[]; quadrosLista?: { id: string; nome: string; situacao: 'analisado' | 'desativado' | 'fora' }[]; suspensas?: { projeto: string; quadroId: string; item: string; url: string; indicador: string; status: string; prazo: string | null }[] };
type Job = { kind: string; status: 'rodando' | 'concluido' | 'erro'; startedAt: string; error?: string; result?: any } | null;
type Config = { hora: number; reforcoDias: number; brancoDias: number; quadros: string[]; postador?: 'admin' | 'gestor'; desativados?: string[]; palavrasFora?: string[] };
type GestorR = { id: string; nome: string; autorizadoEm: string | null };
type EstadoR = { modo: 'teste' | 'ativo'; config: Config; hoje: string; autorizado: boolean; autorizadoPor: string | null; ultima: Exec | null; job: Job; historico: Exec[] };

const TIPOS: { t: Tipo; nome: string; dica: string }[] = [
  { t: 'branco', nome: 'Sem prazo', dica: 'a cada 2 semanas' },
  { t: 'valor', nome: 'Valor sem conclusão', dica: 'valor preenchido, status aberto' },
  { t: 'atraso', nome: 'Em atraso', dica: 'dia seguinte e reforços' },
  { t: 'dia', nome: 'Vence hoje', dica: 'no dia do prazo' },
  { t: 'vespera', nome: 'Véspera', dica: 'último dia útil antes' },
];
const NOME: Record<Tipo, string> = { valor: 'Valor sem conclusão', branco: 'Sem prazo', atraso: 'Em atraso', dia: 'Vence hoje', vespera: 'Véspera' };
const SIT: Record<Situacao, string> = { previa: 'Não enviado', enviado: 'Enviado', erro: 'Falhou', ja_enviado: 'Já enviado', resolvido: 'Concluída antes do envio' };
const dataBr = (d: string | null) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : 'sem prazo');
const quando = (s: string) => new Date(s).toLocaleString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const codigo = (p: string) => p.match(/^\d{4}\/\d{3}/)?.[0] ?? '';
const semCodigo = (p: string) => p.replace(/^\d{4}\/\d{3}\s*/, '');

const CSS = `
.cm{--bg:#eef0f3;--sf:#fff;--sf2:#f6f7f9;--ink:#16181c;--mut:#646b76;--line:#e1e4e9;--btn:#16181c;--btnt:#fff;
--atraso:#c3362b;--dia:#a86400;--vespera:#2a5fc4;--branco:#6f7a8b;--valor:#7a4fc4;--ok:#1e7a46;
font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;
color:var(--ink);background:var(--bg);min-height:100vh;font-feature-settings:"tnum" 1;-webkit-font-smoothing:antialiased}
.cm.escuro{--bg:#141619;--sf:#1d2024;--sf2:#24282d;--ink:#eef0f2;--mut:#9aa1ab;--line:#2e3238;--btn:#eef0f2;--btnt:#141619;
--atraso:#ff6b5e;--dia:#f0a43a;--vespera:#6d9cff;--branco:#a3acba;--valor:#b08cff;--ok:#4cc47f}
.cm *{box-sizing:border-box}
.cm :where(button){font:inherit;color:inherit;cursor:pointer;background:none;border:0;padding:0}
.cm :focus-visible{outline:2px solid var(--vespera);outline-offset:2px;border-radius:8px}
.cm-wrap{max-width:1120px;margin:0 auto;padding:28px 24px 80px}
.cm-top{display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:16px}
.cm-h1{font-size:30px;line-height:1.1;font-weight:700;letter-spacing:-.02em;margin:0}
.cm-sub{margin:6px 0 0;color:var(--mut);font-size:14px;max-width:62ch;line-height:1.45}
.cm-acoes{display:flex;gap:8px;align-items:center}
.cm-ic{width:38px;height:38px;border-radius:12px;background:var(--sf);display:grid;place-items:center;color:var(--mut)}
.cm-ic:hover{color:var(--ink)}
.cm-btn{height:38px;padding:0 16px;border-radius:12px;background:var(--btn);color:var(--btnt)!important;font-size:14px;font-weight:600;display:inline-flex;align-items:center;gap:8px}
.cm-btn:disabled{opacity:.4;cursor:default}
.cm-btn2{height:38px;padding:0 14px;border-radius:12px;background:var(--sf);font-size:14px;font-weight:500;display:inline-flex;align-items:center;gap:8px}
.cm-modo{display:inline-flex;align-items:center;gap:8px;height:38px;padding:0 14px;border-radius:12px;background:var(--sf);font-size:13px;font-weight:600}
.cm-modo i{width:8px;height:8px;border-radius:50%;background:var(--dia)}
.cm-modo.ativo i{background:var(--ok)}
.cm-aviso{margin-top:16px;padding:12px 16px;border-radius:14px;background:var(--sf);font-size:14px;display:flex;gap:10px;align-items:center}
.cm-aviso.erro{color:var(--atraso)}
/* régua de prazos */
.cm-regua{margin-top:28px;display:grid;grid-template-columns:2fr 24px 3fr;gap:0;align-items:stretch}
.cm-sep{position:relative}
.cm-sep:after{content:"";position:absolute;left:50%;top:18px;bottom:18px;border-left:2px dotted var(--line)}
.cm-linha{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;position:relative}
.cm-par{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.cm-pare{position:relative;display:block;width:100%;text-align:left;padding:18px 18px 16px;border-radius:18px;background:var(--sf);transition:transform .15s ease,box-shadow .15s ease;border:2px solid transparent}
.cm-pare:hover{transform:translateY(-1px)}
.cm-pare.on{border-color:var(--c)}
.cm-pare.off{opacity:.45}
.cm-ponto{display:block;width:14px;height:14px;border-radius:50%;background:var(--c);box-shadow:0 0 0 4px var(--sf);position:relative;z-index:1}
.cm-num{display:block;font-size:44px;font-weight:700;letter-spacing:-.03em;line-height:1;margin-top:14px;color:var(--c)}
.cm-nome{display:block;margin-top:8px;font-size:14px;font-weight:600}
.cm-dica{display:block;margin-top:2px;font-size:12px;color:var(--mut)}
.cm-desat{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:16px;padding:10px 14px;border-radius:14px;background:var(--sf)}
.cm-tag{display:inline-flex;align-items:center;gap:4px;font-size:12.5px;padding:3px 6px 3px 10px;border-radius:999px;background:var(--sf2)}
.cm-tag button{display:flex;border:0;background:none;color:var(--mut);cursor:pointer;padding:2px}
.cm-seg{display:inline-flex;gap:2px;padding:3px;border-radius:12px;background:var(--sf)}
.cm-seg button{border:0;background:none;color:var(--mut);font:inherit;font-size:13px;padding:6px 10px;border-radius:9px;cursor:pointer}
.cm-seg button.on{background:var(--sf2);color:var(--tx, inherit);font-weight:600}
.cm-sepv{width:1px;height:18px;background:var(--line);margin:0 4px}
.cm-inp-mini{width:96px;height:26px;border:1px dashed var(--line);border-radius:999px;background:none;color:inherit;font:inherit;font-size:12.5px;padding:0 10px}
.cm-meta{margin-top:14px;font-size:13px;color:var(--mut)}
/* barra de envio */
.cm-envio{position:sticky;top:0;z-index:20;margin:20px -8px 0;padding:10px 8px;background:color-mix(in srgb,var(--bg) 88%,transparent);backdrop-filter:blur(10px)}
.cm-envio-in{display:flex;flex-wrap:wrap;align-items:center;gap:12px;justify-content:space-between;padding:12px 12px 12px 18px;border-radius:16px;background:var(--sf)}
.cm-envio-in b{font-size:15px}
.cm-envio-in span{color:var(--mut);font-size:13px}
/* ferramentas */
.cm-ferr{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:12px}
.cm-busca{flex:1 1 280px;display:flex;align-items:center;gap:8px;height:40px;padding:0 12px;border-radius:12px;background:var(--sf);color:var(--mut)}
.cm-busca input{flex:1;border:0;background:transparent;color:var(--ink);font:inherit;font-size:14px;outline:none}
.cm-pop{position:relative}
.cm-pop-p{position:absolute;right:0;top:46px;z-index:30;width:min(440px,90vw);max-height:420px;display:flex;flex-direction:column;border-radius:16px;background:var(--sf);box-shadow:0 18px 50px rgba(15,20,30,.18);border:1px solid var(--line)}
.cm-pop-p header{padding:12px;border-bottom:1px solid var(--line);display:flex;gap:8px}
.cm-pop-p ul{list-style:none;margin:0;padding:6px;overflow:auto}
.cm-pop-p li button{width:100%;display:flex;gap:10px;align-items:flex-start;text-align:left;padding:8px 10px;border-radius:10px;font-size:13px}
.cm-pop-p li button:hover{background:var(--sf2)}
.cm-cx{flex:none;width:18px;height:18px;border-radius:6px;border:1.5px solid var(--line);display:grid;place-items:center;margin-top:1px;background:var(--sf)}
.cm-cx.on{background:var(--btn);border-color:var(--btn);color:var(--btnt)}
.cm-cx.meio{background:var(--btn);border-color:var(--btn)}
.cm-cx.meio:after{content:"";width:8px;height:2px;background:var(--btnt);border-radius:1px}
.cm-mini{font-size:12px;color:var(--mut)}
/* lista */
.cm-proj{margin-top:14px;border-radius:18px;background:var(--sf);overflow:hidden}
.cm-proj-h{display:flex;align-items:center;gap:12px;padding:14px 18px;border-bottom:1px solid var(--line)}
.cm-proj-h h3{margin:0;font-size:15px;font-weight:600;line-height:1.3;flex:1;min-width:0}
.cm-cod{color:var(--mut);font-weight:500;margin-right:6px}
.cm-item{border-top:1px solid var(--line)}
.cm-item:first-of-type{border-top:0}
.cm-row{display:grid;grid-template-columns:22px 108px minmax(0,1fr) minmax(0,220px) 112px 20px;gap:14px;align-items:center;padding:12px 18px;width:100%;text-align:left}
.cm-tag{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:600;color:var(--c)}
.cm-tag:before{content:"";width:8px;height:8px;border-radius:50%;background:var(--c)}
.cm-t1{display:block;font-size:14px;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cm-t2{display:block;font-size:12px;color:var(--mut);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-top:2px}
.cm-sit{font-size:12px;color:var(--mut);text-align:right}
.cm-sit.enviado{color:var(--ok)}.cm-sit.erro{color:var(--atraso)}
.cm-det{padding:0 18px 16px 54px}
.cm-msg{padding:14px 16px;border-radius:14px;background:var(--sf2);font-size:14px;line-height:1.55;white-space:pre-line;max-width:72ch}
.cm-vazio{margin-top:14px;padding:40px 18px;border-radius:18px;background:var(--sf);text-align:center;color:var(--mut);font-size:14px}
.cm-sec{margin-top:22px;border-radius:18px;background:var(--sf)}
.cm-sec>button{width:100%;display:flex;justify-content:space-between;align-items:center;padding:16px 18px;font-size:15px;font-weight:600}
.cm-sec ul{list-style:none;margin:0;padding:0 18px 12px}
.cm-sec li{display:flex;justify-content:space-between;gap:12px;padding:10px 0;border-top:1px solid var(--line);font-size:13px}
.cm-girar{animation:cmg 1s linear infinite}@keyframes cmg{to{transform:rotate(360deg)}}
.cm-pulse{color:var(--mut);display:grid;place-items:center;width:28px;height:28px;border-radius:8px}
.cm-pulse:hover{background:var(--sf2);color:var(--ink)}
.cm-proj-h .cm-tog{display:flex;align-items:center;gap:10px;flex:1;min-width:0;text-align:left}
.cm-proj.fechado .cm-proj-h{border-bottom:0}
.cm-cont{display:flex;gap:6px;flex-wrap:wrap}
.cm-chip{font-size:12px;font-weight:600;color:var(--c);padding:2px 8px;border-radius:999px;background:color-mix(in srgb,var(--c) 12%,transparent)}
.cm-dlg-fundo{position:fixed;inset:0;z-index:50;background:rgba(10,12,16,.35);display:grid;place-items:center;padding:16px}
.cm-dlg{width:min(480px,100%);border-radius:20px;background:var(--sf);padding:22px;box-shadow:0 24px 60px rgba(10,12,16,.25)}
.cm-dlg h2{margin:0;font-size:19px;font-weight:700;letter-spacing:-.01em}
.cm-dlg p{color:var(--mut);font-size:13px;line-height:1.5;margin:6px 0 0}
.cm-opc{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:16px}
.cm-opc button{padding:12px;border-radius:14px;background:var(--sf2);text-align:left;border:2px solid transparent}
.cm-opc button.on{border-color:var(--ink)}
.cm-opc b{display:block;font-size:14px}.cm-opc span{display:block;font-size:12px;color:var(--mut);margin-top:3px}
.cm-campo{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 0;border-top:1px solid var(--line);font-size:14px}
.cm-campo:first-of-type{margin-top:12px}
.cm-dlg{max-height:92vh;overflow:auto}
.cm-campo select,.cm-campo input{font:inherit;font-size:14px;color:var(--ink);background:var(--sf2);border:0;border-radius:10px;padding:7px 10px;width:110px}
.cm-row{grid-template-columns:22px 108px minmax(0,1fr) minmax(0,200px) 104px 28px 20px}
@media (max-width:760px){.cm-regua{grid-template-columns:1fr}.cm-par{grid-template-columns:1fr}.cm-sep{height:12px}.cm-sep:after{display:none}.cm-linha{grid-template-columns:1fr}.cm-row{grid-template-columns:22px minmax(0,1fr) 28px 20px}.cm-row>.cm-tag,.cm-row>.cm-pes,.cm-row>.cm-sit{display:none}.cm-det{padding-left:18px}}
@media (prefers-reduced-motion:reduce){.cm *{transition:none!important;animation:none!important}}
`;

function useTema() {
  const { context } = useMondayContext();
  const [escolha, setEscolha] = useState<'claro' | 'escuro' | null>(() => {
    try { return (localStorage.getItem('cm-tema') as 'claro' | 'escuro' | null) ?? null; } catch { return null; }
  });
  const escuro = escolha ? escolha === 'escuro' : ((context?.theme as string | undefined) ?? 'light') !== 'light';
  const alternar = () => {
    const novo = escuro ? 'claro' : 'escuro';
    setEscolha(novo);
    try { localStorage.setItem('cm-tema', novo); } catch { /* sem armazenamento */ }
  };
  return { escuro, alternar };
}

type Enviado = Aviso & { enviadoEm: string | null; origem: string; hoje?: string; atual: { status: string; prazo: string | null; pendente: boolean | null; emAtraso: boolean; diasAtraso: number } | null };
// Cache dos enviados: fica na memória entre trocas de aba e no navegador entre visitas.
const CACHE_KEY = 'cob_enviados_v1';
const cacheEnv: Record<number, { em: number; l: Enviado[] }> = (() => { try { return JSON.parse(localStorage.getItem(CACHE_KEY) ?? '{}'); } catch { return {}; } })();
const salvarCache = () => { try { localStorage.setItem(CACHE_KEY, JSON.stringify(cacheEnv)); } catch { /* sem espaço ou bloqueado */ } };
const lerAuto = () => { try { return localStorage.getItem('cob_enviados_auto') !== '0'; } catch { return true; } };

function Enviados() {
  const [dias, setDias] = useState(30);
  const [lista, setLista] = useState<Enviado[] | null>(cacheEnv[30]?.l ?? null);
  const [em, setEm] = useState<number | null>(cacheEnv[30]?.em ?? null);
  const [carregandoE, setCarregandoE] = useState(false);
  const [auto, setAuto] = useState(lerAuto);
  const [erro, setErro] = useState('');
  const [busca, setBusca] = useState('');
  const [tipo, setTipo] = useState<Tipo | ''>('');
  const [pend, setPend] = useState<'todos' | 'pendentes' | 'resolvidos'>('todos');
  const atualizar = (d = dias) => {
    setCarregandoE(true); setErro('');
    EnviadosCobranca({ data: { dias: d } })
      .then((l) => { cacheEnv[d] = { em: Date.now(), l: l as Enviado[] }; salvarCache(); if (d === dias) { setLista(l as Enviado[]); setEm(Date.now()); } })
      .catch((e) => setErro((e as Error).message))
      .finally(() => setCarregandoE(false));
  };
  useEffect(() => {
    const c = cacheEnv[dias];
    setLista(c?.l ?? null); setEm(c?.em ?? null);
    // Sem cache busca sempre; com cache, só atualiza sozinho se a opção estiver ligada e o cache tiver mais de 2 minutos.
    if (!c || (auto && Date.now() - c.em > 120_000)) atualizar(dias);
  }, [dias]);
  useEffect(() => {
    try { localStorage.setItem('cob_enviados_auto', auto ? '1' : '0'); } catch { /* ignora */ }
    if (!auto) return;
    const t = setInterval(() => atualizar(), 5 * 60_000);
    return () => clearInterval(t);
  }, [auto, dias]);
  const q = norm(busca);
  const base = (lista ?? []).filter((a) => !q || norm(`${a.projeto} ${a.item} ${a.indicador} ${a.pessoas.join(' ')} ${a.autor?.nome ?? ''}`).includes(q));
  // Painel: itens distintos que continuam pendentes, pela categoria do último comentário enviado.
  const ultimoPorItem = new Map<string, Enviado>();
  for (const a of base) { const u = ultimoPorItem.get(a.itemId); if (!u || String(a.enviadoEm ?? '') > String(u.enviadoEm ?? '')) ultimoPorItem.set(a.itemId, a); }
  const painel: Record<Tipo, number> = { branco: 0, valor: 0, atraso: 0, dia: 0, vespera: 0 };
  let emAtrasoAgora = 0;
  for (const a of ultimoPorItem.values()) if (a.atual?.pendente) { painel[a.tipo]++; if (a.atual.emAtraso) emAtrasoAgora++; }
  const okPend = (a: Enviado) => pend === 'todos' || (pend === 'pendentes' ? a.atual?.pendente === true : a.atual?.pendente === false);
  const fil = (lista ?? []).filter((a) => okPend(a) && (!tipo || a.tipo === tipo) && (!q || norm(`${a.projeto} ${a.item} ${a.indicador} ${a.pessoas.join(' ')} ${a.autor?.nome ?? ''}`).includes(q)));
  const [agrupar, setAgrupar] = useState<'projeto' | 'tipo' | 'dia'>('projeto');
  const [fechados, setFechados] = useState<Set<string>>(new Set());
  const chaveDe = (a: Enviado) => agrupar === 'projeto' ? a.projeto : agrupar === 'tipo' ? a.tipo : (a.enviadoEm ?? a.hoje ?? '').slice(0, 10);
  const titulo = (k: string) => agrupar === 'tipo' ? (TIPOS.find((t) => t.t === k)?.nome ?? k)
    : agrupar === 'dia' ? (k ? new Date(`${k}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' }) : 'Sem data') : k;
  const mapa = new Map<string, Enviado[]>();
  for (const a of fil) { const k = chaveDe(a); mapa.set(k, [...(mapa.get(k) ?? []), a]); }
  const ordemTipo: Record<string, number> = { atraso: 0, dia: 1, vespera: 2, valor: 3, branco: 4 };
  const grupos = [...mapa.entries()].sort((x, y) => agrupar === 'dia' ? y[0].localeCompare(x[0]) : agrupar === 'tipo' ? ordemTipo[x[0]] - ordemTipo[y[0]] : x[0].localeCompare(y[0]));
  const alternarG = (k: string) => setFechados((f) => { const n = new Set(f); n.has(k) ? n.delete(k) : n.add(k); return n; });
  return (
    <div>
      <div className="cm-regua" role="group" aria-label="Itens com comentário enviado que continuam pendentes">
        {[TIPOS.slice(0, 2), TIPOS.slice(2)].map((bloco, bi) => (
          <div key={bi} style={{ display: 'contents' }}>
            {bi === 1 && <div className="cm-sep" />}
            <div className={bi === 1 ? 'cm-linha' : 'cm-par'}>
              {bloco.map(({ t, nome }) => {
                const on = tipo === t && pend === 'pendentes';
                return (
                  <button key={t} className={`cm-pare ${on ? 'on' : tipo ? 'off' : ''}`} style={{ ['--c' as string]: `var(--${t})` } as React.CSSProperties}
                    onClick={() => { if (on) { setTipo(''); setPend('todos'); } else { setTipo(t); setPend('pendentes'); } }} aria-pressed={on}>
                    <span className="cm-ponto" />
                    <span className="cm-num">{lista ? painel[t] : '–'}</span>
                    <span className="cm-nome">{nome}</span>
                    <span className="cm-dica">já cobrados e ainda pendentes</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <div className="cm-meta" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
        <span>{carregandoE ? 'Atualizando…' : em ? `Atualizado em ${new Date(em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}` : ''}</span>
        <button className="cm-mini" style={{ textDecoration: 'underline' }} onClick={() => atualizar()} disabled={carregandoE}>Atualizar agora</button>
        <label style={{ display: 'inline-flex', gap: 6, alignItems: 'center', cursor: 'pointer' }}>
          <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} />Atualizar automaticamente (ao abrir e a cada 5 min)
        </label>
      </div>
      {lista && <p className="cm-meta">{emAtrasoAgora} item(ns) já cobrado(s) continuam com o prazo vencido e a medição aberta. Os números contam cada item uma vez, pela categoria do último comentário.</p>}
      <div className="cm-ferr">
        <div className="cm-seg" role="group" aria-label="Situação atual">
          {([['todos', 'Todos'], ['pendentes', 'Ainda pendentes'], ['resolvidos', 'Resolvidos']] as const).map(([k, n]) => <button key={k} className={pend === k ? 'on' : ''} onClick={() => setPend(k)}>{n}</button>)}
        </div>
        <label className="cm-busca"><Search size={16} />
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar projeto, item, indicador, pessoa ou quem postou" />
          {busca && <button onClick={() => setBusca('')} aria-label="Limpar busca"><X size={14} /></button>}
        </label>
        <div className="cm-seg" role="group" aria-label="Período">
          {[7, 30, 90].map((d) => <button key={d} className={dias === d ? 'on' : ''} onClick={() => setDias(d)}>{d} dias</button>)}
        </div>
        <div className="cm-seg" role="group" aria-label="Agrupar por">
          {([['projeto', 'Por projeto'], ['tipo', 'Por categoria'], ['dia', 'Por dia']] as const).map(([k, n]) => <button key={k} className={agrupar === k ? 'on' : ''} onClick={() => { setAgrupar(k); setFechados(new Set()); }}>{n}</button>)}
        </div>
        {grupos.length > 0 && (fechados.size < grupos.length
          ? <button className="cm-btn2" onClick={() => setFechados(new Set(grupos.map(([k]) => k)))}><ChevronsDownUp size={15} />Recolher tudo</button>
          : <button className="cm-btn2" onClick={() => setFechados(new Set())}><ChevronsUpDown size={15} />Abrir tudo</button>)}
        <div className="cm-seg" role="group" aria-label="Tipo">
          <button className={!tipo ? 'on' : ''} onClick={() => setTipo('')}>Todos</button>
          {TIPOS.map((t) => <button key={t.t} className={tipo === t.t ? 'on' : ''} onClick={() => setTipo(t.t)}>{t.nome}</button>)}
        </div>
      </div>
      {erro && <div className="cm-aviso erro"><AlertTriangle size={16} />{erro}</div>}
      {!lista && !erro && <div className="cm-vazio">Carregando os comentários enviados…</div>}
      {lista && <p className="cm-meta">{fil.length} comentário(s) enviado(s) nos últimos {dias} dias{fil.length !== lista.length ? ` (de ${lista.length})` : ''}.</p>}
      {lista && !fil.length && <div className="cm-vazio">Nenhum comentário enviado com esses filtros.</div>}
      {grupos.map(([k, l]) => {
        const fechado = fechados.has(k);
        const cont: Record<string, number> = {};
        for (const a of l) cont[a.tipo] = (cont[a.tipo] ?? 0) + 1;
        return (
          <section key={k} className={`cm-proj ${fechado ? 'fechado' : ''}`}>
            <div className="cm-proj-h">
              <button className="cm-tog" onClick={() => alternarG(k)} aria-expanded={!fechado}>
                <ChevronRight size={16} style={{ transform: fechado ? undefined : 'rotate(90deg)', transition: 'transform .15s', flexShrink: 0 }} />
                <h3 style={agrupar === 'dia' ? { textTransform: 'capitalize' } : undefined}>{titulo(k)}</h3>
              </button>
              {agrupar !== 'tipo' && <div className="cm-cont">{TIPOS.filter((t) => cont[t.t]).map((t) => <span key={t.t} className="cm-chip" style={{ ['--c' as string]: `var(--${t.t})` } as React.CSSProperties}>{cont[t.t]} {t.nome.toLowerCase()}</span>)}</div>}
              {agrupar === 'tipo' && <span className="cm-mini" style={{ color: 'var(--mut)' }}>{l.length}</span>}
            </div>
            {!fechado && l.map((a) => (
              <div key={a.chave}>
                <p className="cm-mini" style={{ margin: '8px 18px 0', color: 'var(--mut)' }}>{agrupar !== 'projeto' ? `${a.projeto} · ` : ''}{a.enviadoEm ? new Date(a.enviadoEm).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : ''}{a.origem === 'agendamento' ? ' · automático' : ' · manual'}
                  {a.atual && <span style={{ color: a.atual.pendente ? (a.atual.emAtraso ? 'var(--atraso)' : 'var(--dia)') : 'var(--ok)' }}> · agora: {a.atual.status || 'sem status'}{a.atual.pendente ? (a.atual.prazo ? `, prazo ${a.atual.prazo.split('-').reverse().join('/')}${a.atual.emAtraso ? `, ${a.atual.diasAtraso} dia(s) de atraso` : ''}` : ', sem prazo') : ''}</span>}</p>
                <Linha a={a} marcado={false} podeMarcar={false} alternar={() => {}} execId="" onEditado={() => {}} />
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}

function Caixa({ estado }: { estado: 'on' | 'off' | 'meio' }) {
  return <span className={`cm-cx ${estado === 'on' ? 'on' : estado === 'meio' ? 'meio' : ''}`}>{estado === 'on' && <Check size={12} strokeWidth={3} />}</span>;
}

function Linha({ a, marcado, podeMarcar, alternar, execId, onEditado }: { a: Aviso; marcado: boolean; podeMarcar: boolean; alternar: () => void; execId: string; onEditado: () => void }) {
  const [aberto, setAberto] = useState(false);
  const c = { ['--c' as string]: `var(--${a.tipo})` } as React.CSSProperties;
  const [editando, setEditando] = useState(false);
  const [rascunho, setRascunho] = useState('');
  const [salv, setSalv] = useState(false);
  const [erroEd, setErroEd] = useState('');
  const partes = a.texto.split(/\n\n/);
  const saud = partes[0];
  const resto = partes.slice(1).join('\n\n');
  async function salvar() {
    setSalv(true); setErroEd('');
    try { await EditarComentario({ data: { execId, chave: a.chave, corpo: rascunho } }); setEditando(false); onEditado(); }
    catch (e) { setErroEd((e as Error).message); }
    setSalv(false);
  }
  return (
    <div className="cm-item">
      <div className="cm-row">
        <button onClick={alternar} disabled={!podeMarcar} aria-label={marcado ? 'Desmarcar' : 'Marcar para enviar'} style={{ opacity: podeMarcar ? 1 : 0.3 }}>
          <Caixa estado={marcado ? 'on' : 'off'} />
        </button>
        <span className="cm-tag" style={c}>{NOME[a.tipo]}</span>
        <button onClick={() => setAberto((x) => !x)} style={{ textAlign: 'left', minWidth: 0 }}>
          <span className="cm-t1" title={a.indicador || a.item}>{a.indicador || a.item}</span>
          <span className="cm-t2">{[a.indicador ? a.item : '', a.etapa === 'reforco' ? 'reforço' : a.etapa === 'primeiro' ? '1º dia de atraso' : '', a.prazo ? `prazo ${dataBr(a.prazo)}${a.diasAtraso ? `, ${a.diasAtraso} dias de atraso` : ''}` : 'sem prazo definido'].filter(Boolean).join(', ')}</span>
        </button>
        <span className="cm-t2 cm-pes" title={`${a.pessoas.join(', ')}${a.autor ? `\nPostado por: ${a.autor.proprio ? a.autor.nome : `Admin (falta ${a.autor.nome} autorizar)`}` : ''}`}>{a.pessoas.join(', ') || 'ninguém para marcar'}{a.autor && <><br /><span style={{ color: a.autor.proprio ? undefined : 'var(--warn, #a86400)' }}>por {a.autor.proprio ? a.autor.nome.split(' ')[0] : 'Admin'}</span></>}</span>
        <span className={`cm-sit ${a.situacao}`}>{SIT[a.situacao]}</span>
        <a className="cm-pulse" href={a.url} target="_blank" rel="noreferrer" title="Abrir o item"><ArrowUpRight size={16} /></a>
        <button onClick={() => setAberto((x) => !x)} aria-label="Ver comentário" style={{ color: 'var(--mut)' }}>
          <ChevronDown size={16} style={{ transform: aberto ? 'rotate(180deg)' : undefined, transition: 'transform .15s' }} />
        </button>
      </div>
      {aberto && (
        <div className="cm-det">
          {!editando ? (
            <>
              <div className="cm-msg">{a.texto}</div>
              <div style={{ display: 'flex', gap: 14, alignItems: 'center', marginTop: 10 }}>
                {podeMarcar && <button className="cm-mini" style={{ textDecoration: 'underline' }} onClick={() => { setRascunho(resto); setEditando(true); }}>Editar texto</button>}
                {a.editado && <span className="cm-mini">Texto editado</span>}
              </div>
            </>
          ) : (
            <div style={{ maxWidth: '72ch' }}>
              <div className="cm-msg" style={{ borderBottomLeftRadius: 0, borderBottomRightRadius: 0 }}>{saud}</div>
              <textarea value={rascunho} onChange={(e) => setRascunho(e.target.value)} rows={7}
                style={{ width: '100%', font: 'inherit', fontSize: 14, lineHeight: 1.55, color: 'var(--ink)', background: 'var(--sf)', border: '2px solid var(--line)', borderRadius: '0 0 14px 14px', padding: 14, resize: 'vertical' }} />
              <p className="cm-mini" style={{ margin: '6px 0 0' }}>A saudação com as menções fica fixa. Deixe uma linha em branco entre parágrafos.</p>
              {erroEd && <p style={{ color: 'var(--atraso)', fontSize: 13 }}>{erroEd}</p>}
              <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                <button className="cm-btn" onClick={salvar} disabled={salv || !rascunho.trim()}>{salv ? 'Salvando…' : 'Salvar texto'}</button>
                <button className="cm-btn2" onClick={() => setEditando(false)}>Cancelar</button>
              </div>
            </div>
          )}
          {a.erro && <p style={{ color: 'var(--atraso)', fontSize: 13 }}>{a.erro}</p>}
          <a href={a.url} target="_blank" rel="noreferrer" className="cm-mini" style={{ display: 'inline-flex', gap: 4, alignItems: 'center', marginTop: 10, color: 'var(--mut)' }}>Abrir o item no quadro <ArrowUpRight size={14} /></a>
        </div>
      )}
    </div>
  );
}

export default function AppCobranca() {
  const { escuro, alternar } = useTema();
  const [estado, setEstado] = useState<EstadoR | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [ok, setOk] = useState('');
  const [tipos, setTipos] = useState<Set<Tipo>>(new Set());
  const [quadros, setQuadros] = useState<Set<string>>(new Set());
  const [busca, setBusca] = useState('');
  const [sitF, setSitF] = useState<'todos' | 'enviados' | 'nao'>('todos');
  const [aba, setAba] = useState<'previa' | 'enviados'>('previa');
  const [novaPalavra, setNovaPalavra] = useState('');
  const palavras = estado?.config.palavrasFora ?? ['desativado', 'teste', 'old'];
  const temPalavra = (n: string) => palavras.some((w) => { const k = norm(w).trim(); return !!k && (` ${norm(n).replace(/[^a-z0-9]+/g, ' ')}`).includes(` ${k.replace(/[^a-z0-9]+/g, ' ')}`); });
  const [desatAberto, setDesatAberto] = useState(false);
  const [buscaDesat, setBuscaDesat] = useState('');
  const [verSusp, setVerSusp] = useState(false);
  const [buscaQ, setBuscaQ] = useState('');
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [popAberto, setPopAberto] = useState(false);
  const [verProb, setVerProb] = useState(false);
  const [fechados, setFechados] = useState<Set<string>>(new Set());
  const [dlg, setDlg] = useState<(Config & { modo: 'teste' | 'ativo' }) | null>(null);
  const [gestores, setGestores] = useState<GestorR[] | null>(null);
  const [copiado, setCopiado] = useState(false);
  useEffect(() => { if (dlg?.postador === 'gestor' && !gestores) void (GestoresCobranca() as Promise<GestorR[]>).then(setGestores).catch(() => setGestores([])); }, [dlg?.postador, gestores]);
  const [salvando, setSalvando] = useState(false);
  const [quadrosTxt, setQuadrosTxt] = useState('');
  const popRef = useRef<HTMLDivElement>(null);

  useEffect(() => { document.body.style.background = escuro ? '#141619' : '#eef0f3'; }, [escuro]);

  async function carregar() {
    setCarregando(true); setErro('');
    try { setEstado((await EstadoCobranca()) as EstadoR); } catch (e) { setErro((e as Error).message); }
    setCarregando(false);
  }
  useEffect(() => { void carregar(); }, []);

  const rodando = estado?.job?.status === 'rodando';
  const jobAnterior = useRef<string | null>(null);
  useEffect(() => {
    if (!rodando) return;
    const t = setInterval(() => { EstadoCobranca().then((r) => setEstado(r as EstadoR)).catch(() => null); }, 5000);
    return () => clearInterval(t);
  }, [rodando]);
  useEffect(() => {
    const j = estado?.job;
    if (j && jobAnterior.current === 'rodando' && j.status === 'concluido' && j.kind === 'cobranca-envio') {
      const r = j.result ?? {};
      setOk(`${r.enviados ?? 0} comentário(s) enviado(s)${r.pulados ? `, ${r.pulados} pulado(s) porque já tinham sido enviados ou a medição foi concluída` : ''}${r.erros ? `, ${r.erros} com falha` : ''}.`);
      setMarcados(new Set());
    }
    jobAnterior.current = j?.status ?? null;
  }, [estado?.job]);

  useEffect(() => { const t = setTimeout(() => setBuscaQ(norm(busca.trim())), 150); return () => clearTimeout(t); }, [busca]);
  useEffect(() => {
    const f = (e: MouseEvent) => { if (popRef.current && !popRef.current.contains(e.target as Node)) setPopAberto(false); };
    document.addEventListener('mousedown', f);
    return () => document.removeEventListener('mousedown', f);
  }, []);

  const ult = estado?.ultima ?? null;
  const desativados = useMemo(() => new Set(estado?.config.desativados ?? []), [estado]);
  const todos = useMemo(() => (ult?.avisos ?? []).filter((a) => !desativados.has(a.quadroId) && !temPalavra(a.projeto)), [ult, desativados, palavras]);
  const ehEnviado = (a: Aviso) => a.situacao === 'enviado' || a.situacao === 'ja_enviado';
  const deHoje = !!ult && ult.hoje === estado?.hoje;
  const ehEnviavel = (a: Aviso) => deHoje && (a.situacao === 'previa' || a.situacao === 'erro');

  const listaQuadros = useMemo(() => {
    const m = new Map<string, { id: string; nome: string; n: number }>();
    for (const a of todos) { const x = m.get(a.quadroId) ?? { id: a.quadroId, nome: a.projeto, n: 0 }; x.n++; m.set(a.quadroId, x); }
    return [...m.values()].sort((a, b) => a.nome.localeCompare(b.nome));
  }, [todos]);
  const [buscaQuadro, setBuscaQuadro] = useState('');

  const filtrados = useMemo(() => todos.filter((a) =>
    (!tipos.size || tipos.has(a.tipo)) &&
    (!quadros.size || quadros.has(a.quadroId)) &&
    (sitF === 'todos' || (sitF === 'enviados') === ehEnviado(a)) &&
    (!buscaQ || norm(`${a.projeto} ${a.item} ${a.indicador} ${a.pessoas.join(' ')}`).includes(buscaQ))), [todos, tipos, quadros, buscaQ, sitF]);

  const grupos = useMemo(() => {
    const m = new Map<string, Aviso[]>();
    for (const a of filtrados) m.set(a.quadroId, [...(m.get(a.quadroId) ?? []), a]);
    const ordem: Record<Tipo, number> = { atraso: 0, dia: 1, vespera: 2, valor: 3, branco: 4 };
    return [...m.entries()].map(([id, l]) => ({ id, nome: l[0].projeto, l: l.sort((x, y) => ordem[x.tipo] - ordem[y.tipo] || y.diasAtraso - x.diasAtraso) }))
      .sort((a, b) => a.nome.localeCompare(b.nome));
  }, [filtrados]);

  const contagem = useMemo(() => {
    const c: Record<Tipo, number> = { branco: 0, valor: 0, atraso: 0, dia: 0, vespera: 0 };
    for (const a of todos) if ((!quadros.size || quadros.has(a.quadroId)) && (!buscaQ || norm(`${a.projeto} ${a.item} ${a.indicador} ${a.pessoas.join(' ')}`).includes(buscaQ))) c[a.tipo]++;
    return c;
  }, [todos, quadros, buscaQ]);

  const enviaveisVisiveis = filtrados.filter(ehEnviavel);
  const marcadosVisiveis = enviaveisVisiveis.filter((a) => marcados.has(a.chave)).length;
  const estadoTodos: 'on' | 'off' | 'meio' = !marcadosVisiveis ? 'off' : marcadosVisiveis === enviaveisVisiveis.length ? 'on' : 'meio';

  const alternarSet = <T,>(set: Set<T>, v: T, setF: (s: Set<T>) => void) => { const n = new Set(set); if (n.has(v)) n.delete(v); else n.add(v); setF(n); };
  const marcarLista = (l: Aviso[], marcar: boolean) => { const n = new Set(marcados); for (const a of l) if (ehEnviavel(a)) { if (marcar) n.add(a.chave); else n.delete(a.chave); } setMarcados(n); };

  async function gerar() {
    setErro(''); setOk('');
    if (estado?.modo === 'ativo' && !window.confirm('Gerar uma nova prévia agora? Nada é postado: o envio automático só posta no horário agendado.')) return;
    try { await RodarCobranca(); setMarcados(new Set()); await carregar(); } catch (e) { setErro((e as Error).message); }
  }

  async function enviar() {
    if (!ult || !marcados.size) return;
    const n = marcados.size;
    if (!window.confirm(`Enviar ${n} comentário(s) agora? Eles serão postados nos itens, em nome de ${estado?.config.postador === 'gestor' ? 'cada gestor do projeto (ou do Admin, para quem ainda não autorizou)' : estado?.autorizadoPor ?? 'quem autorizou o app'}, e não podem ser desfeitos por aqui.`)) return;
    setErro(''); setOk('');
    try { await EnviarCobranca({ data: { execId: ult._id, chaves: [...marcados] } }); await carregar(); } catch (e) { setErro((e as Error).message); }
  }

  function abrirConfig() {
    if (!estado) return;
    setDlg({ modo: estado.modo, ...estado.config, quadros: estado.config.quadros ?? [], postador: estado.config.postador ?? 'admin' }); setGestores(null);
    setQuadrosTxt((estado.config.quadros ?? []).join('\n'));
  }
  async function mudarPalavras(l: string[]) {
    setErro('');
    try { await DefinirPalavrasFora({ data: { palavras: l } }); await carregar(); } catch (e) { setErro((e as Error).message); }
  }
  async function mudarDesativados(ids: string[]) {
    setErro('');
    try { await DefinirDesativados({ data: { ids } }); await carregar(); } catch (e) { setErro((e as Error).message); }
  }
  async function salvarConfig() {
    if (!dlg) return;
    if (dlg.modo === 'ativo' && estado?.modo !== 'ativo' && !window.confirm(`Ligar o envio automático? Todo dia útil às ${dlg.hora}h os comentários serão postados sem confirmação.`)) return;
    setSalvando(true); setErro('');
    const quadrosLista = [...new Set((quadrosTxt.match(/\d{8,}/g) ?? []))];
    try { await DefinirModoCobranca({ data: { ...dlg, quadros: quadrosLista } }); setDlg(null); await carregar(); } catch (e) { setErro((e as Error).message); }
    setSalvando(false);
  }

  const qFiltroQuadros = norm(buscaQuadro);
  const ativo = estado?.modo === 'ativo';

  return (
    <div className={`cm ${escuro ? 'escuro' : ''}`}>
      <style>{CSS}</style>
      <div className="cm-wrap">
        <div className="cm-top">
          <div>
            <h1 className="cm-h1">Cobrança de Medições</h1>
            <p className="cm-sub">
              {ult
                ? <>Prévia de {quando(ult.em)}, com {ult.resumo.medicoes} medições verificadas em {ult.resumo.quadros} quadros de projeto.{!deHoje && ' Gere uma nova prévia para poder enviar.'}</>
                : 'Verifica as medições dos projetos ativos e monta os comentários de cobrança para você revisar e enviar.'}
            </p>
          </div>
          <div className="cm-acoes">
            {estado && (
              <button className={`cm-modo ${ativo ? 'ativo' : ''}`} onClick={abrirConfig} title="Modo, horário e intervalos (admins e equipe Monitoramento)">
                <i />{ativo ? `Envio automático às ${estado.config.hora}h` : 'Envio manual · prévia às 8h'}<Settings2 size={14} style={{ color: 'var(--mut)' }} />
              </button>
            )}
            <button className="cm-ic" onClick={carregar} title="Atualizar"><RotateCw size={16} className={carregando ? 'cm-girar' : ''} /></button>
            <button className="cm-ic" onClick={alternar} title={escuro ? 'Modo claro' : 'Modo escuro'}>{escuro ? <Sun size={16} /> : <Moon size={16} />}</button>
            <button className="cm-btn" onClick={gerar} disabled={!estado?.autorizado || rodando}>
              <RotateCw size={15} className={rodando ? 'cm-girar' : ''} />{rodando ? (estado?.job?.kind === 'cobranca-envio' ? 'Enviando…' : 'Verificando…') : 'Gerar prévia'}
            </button>
          </div>
        </div>

        {erro && <div className="cm-aviso erro"><AlertTriangle size={16} />{erro}</div>}
        {ok && <div className="cm-aviso"><Check size={16} style={{ color: 'var(--ok)' }} />{ok}</div>}
        {estado && !estado.autorizado && <div className="cm-aviso"><AlertTriangle size={16} />O app ainda não pode ler os quadros. Um admin precisa abrir /oauth/start?alvo=cobranca no servidor do app.</div>}
        {rodando && <div className="cm-aviso">{estado?.job?.kind === 'cobranca-envio' ? 'Postando os comentários. A tela atualiza sozinha.' : 'Lendo os quadros dos projetos. Leva uns dois minutos e a tela atualiza sozinha.'}</div>}
        {estado?.job?.status === 'erro' && <div className="cm-aviso erro"><AlertTriangle size={16} />A última execução falhou: {estado.job.error}</div>}

        <div className="cm-seg" role="tablist" aria-label="Visão" style={{ marginTop: 16 }}>
          <button role="tab" className={aba === 'previa' ? 'on' : ''} aria-selected={aba === 'previa'} onClick={() => setAba('previa')}>Prévia e envio</button>
          <button role="tab" className={aba === 'enviados' ? 'on' : ''} aria-selected={aba === 'enviados'} onClick={() => setAba('enviados')}>Já enviados</button>
        </div>

        {aba === 'enviados' && <Enviados />}

        {aba === 'previa' && (<>
        {estado && (() => {
          const nomes = new Map((ult?.quadrosLista ?? []).map((q) => [q.id, q.nome] as const));
          for (const a of ult?.avisos ?? []) if (!nomes.has(a.quadroId)) nomes.set(a.quadroId, a.projeto);
          const ativos = [...nomes.entries()].filter(([id, n]) => !desativados.has(id) && !temPalavra(n) && (ult?.quadrosLista ?? []).find((q) => q.id === id)?.situacao !== 'fora').sort((a, b) => a[1].localeCompare(b[1]));
          const qd = norm(buscaDesat);
          return (
            <div className="cm-desat">
              <span className="cm-mini" style={{ color: 'var(--mut)' }}>Quadros fora da análise:</span>
              {desativados.size ? [...desativados].map((id) => (
                <span key={id} className="cm-tag">{nomes.get(id) ?? `Quadro ${id}`}
                  <button onClick={() => mudarDesativados([...desativados].filter((x) => x !== id))} title="Reativar este quadro" aria-label="Reativar"><X size={12} /></button>
                </span>
              )) : <span className="cm-mini" style={{ color: 'var(--mut)' }}>nenhum</span>}
              <div className="cm-pop">
                <button className="cm-btn2" style={{ height: 30, fontSize: 12.5 }} onClick={() => setDesatAberto((x) => !x)} aria-expanded={desatAberto}>Desativar quadros<ChevronDown size={14} /></button>
                {desatAberto && (
                  <div className="cm-pop-p">
                    <header>
                      <label className="cm-busca" style={{ height: 34, background: 'var(--sf2)' }}><Search size={14} />
                        <input autoFocus value={buscaDesat} onChange={(e) => setBuscaDesat(e.target.value)} placeholder="Filtrar quadros" />
                      </label>
                      <button className="cm-mini" onClick={() => setDesatAberto(false)}>Fechar</button>
                    </header>
                    <ul>
                      {!ativos.length && <li className="cm-mini" style={{ padding: 10 }}>Gere uma prévia para listar os quadros.</li>}
                      {ativos.filter(([, n]) => !qd || norm(n).includes(qd)).map(([id, n]) => (
                        <li key={id}><button onClick={() => mudarDesativados([...desativados, id])}><span style={{ flex: 1 }}>{n}</span><span className="cm-mini">desativar</span></button></li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
              <span className="cm-sepv" />
              <span className="cm-mini" style={{ color: 'var(--mut)' }}>Palavras-chave que tiram o quadro:</span>
              {palavras.map((w) => (
                <span key={w} className="cm-tag">{w}
                  <button onClick={() => mudarPalavras(palavras.filter((x) => x !== w))} title="Remover palavra" aria-label={`Remover ${w}`}><X size={12} /></button>
                </span>
              ))}
              <form onSubmit={(e) => { e.preventDefault(); const w = novaPalavra.trim(); if (w && !palavras.some((x) => norm(x) === norm(w))) mudarPalavras([...palavras, w]); setNovaPalavra(''); }} style={{ display: 'inline-flex' }}>
                <input className="cm-inp-mini" value={novaPalavra} onChange={(e) => setNovaPalavra(e.target.value)} placeholder="+ palavra" aria-label="Adicionar palavra-chave" />
              </form>
            </div>
          );
        })()}

        <div className="cm-regua" role="group" aria-label="Filtrar por situação do prazo">
          {[TIPOS.slice(0, 2), TIPOS.slice(2)].map((bloco, bi) => (
            <div key={bi} style={{ display: 'contents' }}>
              {bi === 1 && <div className="cm-sep" />}
              <div className={bi === 1 ? 'cm-linha' : 'cm-par'}>
                {bloco.map(({ t, nome, dica }) => {
                  const on = tipos.has(t);
                  return (
                    <button key={t} className={`cm-pare ${on ? 'on' : tipos.size ? 'off' : ''}`} style={{ ['--c' as string]: `var(--${t})` } as React.CSSProperties}
                      onClick={() => alternarSet(tipos, t, setTipos)} aria-pressed={on}>
                      <span className="cm-ponto" />
                      <span className="cm-num">{ult ? contagem[t] : '–'}</span>
                      <span className="cm-nome">{nome}</span>
                      <span className="cm-dica">{dica}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {ult && (
          <div className="cm-envio">
            <div className="cm-envio-in">
              <div>
                <b>{marcados.size ? `${marcados.size} comentário(s) selecionado(s)` : 'Nenhum comentário selecionado'}</b><br />
                <span>{deHoje ? 'Marque os itens abaixo e confirme para postar. Nada é enviado sem esta confirmação.' : 'A prévia é de outro dia. Gere uma nova para enviar.'}</span>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                {marcados.size > 0 && <button className="cm-btn2" onClick={() => setMarcados(new Set())}><X size={15} />Limpar</button>}
                <button className="cm-btn" onClick={enviar} disabled={!marcados.size || rodando || !deHoje}><Send size={15} />Confirmar envio</button>
              </div>
            </div>
          </div>
        )}

        {ult && (
          <div className="cm-ferr">
            <label className="cm-busca"><Search size={16} />
              <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar projeto, item, indicador ou pessoa" />
              {busca && <button onClick={() => setBusca('')} aria-label="Limpar busca"><X size={14} /></button>}
            </label>
            <div className="cm-seg" role="group" aria-label="Filtrar por envio">
              {([['todos', 'Todos'], ['nao', 'Não enviados'], ['enviados', 'Enviados']] as const).map(([k, n]) => (
                <button key={k} className={sitF === k ? 'on' : ''} onClick={() => setSitF(k)} aria-pressed={sitF === k}>{n} <span className="cm-mini">{k === 'todos' ? todos.length : todos.filter((a) => (k === 'enviados') === ehEnviado(a)).length}</span></button>
              ))}
            </div>
            <div className="cm-pop" ref={popRef}>
              <button className="cm-btn2" onClick={() => setPopAberto((x) => !x)} aria-expanded={popAberto}>
                {quadros.size ? `${quadros.size} quadro(s)` : 'Todos os quadros'}<ChevronDown size={15} />
              </button>
              {popAberto && (
                <div className="cm-pop-p">
                  <header>
                    <label className="cm-busca" style={{ height: 34, background: 'var(--sf2)' }}><Search size={14} />
                      <input autoFocus value={buscaQuadro} onChange={(e) => setBuscaQuadro(e.target.value)} placeholder="Filtrar quadros" />
                    </label>
                    {quadros.size > 0 && <button className="cm-mini" onClick={() => setQuadros(new Set())}>Limpar</button>}
                  </header>
                  <ul>
                    {listaQuadros.filter((q) => !qFiltroQuadros || norm(q.nome).includes(qFiltroQuadros)).map((q) => (
                      <li key={q.id}>
                        <button onClick={() => alternarSet(quadros, q.id, setQuadros)}>
                          <Caixa estado={quadros.has(q.id) ? 'on' : 'off'} />
                          <span style={{ flex: 1 }}>{q.nome}</span>
                          <span className="cm-mini">{q.n}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
            {grupos.length > 0 && (fechados.size < grupos.length
              ? <button className="cm-btn2" onClick={() => setFechados(new Set(grupos.map((g) => g.id)))}><ChevronsDownUp size={15} />Recolher tudo</button>
              : <button className="cm-btn2" onClick={() => setFechados(new Set())}><ChevronsUpDown size={15} />Abrir tudo</button>)}
            {deHoje && enviaveisVisiveis.length > 0 && (
              <button className="cm-btn2" onClick={() => marcarLista(enviaveisVisiveis, estadoTodos !== 'on')}>
                <Caixa estado={estadoTodos} />{estadoTodos === 'on' ? 'Desmarcar os exibidos' : `Marcar os ${enviaveisVisiveis.length} exibidos`}
              </button>
            )}
          </div>
        )}

        {ult && (tipos.size > 0 || quadros.size > 0 || buscaQ || sitF !== 'todos') && (
          <p className="cm-meta">{filtrados.length} de {todos.length} comentários exibidos. <button className="cm-mini" style={{ textDecoration: 'underline' }} onClick={() => { setTipos(new Set()); setQuadros(new Set()); setBusca(''); setSitF('todos'); }}>Mostrar todos</button></p>
        )}

        {!ult && !carregando && <div className="cm-vazio">Ainda não há prévia. Clique em Gerar prévia para verificar os quadros.</div>}
        {ult?.pulado && <div className="cm-vazio">{ult.pulado} A rotina não verificou os quadros.</div>}
        {ult && !ult.pulado && !filtrados.length && <div className="cm-vazio">Nenhum comentário com esses filtros.</div>}

        {grupos.map((g) => {
          const env = g.l.filter(ehEnviavel);
          const m = env.filter((a) => marcados.has(a.chave)).length;
          return (
            <section key={g.id} className={`cm-proj ${fechados.has(g.id) ? 'fechado' : ''}`}>
              <div className="cm-proj-h">
                {<button onClick={() => marcarLista(env, m !== env.length)} disabled={!env.length} aria-label="Marcar todos do projeto" style={{ opacity: env.length ? 1 : 0.3 }}>
                  <Caixa estado={!m ? 'off' : m === env.length ? 'on' : 'meio'} />
                </button>}
                <button className="cm-tog" onClick={() => alternarSet(fechados, g.id, setFechados)} aria-expanded={!fechados.has(g.id)}>
                  <ChevronRight size={16} style={{ color: 'var(--mut)', transform: fechados.has(g.id) ? undefined : 'rotate(90deg)', transition: 'transform .15s' }} />
                  <h3><span className="cm-cod">{codigo(g.nome)}</span>{semCodigo(g.nome)}</h3>
                  {(() => { const gs = g.l.find((a) => a.gestor || a.autor); const n = gs?.gestor?.nome ?? gs?.autor?.nome; return n ? <span className="cm-mini" style={{ color: 'var(--mut)', marginLeft: 10, whiteSpace: 'nowrap' }}>Gestor: {n}</span> : null; })()}
                </button>
                <span className="cm-cont">
                  {(['atraso', 'dia', 'vespera', 'valor', 'branco'] as Tipo[]).map((t) => { const n = g.l.filter((a) => a.tipo === t).length; return n ? <span key={t} className="cm-chip" style={{ ['--c' as string]: `var(--${t})` } as React.CSSProperties} title={NOME[t]}>{n} {NOME[t].toLowerCase()}</span> : null; })}
                </span>
                <a href={`https://fgvdgpe-projetos.monday.com/boards/${g.id}`} target="_blank" rel="noreferrer" title="Abrir o quadro" style={{ color: 'var(--mut)' }}><ArrowUpRight size={16} /></a>
              </div>
              {!fechados.has(g.id) && g.l.map((a) => (
                <Linha key={a.chave} a={a} marcado={marcados.has(a.chave)} podeMarcar={ehEnviavel(a)} alternar={() => alternarSet(marcados, a.chave, setMarcados)} execId={ult!._id} onEditado={carregar} />
              ))}
            </section>
          );
        })}

        {(ult?.suspensas ?? []).filter((x) => !desativados.has(x.quadroId)).length > 0 && (() => {
          const l = ult!.suspensas!.filter((x) => !desativados.has(x.quadroId));
          return (
            <section className="cm-sec">
              <button onClick={() => setVerSusp((x) => !x)}>
                <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}><span style={{ width: 10, height: 10, borderRadius: '50%', background: 'var(--mut)', display: 'inline-block' }} />{l.length} medições paradas ou despriorizadas (sem cobrança)</span>
                <ChevronDown size={16} style={{ transform: verSusp ? 'rotate(180deg)' : undefined }} />
              </button>
              {verSusp && (
                <ul>
                  {l.map((x, i) => (
                    <li key={i}>
                      <span><b style={{ fontWeight: 600 }}>{x.projeto}</b><span style={{ color: 'var(--mut)' }}>: {x.indicador || x.item} ({x.status}{x.prazo ? `, prazo ${x.prazo.split('-').reverse().join('/')}` : ''})</span></span>
                      <a href={x.url} target="_blank" rel="noreferrer" style={{ color: 'var(--mut)' }}><ArrowUpRight size={15} /></a>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })()}

        {(ult?.problemas?.length ?? 0) > 0 && (
          <section className="cm-sec">
            <button onClick={() => setVerProb((x) => !x)}>
              <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}><AlertTriangle size={16} style={{ color: 'var(--dia)' }} />{ult!.problemas!.length} pontos de atenção nos quadros</span>
              <ChevronDown size={16} style={{ transform: verProb ? 'rotate(180deg)' : undefined }} />
            </button>
            {verProb && (
              <ul>
                {ult!.problemas!.map((p, i) => (
                  <li key={i}>
                    <span><b style={{ fontWeight: 600 }}>{p.projeto}</b><span style={{ color: 'var(--mut)' }}>: {p.motivo}</span></span>
                    {p.url && <a href={p.url} target="_blank" rel="noreferrer" style={{ color: 'var(--mut)' }}><ArrowUpRight size={15} /></a>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        </>)}

        {(estado?.historico?.length ?? 0) > 1 && (
          <section className="cm-sec">
            <button style={{ cursor: 'default' }}>Execuções anteriores</button>
            <ul>
              {estado!.historico.slice(0, 10).map((h, i) => (
                <li key={i}>
                  <span>{quando(h.em)}, {h.origem.startsWith('manual') ? 'manual' : 'automática'}</span>
                  <span style={{ color: 'var(--mut)' }}>{h.pulado ?? `${Object.values(h.resumo.avisos).reduce((x, y) => x + (y ?? 0), 0)} comentários, ${h.resumo.enviados} enviados`}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
      {dlg && (
        <div className="cm-dlg-fundo" onMouseDown={(e) => { if (e.target === e.currentTarget) setDlg(null); }}>
          <div className="cm-dlg" role="dialog" aria-modal="true" aria-label="Configurar cobrança">
            <h2>Como a cobrança roda</h2>
            <p>A rotina verifica os quadros uma vez por dia útil, no horário escolhido.</p>
            <div className="cm-opc">
              <button className={dlg.modo === 'teste' ? 'on' : ''} onClick={() => setDlg({ ...dlg, modo: 'teste' })}><b>Envio manual</b><span>Monta a prévia. Você confirma o envio nesta tela.</span></button>
              <button className={dlg.modo === 'ativo' ? 'on' : ''} onClick={() => setDlg({ ...dlg, modo: 'ativo' })}><b>Envio automático</b><span>Posta os comentários sozinho, sem confirmação.</span></button>
            </div>
            <label className="cm-campo">Horário da rotina
              <select value={dlg.hora} onChange={(e) => setDlg({ ...dlg, hora: Number(e.target.value) })}>
                {Array.from({ length: 14 }, (_, i) => i + 7).map((h) => <option key={h} value={h}>{h}h</option>)}
              </select>
            </label>
            <label className="cm-campo">Reforço de atraso a cada
              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><input type="number" min={1} max={30} value={dlg.reforcoDias} onChange={(e) => setDlg({ ...dlg, reforcoDias: Math.max(1, Math.min(30, Number(e.target.value) || 1)) })} style={{ width: 64 }} /><span className="cm-mini">dias úteis</span></span>
            </label>
            <label className="cm-campo">Prazo em branco a cada
              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><input type="number" min={1} max={60} value={dlg.brancoDias} onChange={(e) => setDlg({ ...dlg, brancoDias: Math.max(1, Math.min(60, Number(e.target.value) || 1)) })} style={{ width: 64 }} /><span className="cm-mini">dias</span></span>
            </label>
            <div className="cm-campo" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
              <span>Quadros analisados</span>
              <textarea value={quadrosTxt} onChange={(e) => setQuadrosTxt(e.target.value)} rows={3} placeholder="Vazio: projetos ativos do Histórico e quadros achados pelo código (AAAA/NNN) da área de trabalho. Ou cole links ou IDs de quadros, um por linha."
                style={{ font: 'inherit', fontSize: 13, color: 'var(--ink)', background: 'var(--sf2)', border: 0, borderRadius: 10, padding: 10, resize: 'vertical' }} />
              <span className="cm-mini">{(quadrosTxt.match(/\d{8,}/g) ?? []).length ? `Só ${new Set(quadrosTxt.match(/\d{8,}/g)).size} quadro(s). O gerente vem do Histórico pelo código do projeto no nome do quadro.` : 'Projetos ativos do Histórico e projetos novos achados pelo código AAAA/NNN (área de trabalho e quadro com grupo de Medição).'}</span>
            </div>
            <div className="cm-campo" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
              <span>Quem posta os comentários</span>
              <div className="cm-opc" style={{ marginTop: 6 }}>
                <button className={dlg.postador !== 'gestor' ? 'on' : ''} onClick={() => setDlg({ ...dlg, postador: 'admin' })}><b>Admin</b><span>No nome de {estado?.autorizadoPor ?? 'quem autorizou a cobrança'}.</span></button>
                <button className={dlg.postador === 'gestor' ? 'on' : ''} onClick={() => setDlg({ ...dlg, postador: 'gestor' })}><b>Gestor do projeto</b><span>No nome do Gestor (Manual) do Quadro de Encaminhamentos.</span></button>
              </div>
              {dlg.postador === 'gestor' && (
                <div style={{ marginTop: 8, fontSize: 13, lineHeight: 1.45 }}>
                  <span className="cm-mini">Cada gestor autoriza uma vez, logado na própria conta, abrindo o link abaixo. Enquanto não autorizar, os comentários dos projetos dele saem pelo Admin.</span>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '6px 0' }}>
                    <code style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', background: 'var(--sf2)', borderRadius: 8, padding: '6px 8px', fontSize: 12 }}>{`${location.origin.replace(/^https:\/\/[a-z0-9]+-service-/, 'https://live1-service-')}/oauth/start?alvo=gestor`}</code>
                    <button className="cm-btn2" onClick={() => { void navigator.clipboard?.writeText(`${location.origin.replace(/^https:\/\/[a-z0-9]+-service-/, 'https://live1-service-')}/oauth/start?alvo=gestor`).then(() => { setCopiado(true); setTimeout(() => setCopiado(false), 1500); }); }}>{copiado ? 'Copiado' : 'Copiar link'}</button>
                  </div>
                  {gestores === null ? <span className="cm-mini">Lendo os gestores…</span> : gestores.map((g) => (
                    <div key={g.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><span>{g.nome}</span><span className="cm-mini" style={{ color: g.autorizadoEm ? 'var(--ok, #1e7a46)' : undefined }}>{g.autorizadoEm ? `autorizou em ${new Date(g.autorizadoEm).toLocaleDateString('pt-BR')}` : 'falta autorizar'}</span></div>
                  ))}
                </div>
              )}
            </div>
            <p>O reforço só sai se ninguém respondeu nem mudou a medição desde o último comentário. Se houver resposta, a contagem recomeça a partir dela. Se a resposta justificar o atraso (não só "ok" ou confirmação), a cobrança daquela medição para até o prazo mudar e aparece na lista de problemas. Se a pessoa responder depois do aviso de véspera, mesmo só confirmando, o aviso do dia não sai; o do dia seguinte ao prazo sai, a não ser que ela tenha justificado.</p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 18 }}>
              <button className="cm-btn2" onClick={() => setDlg(null)}>Cancelar</button>
              <button className="cm-btn" onClick={salvarConfig} disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
