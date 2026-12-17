import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Moon, Sun, RotateCw, Search, Check, ArrowUpRight, AlertTriangle, Info, ChevronDown, Plus, Database, Sparkles, FileUp, X, Link2, LayoutGrid, Table2 } from 'lucide-react';
import { useMondayContext, mondayClient } from '@/context/MondayContextProvider';
import { CatalogoIndicadores, ProjetosIndicadores, ProjetoIndicadores, SalvarFormularioIndicadores, RegistrarCriacaoIndicadores, EstadoCopiaIndicadores, AtualizarCopiaIndicadores, QuadroAvulsoIndicadores, CatalogoCompletoIndicadores } from './server/indicadores';
import { MinhaChaveIndicadores, SalvarChaveIndicadores, ExcluirChaveIndicadores, IniciarIAIndicadores, EstadoIAIndicadores, MarcarIAAplicada } from './server/iaIndicadores';
import type { ResultadoIA } from './server/iaIndicadores';
import { lerArquivo, ACEITOS, adivinharTipo, TIPOS_DOC } from './lib/documentos';
import { abasDaPlanilha, ehMapa, lerMapa, adivinharEixo, comparar, valoresIndicador, type Mudanca, type ItemQuadro } from './lib/importarPlanilha';
import type { Catalogo, Estrutura, IndicadorAtual, ProjetoLista, QuadroOpcao, AreaTrabalho } from './server/indicadores';
import { montarArvore, validarArvore, paraCriar, diagnosticar, formularioVazio, precisaModalidade, nomeObjetivo, temModalidade, alternarModalidade, rotuloModalidade, type Formulario, type NoArvore, type ObjetivoArvore, type Modalidade, type Ajuste } from './lib/motorIndicadores';

type Aba = 'formulario' | 'arvore' | 'diagnostico';
type DadosProjeto = { estrutura: Estrutura; area: AreaTrabalho | null; quadros: QuadroOpcao[]; atuais: IndicadorAtual[]; medicoes: Record<string, number> | null; rascunho: { dados: unknown; por: string; em: string } | null };

const api = mondayClient as unknown as { api: (q: string, o?: { variables?: Record<string, unknown>; apiVersion?: string }) => Promise<any> };
async function mApi(query: string, variables: Record<string, unknown>) {
  let espera = 1500;
  for (let t = 1; ; t++) {
    let r: any;
    try { r = await api.api(query, { variables, apiVersion: '2026-10' }); } catch (e: any) { r = e?.data ?? { errors: [{ message: String(e?.message ?? e) }] }; }
    const err = r?.errors?.[0] ?? (r?.error_message ? { message: r.error_message } : null);
    if (!err) return r?.data;
    if (t < 5 && /complexity|rate|limit|timeout|temporar/i.test(`${err.message} ${err.extensions?.code ?? ''}`)) { await new Promise((s) => setTimeout(s, espera)); espera *= 2; continue; }
    throw new Error(String(err.message ?? 'Falha na API do monday'));
  }
}
const quando = (s: string) => new Date(s).toLocaleString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
const normq = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const TEMPOS = ['', 'Mensal', 'Bimestral', 'Trimestral', 'Semestral', 'Anual'];
const COLETAS = ['Relatório', 'Formulário', 'Registro em ata', 'Análise documental', 'Grupo focal'];

const CSS = `
@import url('https://api.fontshare.com/v2/css?f[]=switzer@400,500,600,700&display=swap');
.ci{--bg:#eef1ed;--sf:#fff;--sf2:#f5f7f4;--ink:#17201c;--mut:#5b6761;--line:#d6dcd7;--line2:#e6ebe7;--btn:#1f5c4a;--btnt:#fff;--kr:#1f5c4a;--kpi:#8a5a0b;--err:#b4322a;--ok:#1f6e45;--warn:#8a5a0b;--sel:#e3eee8;
--mono:ui-monospace,"SF Mono","Cascadia Mono",Menlo,Consolas,monospace;
font-family:Switzer,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;color:var(--ink);background:var(--bg);min-height:100vh;-webkit-font-smoothing:antialiased;font-feature-settings:"tnum" 1}
.ci{color-scheme:light}
.ci.escuro{color-scheme:dark;--bg:#0f1412;--sf:#171f1b;--sf2:#1d2722;--ink:#e6ece8;--mut:#93a29a;--line:#2b3631;--line2:#222c27;--btn:#7fd0b0;--btnt:#0f1412;--kr:#7fd0b0;--kpi:#e7ad4f;--err:#ff7b6e;--ok:#6fd39b;--warn:#e7ad4f;--sel:#1f3129}
.ci *{box-sizing:border-box}
.ci :where(button){font:inherit;color:inherit;cursor:pointer;background:none;border:0;padding:0}
.ci :where(input,select,textarea){font:inherit;color:var(--ink)}
.ci :focus-visible{outline:2px solid var(--kr);outline-offset:2px;border-radius:6px}
.ci a{color:inherit;text-underline-offset:3px}
.ci-wrap{max-width:1240px;margin:0 auto;padding:26px 28px 80px}
.ci-top{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:16px;padding-bottom:20px;border-bottom:1px solid var(--line)}
.ci-h1{font-size:26px;line-height:1.1;font-weight:600;letter-spacing:-.025em;margin:0;display:flex;align-items:center;gap:12px}
.ci-mark{width:30px;height:30px;flex:none}
.ci-sub{margin:6px 0 0 42px;color:var(--mut);font-size:13.5px;max-width:70ch;line-height:1.45}
.ci-acoes{display:flex;gap:6px;align-items:center}
.ci-ic{width:36px;height:36px;border-radius:9px;border:1px solid var(--line);background:var(--sf);display:grid;place-items:center;color:var(--mut);transition:color .15s,border-color .15s}
.ci-ic:hover:not(:disabled){color:var(--ink);border-color:var(--mut)}
.ci-ic:disabled{opacity:.5;cursor:default}
.ci-btn{height:40px;padding:0 18px;border-radius:10px;background:var(--btn);color:var(--btnt)!important;font-size:14px;font-weight:600;display:inline-flex;align-items:center;gap:8px;transition:transform .12s,opacity .15s}
.ci-btn:active:not(:disabled){transform:scale(.98)}
.ci-btn:disabled{opacity:.35;cursor:default}
.ci-btn2{height:36px;padding:0 13px;border-radius:9px;border:1px solid var(--line);background:var(--sf);font-size:13.5px;font-weight:500;display:inline-flex;align-items:center;gap:8px}
.ci-btn2.on{background:var(--ink);color:var(--bg);border-color:var(--ink)}
.ci-grid{display:grid;grid-template-columns:300px minmax(0,1fr);gap:28px;align-items:start;margin-top:22px}
.ci-grid.solo{grid-template-columns:minmax(0,1fr)}
.ci-rail{position:sticky;top:16px;z-index:20;display:flex;flex-direction:column;gap:14px}
.ci-main{min-width:0}
.ci-card{margin-top:14px;padding:20px 22px;border-radius:14px;background:var(--sf);border:1px solid var(--line2)}
.ci-main>.ci-card:first-child,.ci-main>.ci-aviso:first-child{margin-top:0}
.ci-aviso{margin-top:10px;padding:11px 14px;border-radius:10px;background:var(--sf);border:1px solid var(--line2);border-left:3px solid var(--mut);font-size:13.5px;display:flex;gap:10px;align-items:flex-start;line-height:1.45}
.ci-aviso.erro{color:var(--err);border-left-color:var(--err)}
.ci-proj{position:relative}
.ci-sel{width:100%;display:flex;align-items:center;gap:12px;padding:14px 14px 14px 16px;border-radius:12px;background:var(--sf);border:1px solid var(--line);text-align:left;transition:border-color .15s}
.ci-sel:hover{border-color:var(--mut)}
.ci-sel b{font-size:15px;font-weight:600;display:block;line-height:1.3}.ci-sel span{display:block;font-size:12.5px;color:var(--mut);margin-top:3px}
.ci-pop{position:absolute;left:0;top:calc(100% + 6px);width:min(560px,92vw);z-index:30;max-height:min(440px,calc(100vh - 230px));min-height:220px;display:flex;flex-direction:column;overflow:hidden;border-radius:12px;background:var(--sf);box-shadow:0 24px 60px rgba(10,20,15,.22);border:1px solid var(--line);animation:ci-in .16s ease-out}
@keyframes ci-in{from{opacity:0;transform:translateY(-4px)}}
.ci-busca{flex:none;display:flex;align-items:center;gap:8px;height:46px;padding:0 14px;border-bottom:1px solid var(--line);color:var(--mut)}
.ci-busca input{flex:1;border:0;background:transparent;outline:none;font-size:14px}
.ci-lista{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;padding:6px;scrollbar-width:thin;scrollbar-color:var(--line) transparent}
.ci-op{display:block;width:100%;text-align:left;padding:9px 10px;border-radius:8px;font-size:14px}
.ci-op:hover,.ci-op.on{background:var(--sel)}
.ci-op small{display:block;color:var(--mut);font-size:12px;margin-top:2px}
.ci-steps{display:flex;flex-direction:column;position:relative;padding:6px 0}
.ci-steps::before{content:'';position:absolute;left:15px;top:24px;bottom:24px;border-left:1px dashed var(--line)}
.ci-step{position:relative;display:grid;grid-template-columns:32px 1fr;gap:12px;align-items:center;padding:9px 10px 9px 0;text-align:left;border-radius:10px}
.ci-step i{font-style:normal;width:32px;height:32px;border-radius:50%;display:grid;place-items:center;font:600 13px var(--mono);background:var(--bg);border:1px solid var(--line);color:var(--mut);position:relative;z-index:1;transition:background .2s,color .2s,border-color .2s}
.ci-step b{display:block;font-size:14px;font-weight:600}
.ci-step span{display:block;font-size:12.5px;color:var(--mut);margin-top:1px}
.ci-step:hover i{border-color:var(--kr);color:var(--kr)}
.ci-step.on i{background:var(--kr);border-color:var(--kr);color:var(--btnt)}
.ci-step.feito i{color:var(--kr);border-color:var(--kr)}
.ci-destino{display:flex;flex-direction:column;gap:10px}
.ci-anos{display:flex;flex-direction:column;gap:6px;padding:12px;border-radius:12px;background:var(--sf);border:1px solid var(--line)}
.ci-anos>b{font-size:12.5px;font-weight:600;color:var(--mut);margin-bottom:2px}
.ci-ano{display:flex;gap:10px;align-items:flex-start;text-align:left;padding:8px 10px;border-radius:9px;border:1px solid var(--line2);background:var(--sf2);font-size:13px;line-height:1.35;color:var(--ink)}
.ci-ano:hover{border-color:var(--mut)}.ci-ano.on{border-color:var(--btn);background:var(--sel)}.ci-ano:disabled{opacity:.6}
.ci-ano i{flex:none;width:18px;height:18px;border-radius:50%;border:1.5px solid var(--line);display:grid;place-items:center;margin-top:1px;color:var(--btnt)}.ci-ano.on i{background:var(--btn);border-color:var(--btn)}
.ci-ano small{display:block;font-size:11.5px;color:var(--mut);font-weight:600}
.ci-irs{display:flex;gap:8px;flex-wrap:wrap}.ci-irs .ci-btn2{text-decoration:none;color:var(--ink);flex:1;justify-content:center}.ci-irs .ci-btn2:hover{border-color:var(--mut)}
.ci-meta{font-size:12.5px;color:var(--mut);line-height:1.6;padding-top:12px;border-top:1px solid var(--line)}
.ci-vazio{padding:56px 24px;text-align:center;color:var(--mut);font-size:14px;border:1px dashed var(--line);border-radius:14px}
.ci-vazio b{display:block;color:var(--ink);font-size:17px;font-weight:600;margin-bottom:6px}
.ci-lbl{display:block;font-size:13px;font-weight:600;margin:22px 0 10px;color:var(--ink)}
.ci-lbl:first-child{margin-top:0}
.ci-chips{display:flex;flex-wrap:wrap;gap:6px}
.ci-chip{padding:8px 13px;border-radius:8px;background:var(--sf);border:1px solid var(--line);font-size:13.5px;transition:background .15s,border-color .15s}
.ci-chip:hover{border-color:var(--mut)}
.ci-chip.on{background:var(--sel);border-color:var(--kr);color:var(--kr);font-weight:600}
.ci-obj{display:grid;grid-template-columns:22px 1fr;gap:12px;padding:14px 16px;border-radius:10px;background:var(--sf);margin-top:6px;border:1px solid var(--line);text-align:left;width:100%;transition:border-color .15s,background .15s}
.ci-obj:hover{border-color:var(--mut)}
.ci-obj.on{border-color:var(--kr);background:var(--sel)}
.ci-obj b{font-size:14px;font-weight:600}.ci-obj p{margin:4px 0 0;color:var(--mut);font-size:13px;line-height:1.5;max-width:80ch}
.ci-cx{width:18px;height:18px;border-radius:5px;border:1.5px solid var(--line);display:grid;place-items:center;background:var(--sf);transition:background .15s,border-color .15s}
.ci-cx.on{background:var(--kr);border-color:var(--kr);color:var(--btnt)}
.ci-ta{width:100%;min-height:72px;border:1px solid var(--line);background:var(--sf);border-radius:8px;padding:10px 12px;font-size:14px;line-height:1.5;resize:vertical}
.ci-tag{display:inline-flex;align-items:center;height:22px;padding:0 7px;border-radius:5px;font:500 11.5px var(--mono);background:var(--sf2);color:var(--mut);white-space:nowrap}
.ci-tag.kr{color:var(--kr);background:color-mix(in srgb,var(--kr) 10%,transparent)}.ci-tag.kpi{color:var(--kpi);background:color-mix(in srgb,var(--kpi) 10%,transparent)}
.ci-ob{margin-top:28px}
.ci-ob h3{margin:0;font-size:19px;font-weight:600;letter-spacing:-.015em;display:flex;align-items:baseline;gap:10px}
.ci-ob>p{margin:6px 0 12px;color:var(--mut);font-size:13.5px;line-height:1.5;max-width:80ch}
.ci-krg{margin-top:10px;background:var(--sf);border:1px solid var(--line2);border-radius:12px;padding:6px 0}
.ci-kpig{position:relative;margin-left:31px}
.ci-kpig>*{position:relative}
.ci-kpig>*::after{content:'';position:absolute;left:0;top:0;bottom:0;border-left:1.5px solid var(--line)}
.ci-kpig>.ci-row:last-child::after{bottom:50%}
.ci-row{display:grid;grid-template-columns:22px 86px minmax(0,1fr) 110px 120px;gap:10px;align-items:center;padding:8px 14px;position:relative}
.ci-row.kr .ci-nm{font-weight:600}
.ci-row.kpi{padding-left:24px}
.ci-row.kpi::before{content:'';position:absolute;left:0;top:50%;width:16px;border-top:1.5px solid var(--line)}
.ci-row.off .ci-nm{color:var(--mut)}
.ci-row.off .ci-tag{opacity:.5}
.ci-nm{font-size:14px;line-height:1.35;min-width:0}
.ci-nm small{display:block;color:var(--mut);font-size:12px;font-weight:400;margin-top:3px;line-height:1.4}
.ci-in{width:100%;height:32px;border:1px solid var(--line);background:var(--sf);border-radius:7px;padding:0 9px;font-size:13px}
.ci-in:focus{border-color:var(--kr);outline:none}
.ci-res{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:14px;position:sticky;bottom:14px;margin-top:24px;padding:12px 12px 12px 20px;border-radius:14px;background:var(--ink);color:var(--bg);box-shadow:0 16px 40px rgba(10,20,15,.25)}
.ci-res span{color:color-mix(in srgb,var(--bg) 70%,transparent);font-size:12.5px}
.ci-res .ci-btn{background:var(--bg);color:var(--ink)!important}
.ci-res.lado{position:static;margin-top:0;flex-direction:column;align-items:stretch;padding:16px;gap:12px;box-shadow:none}
.ci-res.lado b{font-size:16px}
.ci-res.lado .ci-btn{justify-content:center;width:100%}
.ci-tb{width:100%;border-collapse:collapse;font-size:13px;background:var(--sf);border:1px solid var(--line2);border-radius:12px;overflow:hidden}
.ci-tb th{text-align:left;color:var(--mut);font-weight:500;font-size:12px;padding:10px 12px;border-bottom:1px solid var(--line);background:var(--sf2)}
.ci-tb td{padding:11px 12px;vertical-align:top;border-bottom:1px solid var(--line2)}
.ci-tb tr:last-child td{border-bottom:0}
.ci-al{display:inline-block;margin:0 4px 4px 0;padding:2px 7px;border-radius:5px;font-size:12px;background:color-mix(in srgb,var(--err) 10%,transparent);color:var(--err)}
.ci-al.leve{background:var(--sf2);color:var(--mut)}
.ci-ok{color:var(--ok);font-size:12px}
.ci-mut{color:var(--mut);font-size:13px}
.ci-gira{animation:ci-g 1s linear infinite}@keyframes ci-g{to{transform:rotate(360deg)}}
.ci-doc{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:8px;background:var(--sf2);margin-top:6px;font-size:13px}
.ci-doc select{height:28px;border:1px solid var(--line);border-radius:6px;background:var(--sf);padding:0 6px;font-size:12px}
.ci-ev{display:block;color:var(--mut);font-size:12px;margin-top:2px}
.ci-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));border:1px solid var(--line2);border-radius:12px;background:var(--sf);overflow:hidden;margin-top:0}
.ci-kpi{padding:16px 18px;border-left:1px solid var(--line2)}
.ci-kpi:first-child{border-left:0}
.ci-kpi b{display:block;font-size:32px;font-weight:600;letter-spacing:-.03em;line-height:1.1}.ci-kpi span{font-size:12.5px;color:var(--mut)}
@media (max-width:1000px){.ci-grid{grid-template-columns:minmax(0,1fr)}.ci-rail{position:static}.ci-steps{flex-direction:row;overflow:auto}.ci-steps::before{display:none}.ci-step{grid-template-columns:32px auto;padding-right:16px}.ci-meta{display:none}.ci-sub{margin-left:0}}
@media (max-width:760px){.ci-wrap{padding:18px 14px 60px}.ci-row{grid-template-columns:22px minmax(0,1fr) 84px}.ci-row>.ci-tag,.ci-row>.ci-tp{display:none}.ci-kpis{grid-template-columns:1fr 1fr}.ci-kpi:nth-child(3){border-left:0}.ci-step span{display:none}}
@media (prefers-reduced-motion:reduce){.ci *{animation:none!important;transition:none!important}}
`;

function useTema() {
  const { context } = useMondayContext();
  const [escolha, setEscolha] = useState<'claro' | 'escuro' | null>(() => { try { return (localStorage.getItem('ci-tema') as any) ?? null; } catch { return null; } });
  const escuro = escolha ? escolha === 'escuro' : ((context?.theme as string | undefined) ?? 'light') !== 'light';
  return { escuro, alternar: () => { const n = escuro ? 'claro' : 'escuro'; setEscolha(n); try { localStorage.setItem('ci-tema', n); } catch { /* */ } } };
}
const nomeEixo = (cat: Catalogo, f: Formulario) => (f.eixo === 'GEGP' ? f.subEixo || 'Gestão Estratégica' : (cat.eixos.find((e) => e.codigo === f.eixo)?.nome ?? f.eixo).replace(/^[A-Z]+\s*-\s*/, ''));
// Marca: um nó com dois ramos, a árvore objetivo > KR > KPI.
const Marca = () => (
  <svg className="ci-mark" viewBox="0 0 30 30" aria-hidden="true"><rect width="30" height="30" rx="8" fill="var(--kr)" /><path d="M10 8v14M10 13h6a2 2 0 0 1 2 2v0M10 20h6" stroke="var(--btnt)" strokeWidth="2" fill="none" strokeLinecap="round" /><circle cx="10" cy="8" r="2.2" fill="var(--btnt)" /><circle cx="19.5" cy="15.5" r="2.2" fill="var(--btnt)" /><circle cx="19.5" cy="20" r="2.2" fill="var(--btnt)" /></svg>
);
const Caixa = ({ on }: { on: boolean }) => <span className={`ci-cx ${on ? 'on' : ''}`}>{on && <Check size={12} strokeWidth={3} />}</span>;

export default function AppIndicadores() {
  const { escuro, alternar } = useTema();
  const [cat, setCat] = useState<Catalogo | null>(null);
  const [projetos, setProjetos] = useState<ProjetoLista[]>([]);
  const [erro, setErro] = useState('');
  const [proj, setProj] = useState<ProjetoLista | null>(null);
  const [dados, setDados] = useState<DadosProjeto | null>(null);
  const [quadro, setQuadro] = useState('');
  const [opcoes, setOpcoes] = useState<{ quadros: QuadroOpcao[]; area: AreaTrabalho | null } | null>(null);
  // Rascunho por projeto; quando o quadro escolhido não é o do Histórico (outro ano), a chave leva o quadro.
  const chave = proj ? (quadro && quadro !== proj.quadroId ? `${proj.itemId}b${quadro}` : proj.itemId) : '';
  const [carregando, setCarregando] = useState(false);
  const [form, setForm] = useState<Formulario>(formularioVazio());
  const [aba, setAba] = useState<Aba>('formulario');
  const [salvoEm, setSalvoEm] = useState('');
  const pronto = useRef(false);

  const [copia, setCopia] = useState<{ catalogoEm: string | null; atualizando: boolean; erro: { msg: string } | null } | null>(null);
  const [tela, setTela] = useState<'projeto' | 'catalogo'>('projeto');
  async function carregarBase() {
    setErro('');
    try {
      const [c, p, e] = await Promise.all([CatalogoIndicadores() as Promise<Catalogo>, ProjetosIndicadores() as Promise<ProjetoLista[]>, EstadoCopiaIndicadores() as Promise<any>]);
      setCat(c); setProjetos(p); setCopia(e);
    } catch (e) { setErro((e as Error).message); }
  }
  useEffect(() => { void carregarBase(); }, []);
  // Recarregar: a atualização roda no servidor; a tela continua usável e troca os dados quando ela termina.
  async function recarregar() {
    try {
      await AtualizarCopiaIndicadores();
      setCopia((c) => ({ catalogoEm: c?.catalogoEm ?? null, erro: null, atualizando: true }));
      for (let i = 0; i < 60; i++) {
        await new Promise((r) => setTimeout(r, 3000));
        const e = (await EstadoCopiaIndicadores()) as any;
        if (!e.atualizando) { setCopia(e); if (e.erro) setErro(`Atualização do catálogo: ${e.erro.msg}`); await carregarBase(); return; }
      }
    } catch (e) { setErro((e as Error).message); }
  }

  async function abrirProjeto(p: ProjetoLista, alvo?: string) {
    const qid = alvo ?? p.quadroId;
    if (p.itemId !== proj?.itemId) setOpcoes(null);
    setProj(p); setQuadro(qid); setDados(null); setCarregando(true); setErro(''); pronto.current = false;
    try {
      const k = qid !== p.quadroId ? `${p.itemId}b${qid}` : p.itemId;
      const d = (await ProjetoIndicadores({ data: { itemId: k, quadroId: qid, codigo: p.codigo || undefined } })) as DadosProjeto;
      setDados(d); setOpcoes({ quadros: d.quadros ?? [], area: d.area ?? null });
      const r = d.rascunho?.dados as Formulario | undefined;
      setForm(r && typeof r === 'object' ? { ...formularioVazio(), ...r } : formularioVazio());
      setSalvoEm(d.rascunho?.em ?? '');
      setAba(r?.objetivos?.length ? 'arvore' : d.atuais.length ? 'diagnostico' : 'formulario');
      setTimeout(() => { pronto.current = true; }, 0);
    } catch (e) { setErro((e as Error).message); }
    setCarregando(false);
  }

  // Rascunho do formulário salvo no servidor (1,5 s depois da última mudança).
  useEffect(() => {
    if (!proj || !pronto.current) return;
    const t = setTimeout(async () => {
      try { const r = (await SalvarFormularioIndicadores({ data: { itemId: chave, dados: form as unknown as Record<string, unknown> } })) as { em: string }; setSalvoEm(r.em); } catch { /* tenta de novo na próxima mudança */ }
    }, 1500);
    return () => clearTimeout(t);
  }, [form, proj, chave]);

  const arvore = useMemo(() => (cat && dados ? montarArvore(cat, form, dados.atuais) : []), [cat, form, dados]);
  const avisos = useMemo(() => (cat ? validarArvore(cat, form, arvore) : []), [cat, form, arvore]);
  const aCriar = useMemo(() => arvore.reduce((t, o) => t + o.krs.reduce((u, k) => u + [k, ...k.kpis].filter((x) => x.incluido && !x.existente).length, 0), 0), [arvore]);

  return (
    <div className={`ci ${escuro ? 'escuro' : ''}`}>
      <style>{CSS}</style>
      <div className="ci-wrap">
        <div className="ci-top">
          <div>
            <h1 className="ci-h1"><Marca />Motor de Indicadores</h1>
            <p className="ci-sub">Do formulário do gerente à árvore de objetivos, KRs e KPIs no quadro do projeto, seguindo os mapas estratégicos dos eixos.</p>
          </div>
          <div className="ci-acoes">
            {copia && <span className="ci-mut" style={{ marginRight: 6 }} title="Cópia do catálogo e da lista de projetos; atualiza sozinha a cada 24 h">{copia.atualizando ? 'Atualizando…' : copia.catalogoEm ? `Catálogo de ${quando(copia.catalogoEm)}` : ''}</span>}
            <button className="ci-ic" title="Atualizar catálogo e projetos agora" aria-label="Atualizar catálogo e projetos" onClick={() => void recarregar()} disabled={copia?.atualizando}><RotateCw size={16} className={copia?.atualizando ? 'ci-gira' : ''} /></button>
            {cat && <button className={`ci-btn2 ${tela === 'catalogo' ? 'on' : ''}`} onClick={() => setTela(tela === 'catalogo' ? 'projeto' : 'catalogo')}><Database size={15} /> {tela === 'catalogo' ? 'Voltar ao projeto' : 'Catálogo'}</button>}
            <button className="ci-ic" title="Alternar tema" aria-label="Alternar tema" onClick={alternar}>{escuro ? <Sun size={16} /> : <Moon size={16} />}</button>
          </div>
        </div>
        {erro && <div className="ci-aviso erro"><AlertTriangle size={16} /> {erro}</div>}
        {!cat && !erro && <div className="ci-aviso">Carregando catálogo…</div>}
        {cat?.vazio && <CargaInicial cat={cat} aoTerminar={() => void recarregar()} />}
        {cat && !cat.vazio && tela === 'catalogo' && <AtualizarCatalogo cat={cat} aoAplicar={() => void recarregar()} />}
        {cat && !cat.vazio && tela === 'projeto' && (
          <div className="ci-grid">
            <aside className="ci-rail">
              <SeletorProjeto projetos={projetos} atual={proj} escolher={(p) => void abrirProjeto(p)} />
              {proj && (
                <div className="ci-destino">
                  {opcoes && opcoes.quadros.length > 1 && (
                    <div className="ci-anos" role="radiogroup" aria-label="Quadro do projeto">
                      <b>Este projeto tem {opcoes.quadros.length} quadros. Escolha o ano:</b>
                      {opcoes.quadros.map((q) => (
                        <button key={q.id} role="radio" aria-checked={quadro === q.id} className={`ci-ano ${quadro === q.id ? 'on' : ''}`} disabled={carregando} onClick={() => { if (quadro !== q.id) void abrirProjeto(proj, q.id); }}>
                          <i>{quadro === q.id ? <Check size={13} /> : null}</i>
                          <div>{q.pasta && <small>{q.pasta}</small>}{q.nome}{q.id === proj.quadroId && <small>Quadro do Histórico</small>}</div>
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="ci-irs">
                    <a className="ci-btn2" href={dados?.estrutura.url ?? opcoes?.quadros.find((q) => q.id === quadro)?.url ?? `https://fgvdgpe-projetos.monday.com/boards/${quadro}`} target="_blank" rel="noreferrer"><Table2 size={15} /> Ir ao quadro</a>
                    {opcoes?.area && <a className="ci-btn2" href={opcoes.area.url} target="_blank" rel="noreferrer" title={opcoes.area.nome}><LayoutGrid size={15} /> Ir à área de trabalho</a>}
                  </div>
                </div>
              )}
              {proj && dados && (
                <>
                  <nav className="ci-steps" aria-label="Etapas">
                    {([
                      ['formulario', 'Formulário', form.eixo ? `${nomeEixo(cat, form)} · ${form.objetivos.length} objetivo(s)` : 'Eixo e objetivos do projeto'],
                      ['arvore', 'Árvore sugerida', form.objetivos.length ? `${aCriar} indicador(es) para criar` : 'Depois do formulário'],
                      ['diagnostico', 'Diagnóstico', `${dados.atuais.length} indicador(es) no quadro`],
                    ] as [Aba, string, string][]).map(([k, t, d], n) => (
                      <button key={k} className={`ci-step ${aba === k ? 'on' : ''} ${k === 'formulario' && form.objetivos.length ? 'feito' : ''}`} aria-current={aba === k ? 'step' : undefined} onClick={() => setAba(k)}>
                        <i>{n + 1}</i><div><b>{t}</b><span>{d}</span></div>
                      </button>
                    ))}
                  </nav>
                  <div id="ci-acao" />
                  <div className="ci-meta">
                    {salvoEm ? `Rascunho salvo ${quando(salvoEm)}` : 'Rascunho ainda não salvo'}
                  </div>
                </>
              )}
            </aside>
            <main className="ci-main">
              {!proj && <div className="ci-vazio"><b>Escolha um projeto</b>A lista mostra primeiro os seus projetos do Histórico. Para testar numa duplicata, cole o link do quadro no fim da lista.</div>}
              {carregando && <div className="ci-aviso">Lendo o quadro do projeto…</div>}
              {proj && dados && (
                <>
                  {!dados.estrutura.grupoId && <div className="ci-aviso erro"><AlertTriangle size={16} /> O quadro "{dados.estrutura.nome}" não tem grupo de indicadores. Crie um grupo chamado Indicador para o motor gravar.</div>}
                  {aba === 'formulario' && <><PainelIA cat={cat} chave={chave} form={form} setForm={setForm} /><FormularioProjeto cat={cat} form={form} setForm={setForm} avancar={() => setAba('arvore')} /></>}
                  {aba === 'arvore' && <Arvore cat={cat} form={form} setForm={setForm} arvore={arvore} avisos={avisos} dados={dados} projeto={{ ...proj, itemId: chave, quadroId: quadro }} recarregar={() => abrirProjeto(proj, quadro)} />}
                  {aba === 'diagnostico' && <DiagnosticoProjeto cat={cat} dados={dados} form={form} />}
                </>
              )}
            </main>
          </div>
        )}
      </div>
    </div>
  );
}

function SeletorProjeto({ projetos, atual, escolher }: { projetos: ProjetoLista[]; atual: ProjetoLista | null; escolher: (p: ProjetoLista) => void }) {
  const [aberto, setAberto] = useState(!atual);
  const [q, setQ] = useState('');
  const [todos, setTodos] = useState(false);
  const [avulsos, setAvulsos] = useState<ProjetoLista[]>(() => { try { return JSON.parse(localStorage.getItem('ci-avulsos') ?? '[]'); } catch { return []; } });
  const [link, setLink] = useState('');
  const [erroLink, setErroLink] = useState('');
  async function usarLink() {
    setErroLink('');
    try {
      const p = (await QuadroAvulsoIndicadores({ data: { link } })) as ProjetoLista;
      const novos = [p, ...avulsos.filter((x) => x.quadroId !== p.quadroId)].slice(0, 10);
      setAvulsos(novos); try { localStorage.setItem('ci-avulsos', JSON.stringify(novos)); } catch { /* */ }
      setLink(''); setAberto(false); escolher(p);
    } catch (e) { setErroLink((e as Error).message); }
  }
  const caixa = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => { if (caixa.current && !caixa.current.contains(e.target as Node)) setAberto(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setAberto(false); };
    document.addEventListener('mousedown', fora); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', fora); document.removeEventListener('keydown', esc); };
  }, [aberto]);
  const meus = projetos.filter((p) => p.meu);
  const base = [...avulsos, ...(todos || !meus.length ? projetos : meus)];
  const lista = base.filter((p) => !q || normq(`${p.nome} ${p.gerentes.join(' ')} ${p.status}`).includes(normq(q))).slice(0, 200);
  return (
    <div className="ci-proj" ref={caixa}>
      <button className="ci-sel" aria-expanded={aberto} onClick={() => setAberto((x) => !x)}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <b>{atual ? atual.nome : 'Escolha o projeto'}</b>
          <span>{atual ? `${atual.status || 'sem status'} · ${atual.gerentes.join(', ') || 'sem gerente no Histórico'}` : `${projetos.length} projetos no Histórico${meus.length ? `, ${meus.length} seus` : ''}`}</span>
        </div>
        <ChevronDown size={18} />
      </button>
      {aberto && (
        <div className="ci-pop">
          <div className="ci-busca"><Search size={16} /><input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar projeto, código, gerente ou status" />
            {meus.length > 0 && <button className="ci-mut" onClick={() => setTodos((x) => !x)} style={{ textDecoration: 'underline' }}>{todos ? 'Só os meus' : 'Ver todos'}</button>}
          </div>
          <div className="ci-lista">
            {lista.map((p) => (
              <button key={p.itemId} className={`ci-op ${atual?.itemId === p.itemId ? 'on' : ''}`} onClick={() => { setAberto(false); escolher(p); }}>
                {p.nome}<small>{p.avulso ? 'Quadro avulso (fora do Histórico)' : `${p.status || 'sem status'} · ${p.gerentes.join(', ') || 'sem gerente'}`}</small>
              </button>
            ))}
            {!lista.length && <div className="ci-op ci-mut">Nenhum projeto encontrado.</div>}
          </div>
          <div className="ci-busca" style={{ borderTop: '1px solid var(--line)', borderBottom: 0 }}>
            <Link2 size={16} /><input value={link} onChange={(e) => setLink(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && link.trim()) void usarLink(); }} placeholder="Outro quadro (ex.: duplicata para teste): cole o link e Enter" />
          </div>
          {erroLink && <div className="ci-op" style={{ color: 'var(--err)' }}>{erroLink}</div>}
        </div>
      )}
    </div>
  );
}

function FormularioProjeto({ cat, form, setForm, avancar }: { cat: Catalogo; form: Formulario; setForm: (f: Formulario) => void; avancar: () => void }) {
  const objs = cat.objetivos.filter((o) => o.eixo === form.eixo);
  const escolhido = (c: string) => form.objetivos.find((o) => o.codigo === c);
  const alternarObj = (c: string) => {
    const o = cat.objetivos.find((x) => x.codigo === c)!;
    setForm({ ...form, objetivos: escolhido(c) ? form.objetivos.filter((x) => x.codigo !== c) : [...form.objetivos, { codigo: c, texto: o.modelo || o.texto }] });
  };
  const eixo = cat.eixos.find((e) => e.codigo === form.eixo);
  const pedeModalidade = precisaModalidade(cat, form.objetivos.map((o) => o.codigo));
  return (
    <div className="ci-card">
      <span className="ci-lbl">Eixo do projeto</span>
      <div className="ci-chips">
        {cat.eixos.flatMap((e) => (e.codigo === 'GEGP' ? [{ e, sub: 'Gestão Estratégica' }, { e, sub: 'Gestão Pública' }] : [{ e, sub: '' }])).map(({ e, sub }) => {
          const on = form.eixo === e.codigo && (!sub || (form.subEixo || 'Gestão Estratégica') === sub);
          return <button key={e.codigo + sub} className={`ci-chip ${on ? 'on' : ''}`} onClick={() => setForm({ ...form, eixo: e.codigo, subEixo: sub || undefined, objetivos: form.eixo === e.codigo ? form.objetivos : [] })}>{sub || e.nome}</button>;
        })}
      </div>
      {eixo?.texto && <p className="ci-mut" style={{ marginTop: 10, lineHeight: 1.45 }}>Objetivo geral do eixo: {eixo.texto}</p>}
      {form.eixo && (
        <>
          <span className="ci-lbl">Objetivos que o projeto adota (de 1 a {cat.parametros.maxObjetivos}, conforme o TR)</span>
          {objs.map((o) => {
            const e = escolhido(o.codigo);
            return (
              <div key={o.codigo}>
                <button className={`ci-obj ${e ? 'on' : ''}`} onClick={() => alternarObj(o.codigo)}>
                  <Caixa on={!!e} />
                  <div><b>{nomeObjetivo(o)}</b>{o.tipologia && <span className="ci-tag" style={{ marginLeft: 8 }}>{o.tipologia}</span>}<p>{o.texto || 'Sem texto no quadro Regras.'}</p></div>
                </button>
                {e && (
                  <div style={{ padding: '8px 0 4px 34px' }}>
                    <span className="ci-mut">Texto do objetivo no projeto {o.modelo ? '(modelo editável: troque o que está entre colchetes)' : ''}</span>
                    <textarea className="ci-ta" value={e.texto} onChange={(ev) => setForm({ ...form, objetivos: form.objetivos.map((x) => (x.codigo === o.codigo ? { ...x, texto: ev.target.value } : x)) })} />
                  </div>
                )}
              </div>
            );
          })}
          {form.objetivos.length > cat.parametros.maxObjetivos && <div className="ci-aviso"><AlertTriangle size={16} /> O Manual recomenda até {cat.parametros.maxObjetivos} objetivos por projeto.</div>}
        </>
      )}
      {pedeModalidade && (
        <>
          <span className="ci-lbl">Modalidade da formação</span>
          <div className="ci-chips">
            {(['Presencial', 'EaD'] as const).map((m) => <button key={m} className={`ci-chip ${temModalidade(form.modalidade, m) ? 'on' : ''}`} onClick={() => setForm({ ...form, modalidade: alternarModalidade(form.modalidade, m) })}>{m}</button>)}
          </div>
          <p className="ci-mut" style={{ marginTop: 8 }}>Pode marcar as duas.</p>
          <p className="ci-mut" style={{ marginTop: 8 }}>Define os indicadores de AVA e fórum (EaD) e de visitas e logística (presencial).</p>
        </>
      )}
      <span className="ci-lbl">Temporalidade das medições (para indicadores sem temporalidade na Base)</span>
      <div className="ci-chips">
        {TEMPOS.filter(Boolean).map((t) => <button key={t} className={`ci-chip ${form.temporalidade === t ? 'on' : ''}`} onClick={() => setForm({ ...form, temporalidade: t })}>{t}</button>)}
      </div>
      <span className="ci-lbl">Início e meses de execução do projeto</span>
      <input className="ci-in" type="date" style={{ width: 170, maxWidth: '100%', height: 38, margin: '0 8px 6px 0' }} value={form.inicio} onChange={(e) => setForm({ ...form, inicio: e.target.value })} title="Início da execução" />
      <input className="ci-in" style={{ width: 160, maxWidth: '100%', height: 38 }} inputMode="numeric" value={form.meses} onChange={(e) => setForm({ ...form, meses: e.target.value.replace(/\D/g, '') })} placeholder="ex.: 12" />
      <p className="ci-mut" style={{ marginTop: 6 }}>Usados para a Quantidade de Medições (meses divididos pela temporalidade) e para os prazos das medições, a cada período a partir do início.</p>
      <span className="ci-lbl">Observações para o Monitoramento</span>
      <textarea className="ci-ta" value={form.observacoes} onChange={(e) => setForm({ ...form, observacoes: e.target.value })} placeholder="Público, metas pactuadas no TR, particularidades do projeto" />
      <div style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end' }}>
        <button className="ci-btn" disabled={!form.objetivos.length} onClick={avancar}>Ver árvore sugerida</button>
      </div>
    </div>
  );
}

function Arvore({ cat, form, setForm, arvore, avisos, dados, projeto, recarregar }: { cat: Catalogo; form: Formulario; setForm: (f: Formulario) => void; arvore: ObjetivoArvore[]; avisos: ReturnType<typeof validarArvore>; dados: DadosProjeto; projeto: ProjetoLista; recarregar: () => void }) {
  const [criando, setCriando] = useState<{ feito: number; total: number } | null>(null);
  const [resultado, setResultado] = useState<{ ok: number; erros: string[] } | null>(null);
  // Em tela larga o resumo e o botão de criar ficam na coluna da esquerda; em tela estreita, fixos no rodapé.
  const [alvo, setAlvo] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1001px)');
    const f = () => setAlvo(mq.matches ? document.getElementById('ci-acao') : null);
    f(); mq.addEventListener('change', f);
    return () => mq.removeEventListener('change', f);
  }, []);
  const ajustar = (codigo: string, a: Ajuste) => setForm({ ...form, ajustes: { ...form.ajustes, [codigo]: { ...form.ajustes[codigo], ...a } } });
  const lista = paraCriar(arvore);
  const bloqueio = avisos.some((a) => a.nivel === 'erro') || !dados.estrutura.grupoId;

  async function criar() {
    const est = dados.estrutura;
    if (!est.grupoId) return;
    setCriando({ feito: 0, total: lista.length }); setResultado(null);
    const idsKR = new Map<string, string>();
    for (const o of arvore) for (const k of o.krs) if (k.existente) idsKR.set(k.ind.codigo, k.existente.id);
    const criados: { codigo: string; nome: string; id: string }[] = [], erros: string[] = [];
    const C = est.colunas;
    const valor = (col: { id: string; tipo: string } | undefined, v: string, out: Record<string, unknown>) => {
      if (!col || !v) return;
      if (col.tipo === 'status') out[col.id] = { label: v };
      else if (col.tipo === 'dropdown') out[col.id] = { labels: [v] };
      else if (col.tipo === 'long_text') out[col.id] = { text: v };
      else if (col.tipo === 'numbers') out[col.id] = v;
      else out[col.id] = v;
    };
    let n = 0;
    for (const { o, no, kr } of lista) {
      const cv: Record<string, unknown> = {};
      valor(C.tipo, no.ind.bloco === 'KR' ? 'KR - Resultado Chave' : 'KPI - Resultado de Processo', cv);
      valor(C.objetivo, o.texto.trim(), cv);
      valor(C.unidade, no.ind.unidade, cv);
      const meta = no.meta.trim().replace(',', '.');
      if (meta && Number.isFinite(Number(meta))) valor(C.meta, meta, cv);
      valor(C.temporalidade, no.temporalidade, cv);
      valor(C.polaridade, no.ind.polaridade, cv);
      valor(C.formula, no.formula, cv);
      valor(C.descricao, no.descricao.trim(), cv);
      valor(C.coleta, no.coleta, cv);
      if (no.qtd != null) valor(C.qtd, String(no.qtd), cv);
      if (kr && C.kr) { const id = idsKR.get(kr.ind.codigo); if (id) cv[C.kr.id] = { item_ids: [Number(id)] }; }
      try {
        const d = await mApi('mutation ($b: ID!, $g: String!, $n: String!, $v: JSON!) { create_item(board_id: $b, group_id: $g, item_name: $n, column_values: $v, create_labels_if_missing: true) { id } }',
          { b: est.quadroId, g: est.grupoId, n: no.nome.slice(0, 255), v: JSON.stringify(cv) });
        const id = String(d?.create_item?.id ?? '');
        if (no.ind.bloco === 'KR') idsKR.set(no.ind.codigo, id);
        criados.push({ codigo: no.ind.codigo, nome: no.nome, id });
        // Medições do indicador, com prazo, no grupo de medição
        const M = est.medicao.colunas;
        if (est.medicao.grupoId && id) {
          for (const [k, prazo] of no.prazos.filter(Boolean).entries()) {
            const mv: Record<string, unknown> = {};
            if (M.prazo) mv[M.prazo.id] = { date: prazo };
            if (M.periodo) mv[M.periodo.id] = { from: prazo, to: prazo };
            if (M.status) mv[M.status.id] = { label: 'Não Iniciado' };
            if (M.vinculado) mv[M.vinculado.id] = { item_ids: [Number(id)] };
            if (M.meta && meta && Number.isFinite(Number(meta))) mv[M.meta.id] = meta;
            try {
              await mApi('mutation ($b: ID!, $g: String!, $n: String!, $v: JSON!) { create_item(board_id: $b, group_id: $g, item_name: $n, column_values: $v, create_labels_if_missing: true) { id } }',
                { b: est.quadroId, g: est.medicao.grupoId, n: `Medição ${k + 1}`, v: JSON.stringify(mv) });
            } catch (e) { erros.push(`${no.ind.codigo} medição ${k + 1}: ${(e as Error).message}`); }
          }
        }
      } catch (e) { erros.push(`${no.ind.codigo} ${no.nome}: ${(e as Error).message}`); }
      setCriando({ feito: ++n, total: lista.length });
    }
    await RegistrarCriacaoIndicadores({ data: { itemId: projeto.itemId, quadroId: est.quadroId, criados, erros } }).catch(() => null);
    setCriando(null); setResultado({ ok: criados.length, erros });
    if (criados.length) recarregar();
  }

  if (!form.objetivos.length) return <div className="ci-aviso"><Info size={16} /> Preencha o formulário (eixo e objetivos) para o motor montar a árvore.</div>;
  return (
    <>
      {avisos.map((a, i) => <div key={i} className={`ci-aviso ${a.nivel === 'erro' ? 'erro' : ''}`}>{a.nivel === 'info' ? <Info size={16} /> : <AlertTriangle size={16} />} {a.texto}</div>)}
      {arvore.map((o) => (
        <div key={o.obj.codigo} className="ci-ob">
          <h3>{nomeObjetivo(o.obj)}</h3>
          <p>{o.texto}</p>
          {o.krs.map((k) => (
            <div key={k.ind.codigo} className="ci-krg">
              <Linha no={k} kr ajustar={ajustar} />
              {k.kpis.length > 0 && <div className="ci-kpig">{k.kpis.map((x) => <Linha key={x.ind.codigo} no={x} ajustar={ajustar} />)}</div>}
            </div>
          ))}
        </div>
      ))}
      {resultado && <div className={`ci-aviso ${resultado.erros.length ? 'erro' : ''}`}>{resultado.erros.length ? <AlertTriangle size={16} /> : <Check size={16} />} <div>{resultado.ok} indicador(es) criados no grupo {dados.estrutura.grupoNome}.{resultado.erros.map((e, i) => <div key={i}>{e}</div>)}</div></div>}
      {(() => {
        const res = (
        <div className="ci-res">
          <div><b>{lista.length} indicador(es) para criar</b><br /><span>{lista.filter((x) => x.no.ind.bloco === 'KR').length} KRs e {lista.filter((x) => x.no.ind.bloco === 'KPI').length} KPIs no grupo {dados.estrutura.grupoNome || 'Indicador'}, com {lista.reduce((t, x) => t + x.no.prazos.filter(Boolean).length, 0)} medições em {dados.estrutura.medicao.grupoNome || 'grupo de medição não encontrado'} · os que o quadro já tem ficam de fora</span></div>
          <button className="ci-btn" disabled={bloqueio || !lista.length || !!criando} onClick={() => void criar()}>
            <Plus size={16} /> {criando ? `Criando ${criando.feito} de ${criando.total}…` : 'Criar no quadro do projeto'}
          </button>
        </div>
        );
        return alvo ? createPortal(<div className="ci-res lado">{res.props.children}</div>, alvo) : res;
      })()}
    </>
  );
}

function Linha({ no, kr, ajustar }: { no: NoArvore; kr?: boolean; ajustar: (c: string, a: Ajuste) => void }) {
  const [aberto, setAberto] = useState(false);
  const i = no.ind;
  return (
    <>
      <div className={`ci-row ${kr ? 'kr' : 'kpi'} ${no.incluido ? '' : 'off'}`}>
        <button onClick={() => ajustar(i.codigo, { incluir: !no.incluido })} disabled={!!no.existente} title={no.existente ? 'Já existe no quadro' : 'Incluir'}><Caixa on={no.incluido} /></button>
        <span className={`ci-tag ${kr ? 'kr' : 'kpi'}`}>{i.codigo}</span>
        <button className="ci-nm" style={{ textAlign: 'left' }} onClick={() => setAberto((x) => !x)} title="Clique para ver e editar descrição, forma de coleta e fórmula">
          {no.nome} <ChevronDown size={13} style={{ verticalAlign: 'middle', opacity: 0.6, transform: aberto ? 'rotate(180deg)' : undefined }} />
          <small>{[i.unidade, i.polaridade, no.coleta, no.prazos.length ? `medições em ${no.prazos.map((d) => d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(2, 4)).join(', ')}` : no.qtd != null ? `${no.qtd} medição(ões), sem prazo` : '', i.modalidade !== 'Ambos' ? i.modalidade : '', no.motivo, no.existente ? `no quadro: ${no.existente.nome}` : '', i.metaTexto ? `meta na base: ${i.metaTexto}` : ''].filter(Boolean).join(' · ')}</small>
        </button>
        <input className="ci-in" value={no.meta} placeholder="meta" onChange={(e) => ajustar(i.codigo, { meta: e.target.value })} title="Meta numérica" />
        <select className="ci-in ci-tp" value={no.temporalidade} onChange={(e) => ajustar(i.codigo, { temporalidade: e.target.value })} title="Temporalidade">
          {TEMPOS.map((t) => <option key={t} value={t}>{t || 'temporalidade'}</option>)}
        </select>
      </div>
      {aberto && (
        <div style={{ padding: '4px 12px 10px 66px' }}>
          <span className="ci-mut">Nome do indicador</span>
          <input className="ci-in" style={{ marginBottom: 8 }} value={no.nome} onChange={(e) => ajustar(i.codigo, { nome: e.target.value })} />
          <span className="ci-mut">Descrição do KR/KPI</span>
          <textarea className="ci-ta" style={{ minHeight: 48, marginBottom: 8 }} value={no.descricao} onChange={(e) => ajustar(i.codigo, { descricao: e.target.value })} />
          <span className="ci-mut">Forma de coleta</span>
          <select className="ci-in" style={{ marginBottom: 8 }} value={no.coleta} onChange={(e) => ajustar(i.codigo, { coleta: e.target.value })}>{COLETAS.map((c) => <option key={c}>{c}</option>)}</select>
          <span className="ci-mut">Prazos das medições</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, margin: '4px 0 8px', alignItems: 'center' }}>
            {no.prazos.map((d, k) => (
              <span key={k} style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
                <input className="ci-in" type="date" style={{ width: 150 }} value={d} onChange={(e) => ajustar(i.codigo, { prazos: no.prazos.map((x, j) => (j === k ? e.target.value : x)) })} />
                <button className="ci-mut" title="Tirar esta medição" onClick={() => ajustar(i.codigo, { prazos: no.prazos.filter((_, j) => j !== k) })}><X size={13} /></button>
              </span>
            ))}
            <button className="ci-mut" style={{ textDecoration: 'underline' }} onClick={() => ajustar(i.codigo, { prazos: [...no.prazos, no.prazos[no.prazos.length - 1] ?? ''] })}>+ medição</button>
          </div>
          <span className="ci-mut">Fórmula de cálculo</span>
          <textarea className="ci-ta" style={{ minHeight: 48 }} value={no.formula} onChange={(e) => ajustar(i.codigo, { formula: e.target.value })} placeholder="(Nº de ... / Nº total de ...) x 100" />
          {i.orientacoes && <p className="ci-mut" style={{ lineHeight: 1.45 }}>Orientações e origem: {i.orientacoes}</p>}
        </div>
      )}
    </>
  );
}

function DiagnosticoProjeto({ cat, dados, form }: { cat: Catalogo; dados: DadosProjeto; form: Formulario }) {
  const d = useMemo(() => diagnosticar(cat, dados.atuais, !!dados.estrutura.colunas.kr, form.objetivos.map((o) => o.codigo), form.eixo, dados.medicoes), [cat, dados, form.objetivos, form.eixo]);
  const comAlerta = d.linhas.filter((l) => l.alertas.some((a) => a !== 'Fora do catálogo')).length;
  const fora = d.linhas.filter((l) => !l.equivalente).length;
  const nomes = new Map(dados.atuais.map((a) => [a.id, a.nome]));
  return (
    <>
      <div className="ci-kpis">
        <div className="ci-kpi"><b>{d.linhas.length}</b><span>indicadores no quadro</span></div>
        <div className="ci-kpi"><b style={{ color: comAlerta ? 'var(--err)' : undefined }}>{comAlerta}</b><span>com alerta</span></div>
        <div className="ci-kpi"><b>{d.linhas.length - fora}</b><span>com equivalente no catálogo</span></div>
        <div className="ci-kpi"><b>{d.faltando.length}</b><span>KRs dos objetivos escolhidos que faltam</span></div>
      </div>
      {d.gerais.map((a, i) => <div key={i} className="ci-aviso">{a.nivel === 'info' ? <Info size={16} /> : <AlertTriangle size={16} />} {a.texto}</div>)}
      {d.faltando.length > 0 && <div className="ci-aviso"><AlertTriangle size={16} /> <div>KRs do catálogo ainda sem equivalente no quadro: {d.faltando.map((f) => `${f.codigo} ${f.nome}`).join('; ')}.</div></div>}
      {d.linhas.length > 0 && (
        <table className="ci-tb">
          <thead><tr><th>Indicador</th><th>Meta</th><th>Alertas</th><th>Catálogo</th><th></th></tr></thead>
          <tbody>
            {d.linhas.map((l) => (
              <tr key={l.item.id}>
                <td style={{ maxWidth: 380 }}>
                  <span className={`ci-tag ${l.ehKR ? 'kr' : 'kpi'}`}>{l.ehKR ? 'KR' : /^kpi/i.test(l.item.tipo) ? 'KPI' : '?'}</span> {l.item.nome}
                  {!l.ehKR && l.item.krIds.length > 0 && <div className="ci-mut" style={{ marginTop: 4 }}>KR: {l.item.krIds.map((i) => nomes.get(i) ?? i).join(', ')}</div>}
                  {l.ehKR && <div className="ci-mut" style={{ marginTop: 4 }}>{l.kpis} KPI(s) vinculados</div>}
                </td>
                <td>{l.item.meta ?? '—'} <span className="ci-mut">{l.item.unidade}</span></td>
                <td>{l.alertas.length ? l.alertas.map((a) => <span key={a} className={`ci-al ${a === 'Fora do catálogo' || a.startsWith('No catálogo') ? 'leve' : ''}`}>{a}</span>) : <span className="ci-ok">Sem alertas</span>}</td>
                <td style={{ maxWidth: 260 }}>{l.equivalente ? <><span className={`ci-tag ${l.equivalente.ind.bloco === 'KR' ? 'kr' : 'kpi'}`}>{l.equivalente.ind.codigo}</span> <span className="ci-mut">{l.equivalente.ind.nome}</span></> : <span className="ci-mut">—</span>}</td>
                <td><a href={l.item.url} target="_blank" rel="noreferrer" className="ci-mut" title="Abrir o item"><ArrowUpRight size={16} /></a></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

// Carga inicial dos quadros Base de Indicadores e Regras a partir dos mapas estratégicos (dez/2026). Só aparece com os quadros vazios.
function CargaInicial({ cat, aoTerminar }: { cat: Catalogo; aoTerminar: () => void }) {
  const [prog, setProg] = useState<{ feito: number; total: number } | null>(null);
  const [erro, setErro] = useState('');
  async function carregar() {
    setErro('');
    try {
      const ini = (await import('./lib/catalogoInicial.json')).default as any;
      const grupos = async (b: string) => ((await mApi('query ($b: [ID!]) { boards(ids: $b) { groups { id title } } }', { b: [b] }))?.boards?.[0]?.groups ?? []) as { id: string; title: string }[];
      const gb = await grupos(cat.quadros.base), gr = await grupos(cat.quadros.regras);
      const g = (l: { id: string; title: string }[], ini: string) => l.find((x) => normq(x.title).startsWith(normq(ini)))?.id;
      const tarefas: { b: string; g: string; n: string; v: Record<string, unknown> }[] = [];
      for (const e of ini.eixos) tarefas.push({ b: cat.quadros.regras, g: g(gr, 'Eixos')!, n: e.nome, v: { codigo: e.codigo, eixo: { label: e.codigo }, texto: { text: e.texto }, ativo: { label: 'Sim' }, ordem: String(e.ordem) } });
      for (const o of ini.objetivos) tarefas.push({ b: cat.quadros.regras, g: g(gr, 'Objetivos')!, n: o.nome, v: { codigo: o.codigo, eixo: { label: o.eixo }, texto: { text: o.texto }, ...(o.modelo ? { modelo: { text: o.modelo } } : {}), ...(o.tipologia ? { tipologia: o.tipologia } : {}), ativo: { label: 'Sim' }, ordem: String(o.ordem) } });
      for (const p of ini.parametros) tarefas.push({ b: cat.quadros.regras, g: g(gr, 'Par')!, n: p.nome, v: { valor: String(p.valor), ativo: { label: 'Sim' } } });
      for (const i of ini.indicadores) {
        const v: Record<string, unknown> = { codigo: i.codigo, eixo: { label: i.eixo }, objetivo: i.objetivo, bloco: { label: i.bloco }, unidade: { label: i.unidade }, polaridade: { label: i.polaridade }, modalidade: { label: i.modalidade }, ativo: { label: 'Sim' }, ordem: String(i.ordem) };
        if (i.pai) v.kr_vinculado = i.pai;
        if (i.metaNum != null) v.meta = String(i.metaNum);
        if (i.metaTexto) v.meta_texto = String(i.metaTexto).slice(0, 250);
        if (i.situacao) v.situacao = String(i.situacao).slice(0, 200);
        if (i.orientacao) v.orientacoes = { text: i.orientacao };
        tarefas.push({ b: cat.quadros.base, g: g(gb, i.eixo)!, n: i.nome, v });
      }
      if (tarefas.some((t) => !t.g)) throw new Error('Grupos esperados não encontrados nos quadros Base de Indicadores e Regras.');
      setProg({ feito: 0, total: tarefas.length });
      for (let k = 0; k < tarefas.length; k += 10) {
        const lote = tarefas.slice(k, k + 10);
        const defs = lote.map((_, j) => `$b${j}: ID!, $g${j}: String!, $n${j}: String!, $v${j}: JSON!`).join(', ');
        const corpo = lote.map((_, j) => `i${j}: create_item(board_id: $b${j}, group_id: $g${j}, item_name: $n${j}, column_values: $v${j}) { id }`).join('\n');
        const vars: Record<string, unknown> = {};
        lote.forEach((t, j) => { vars[`b${j}`] = t.b; vars[`g${j}`] = t.g; vars[`n${j}`] = t.n.slice(0, 255); vars[`v${j}`] = JSON.stringify(t.v); });
        await mApi(`mutation (${defs}) {\n${corpo}\n}`, vars);
        setProg({ feito: Math.min(k + 10, tarefas.length), total: tarefas.length });
      }
      aoTerminar();
    } catch (e) { setErro((e as Error).message); }
  }
  return (
    <div className="ci-card">
      <b>Os quadros Base de Indicadores e Regras estão vazios.</b>
      <p className="ci-mut" style={{ lineHeight: 1.45 }}>A carga inicial traz os mapas estratégicos de dez/2026 (Formação Continuada V3, EPT V2, Alfabetização V3, Gestão Estratégica e Pública V2 e EJA V2): 5 eixos, 27 objetivos, 171 indicadores e os parâmetros do Manual (até 3 objetivos por projeto, de 1 a 3 KPIs por KR). Depois disso, as revisões são feitas direto nos quadros.</p>
      {erro && <div className="ci-aviso erro"><AlertTriangle size={16} /> {erro}</div>}
      <button className="ci-btn" style={{ marginTop: 12 }} disabled={!!prog} onClick={() => void carregar()}>{prog ? `Carregando ${prog.feito} de ${prog.total}…` : 'Fazer a carga inicial'}</button>
    </div>
  );
}

// ---------- preenchimento por IA a partir dos documentos ----------
type DocIA = { chave: string; nome: string; tipo: string; estado: 'lendo' | 'ok' | 'erro'; texto: string; erro?: string };
type ExecIA = { status: 'rodando' | 'concluido' | 'erro'; modelo: string; inicio: string; fim?: string; documentos: { nome: string }[]; resultado?: ResultadoIA; erro?: string; tokensEntrada?: number; custo?: number | null; aplicado?: boolean } | null;

function PainelIA({ cat, chave, form, setForm }: { cat: Catalogo; chave: string; form: Formulario; setForm: (f: Formulario) => void }) {
  const [docs, setDocs] = useState<DocIA[]>([]);
  const [modelos, setModelos] = useState<{ id: string; nome: string; fonte: string }[]>([]);
  const [modelo, setModelo] = useState(() => { try { return localStorage.getItem('ci-modelo') || 'monday-standard'; } catch { return 'monday-standard'; } });
  const [gemini, setGemini] = useState<{ final: string } | null>(null);
  const [novaChave, setNovaChave] = useState('');
  const [exec, setExec] = useState<ExecIA>(null);
  const [erro, setErro] = useState('');
  const [aberto, setAberto] = useState(false);
  const entrada = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void (MinhaChaveIndicadores() as Promise<any>).then((r) => { setModelos(r.modelos); setGemini(r.gemini); }).catch(() => null);
    void (EstadoIAIndicadores({ data: { chave } }) as Promise<ExecIA>).then((e) => { setExec(e); if (e) setAberto(true); }).catch(() => null);
  }, [chave]);
  useEffect(() => {
    if (exec?.status !== 'rodando') return;
    const t = setInterval(async () => { const e = (await EstadoIAIndicadores({ data: { chave } }).catch(() => null)) as ExecIA; if (e) setExec(e); }, 4000);
    return () => clearInterval(t);
  }, [exec?.status, chave]);

  async function adicionar(fs: FileList | null) {
    for (const f of Array.from(fs ?? [])) {
      const k = `${f.name}-${f.size}`;
      setDocs((d) => [...d.filter((x) => x.chave !== k), { chave: k, nome: f.name, tipo: adivinharTipo(f.name), estado: 'lendo', texto: '' }]);
      try { const r = await lerArquivo(f); setDocs((d) => d.map((x) => (x.chave === k ? { ...x, estado: r.texto.trim() ? 'ok' : 'erro', texto: r.texto, erro: r.texto.trim() ? undefined : 'sem texto (PDF digitalizado?)' } : x))); }
      catch (e) { setDocs((d) => d.map((x) => (x.chave === k ? { ...x, estado: 'erro', erro: (e as Error).message } : x))); }
    }
  }
  async function gerar() {
    setErro('');
    try {
      try { localStorage.setItem('ci-modelo', modelo); } catch { /* */ }
      const e = (await IniciarIAIndicadores({ data: { chave, modelo, documentos: docs.filter((d) => d.estado === 'ok').map((d) => ({ nome: d.nome, tipo: d.tipo, texto: d.texto })) } })) as ExecIA;
      setExec(e);
    } catch (e) { setErro((e as Error).message); }
  }
  async function salvarChave() {
    setErro('');
    try { const r = (await SalvarChaveIndicadores({ data: { chave: novaChave } })) as { final: string }; setGemini({ final: r.final }); setNovaChave(''); } catch (e) { setErro((e as Error).message); }
  }
  function aplicar(r: ResultadoIA) {
    const ajustes = { ...form.ajustes };
    for (const m of r.metas) ajustes[m.codigo] = { ...ajustes[m.codigo], meta: String(m.meta) };
    for (const x of r.excluir) ajustes[x.codigo] = { ...ajustes[x.codigo], incluir: false };
    setForm({ ...form, eixo: r.eixo || form.eixo, objetivos: r.objetivos.length ? r.objetivos.map((o) => ({ codigo: o.codigo, texto: o.texto })) : form.objetivos, modalidade: (r.modalidade as Modalidade) || form.modalidade, observacoes: r.observacoes || form.observacoes, meses: r.meses ? String(r.meses) : form.meses, inicio: r.inicio || form.inicio, ajustes });
    void MarcarIAAplicada({ data: { chave } }).then(() => setExec((e) => (e ? { ...e, aplicado: true } : e)));
  }
  const ehGemini = /^gemini/.test(modelo);
  const r = exec?.resultado;
  const nomeInd = (c: string) => cat.indicadores.find((i) => i.codigo === c)?.nome ?? c;
  const nomeObj = (c: string) => { const o = cat.objetivos.find((x) => x.codigo === c); return o ? nomeObjetivo(o) : c; };
  return (
    <div className="ci-card">
      <button style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', textAlign: 'left' }} onClick={() => setAberto((x) => !x)}>
        <Sparkles size={18} /><b style={{ flex: 1 }}>Preencher com IA a partir dos documentos</b>
        <span className="ci-mut">{exec?.status === 'rodando' ? 'gerando…' : exec?.status === 'concluido' ? (exec.aplicado ? 'aplicado' : 'resultado pronto') : 'TR, proposta, contrato, orçamento'}</span>
        <ChevronDown size={16} style={{ transform: aberto ? 'rotate(180deg)' : undefined }} />
      </button>
      {aberto && (
        <div style={{ marginTop: 12 }}>
          <p className="ci-mut" style={{ margin: 0, lineHeight: 1.45 }}>A IA lê os documentos e sugere eixo, objetivos (com o texto do projeto), modalidade, metas citadas nos documentos e indicadores que não se aplicam. Nada vai para o quadro: você revisa e aplica ao formulário.</p>
          <input ref={entrada} type="file" multiple accept={ACEITOS} style={{ display: 'none' }} onChange={(e) => { void adicionar(e.target.files); e.target.value = ''; }} />
          {docs.map((d) => (
            <div key={d.chave} className="ci-doc">
              <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.nome}</span>
              <span className="ci-mut">{d.estado === 'lendo' ? 'lendo…' : d.estado === 'erro' ? d.erro : `${Math.round(d.texto.length / 1000)} mil caracteres`}</span>
              <select value={d.tipo} onChange={(e) => setDocs((l) => l.map((x) => (x.chave === d.chave ? { ...x, tipo: e.target.value } : x)))}>{TIPOS_DOC.map((t) => <option key={t}>{t}</option>)}</select>
              <button onClick={() => setDocs((l) => l.filter((x) => x.chave !== d.chave))} title="Tirar"><X size={14} /></button>
            </div>
          ))}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginTop: 10 }}>
            <button className="ci-btn2" onClick={() => entrada.current?.click()}><FileUp size={15} /> Adicionar documentos</button>
            <select className="ci-in" style={{ width: 'auto', height: 38 }} value={modelo} onChange={(e) => setModelo(e.target.value)}>
              {(modelos.length ? modelos : [{ id: 'monday-standard', nome: 'Padrão da monday', fonte: 'monday' }]).map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
            </select>
            <button className="ci-btn" disabled={!docs.some((d) => d.estado === 'ok') || exec?.status === 'rodando' || (ehGemini && !gemini)} onClick={() => void gerar()}><Sparkles size={15} /> {exec?.status === 'rodando' ? 'Gerando…' : 'Preencher com IA'}</button>
          </div>
          {ehGemini && (
            <div className="ci-doc" style={{ marginTop: 10 }}>
              {gemini ? <><span style={{ flex: 1 }}>Sua chave do Gemini: ••••{gemini.final}</span><button className="ci-mut" style={{ textDecoration: 'underline' }} onClick={() => void ExcluirChaveIndicadores().then(() => setGemini(null))}>excluir</button></>
                : <><input className="ci-in" style={{ flex: 1 }} type="password" value={novaChave} onChange={(e) => setNovaChave(e.target.value)} placeholder="Cole sua chave do Google AI Studio (fica criptografada e só você usa)" /><button className="ci-btn2" style={{ height: 32 }} disabled={novaChave.length < 20} onClick={() => void salvarChave()}>Salvar</button></>}
            </div>
          )}
          {erro && <div className="ci-aviso erro"><AlertTriangle size={16} /> {erro}</div>}
          {exec?.status === 'rodando' && <div className="ci-aviso"><RotateCw size={16} className="ci-gira" /> Lendo {exec.documentos.length} documento(s) com {modelos.find((m) => m.id === exec.modelo)?.nome ?? exec.modelo}. Pode continuar usando a tela.</div>}
          {exec?.status === 'erro' && <div className="ci-aviso erro"><AlertTriangle size={16} /> {exec.erro}</div>}
          {exec?.status === 'concluido' && r && (
            <div style={{ marginTop: 12, padding: 14, borderRadius: 14, background: 'var(--sf2)', fontSize: 14, lineHeight: 1.45 }}>
              <div><b>Eixo:</b> {cat.eixos.find((e) => e.codigo === r.eixo)?.nome ?? 'não identificado'}{r.evidenciaEixo && <span className="ci-ev">{r.evidenciaEixo}</span>}</div>
              {r.objetivos.map((o) => <div key={o.codigo} style={{ marginTop: 8 }}><b>{nomeObj(o.codigo)}:</b> {o.texto}{o.evidencia && <span className="ci-ev">{o.evidencia}</span>}</div>)}
              {r.modalidade && <div style={{ marginTop: 8 }}><b>Modalidade:</b> {rotuloModalidade(r.modalidade)}{r.evidenciaModalidade && <span className="ci-ev">{r.evidenciaModalidade}</span>}</div>}
              {r.metas.length > 0 && <div style={{ marginTop: 8 }}><b>Metas dos documentos:</b>{r.metas.map((m) => <div key={m.codigo}>{m.codigo} {nomeInd(m.codigo)}: {m.meta}{m.evidencia && <span className="ci-ev">{m.evidencia}</span>}</div>)}</div>}
              {r.excluir.length > 0 && <div style={{ marginTop: 8 }}><b>Sugere desmarcar:</b>{r.excluir.map((m) => <div key={m.codigo}>{m.codigo} {nomeInd(m.codigo)}{m.motivo && <span className="ci-ev">{m.motivo}</span>}</div>)}</div>}
              {r.meses ? <div style={{ marginTop: 8 }}><b>Meses de execução:</b> {r.meses}{r.inicio ? `, a partir de ${r.inicio.split('-').reverse().join('/')}` : ''}</div> : null}
              {(r.lacunas ?? []).length > 0 && <div style={{ marginTop: 8 }}><b>Entregas do contrato sem indicador no catálogo:</b>{r.lacunas.map((l, k) => <div key={k}>{l}</div>)}<span className="ci-ev">Não entram no formulário. Servem para revisar o mapa do eixo.</span></div>}
              {r.observacoes && <div style={{ marginTop: 8 }}><b>Observações:</b> {r.observacoes}</div>}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginTop: 12, flexWrap: 'wrap' }}>
                <span className="ci-mut">{modelos.find((m) => m.id === exec.modelo)?.nome ?? exec.modelo} · {exec.fim ? quando(exec.fim) : ''}{exec.tokensEntrada ? ` · ${Math.round(exec.tokensEntrada / 1000)} mil tokens` : ''}{exec.custo != null ? ` · US$ ${exec.custo.toFixed(2)}` : ''}</span>
                <button className="ci-btn" onClick={() => aplicar(r)}>{exec.aplicado ? 'Aplicar de novo' : 'Aplicar ao formulário'}</button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ---------- atualização do catálogo pela planilha do eixo ----------
function AtualizarCatalogo({ cat, aoAplicar }: { cat: Catalogo; aoAplicar: () => void }) {
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [abas, setAbas] = useState<{ nome: string; linhas: string[][] }[]>([]);
  const [aba, setAba] = useState('');
  const [eixo, setEixo] = useState('');
  const [mud, setMud] = useState<Mudanca[] | null>(null);
  const [fora, setFora] = useState<Set<string>>(new Set());
  const [quadro, setQuadro] = useState<{ base: ItemQuadro[]; regras: ItemQuadro[]; quadros: { base: string; regras: string } } | null>(null);
  const [erro, setErro] = useState('');
  const [prog, setProg] = useState<{ feito: number; total: number } | null>(null);
  const [feito, setFeito] = useState('');

  async function abrir(f: File | null) {
    setErro(''); setMud(null); setFeito(''); setArquivo(f); if (!f) return;
    try {
      const todas = await abasDaPlanilha(f);
      const mapas = todas.filter((a) => ehMapa(a.linhas));
      if (!mapas.length) throw new Error('Nenhuma aba com o mapa estratégico (cabeçalho OBJETIVO, Indicador, Bloco).');
      setAbas(mapas); setAba(mapas[0].nome); setEixo(adivinharEixo(f.name, mapas[0].linhas));
    } catch (e) { setErro((e as Error).message); }
  }
  async function compararAgora() {
    setErro(''); setFeito('');
    try {
      const a = abas.find((x) => x.nome === aba)!;
      const plano = lerMapa(a.linhas, eixo);
      const q = (await CatalogoCompletoIndicadores()) as any;
      setQuadro(q); setMud(comparar(eixo, plano, q.base, q.regras)); setFora(new Set());
    } catch (e) { setErro((e as Error).message); }
  }
  async function aplicar() {
    if (!mud || !quadro) return;
    setErro('');
    const escolhidas = mud.filter((m) => !fora.has(m.codigo));
    const grupoBase = quadro.base.find((b) => b.v.eixo === eixo)?.grupoId ?? (await mApi('query ($b: [ID!]) { boards(ids: $b) { groups { id title } } }', { b: [quadro.quadros.base] }))?.boards?.[0]?.groups?.find((g: any) => normq(g.title).startsWith(normq(eixo)))?.id;
    const grupoObj = quadro.regras.find((r) => /^objetivo/i.test(normq(r.grupo)))?.grupoId;
    if (!grupoBase || !grupoObj) { setErro(`Não achei o grupo do eixo ${eixo} na Base ou o grupo Objetivos nas Regras.`); return; }
    const ops: { q: string; v: Record<string, unknown> }[] = [];
    for (const m of escolhidas) {
      if (m.tipo === 'novo-obj') ops.push({ q: 'create_item(board_id: $b, group_id: $g, item_name: $n, column_values: $v) { id }', v: { b: quadro.quadros.regras, g: grupoObj, n: m.o.nome, v: JSON.stringify({ codigo: m.codigo, eixo: { label: eixo }, texto: { text: m.o.texto }, modelo: { text: m.o.modelo }, tipologia: m.o.tipologia, ativo: { label: 'Sim' }, ordem: String(m.o.ordem) }) } });
      else if (m.tipo === 'alt-obj') ops.push({ q: 'change_multiple_column_values(board_id: $b, item_id: $i, column_values: $v) { id }', v: { b: quadro.quadros.regras, i: m.id, v: JSON.stringify({ name: m.o.nome, ...(m.o.texto ? { texto: { text: m.o.texto } } : {}), ...(m.o.modelo ? { modelo: { text: m.o.modelo } } : {}), ...(m.o.tipologia ? { tipologia: m.o.tipologia } : {}), ativo: { label: 'Sim' }, ordem: String(m.o.ordem) }) } });
      else if (m.tipo === 'novo') ops.push({ q: 'create_item(board_id: $b, group_id: $g, item_name: $n, column_values: $v) { id }', v: { b: quadro.quadros.base, g: grupoBase, n: m.i.nome.slice(0, 255), v: JSON.stringify(valoresIndicador(eixo, m.codigo, m, true)) } });
      else if (m.tipo === 'alterado') ops.push({ q: 'change_multiple_column_values(board_id: $b, item_id: $i, column_values: $v) { id }', v: { b: quadro.quadros.base, i: m.id, v: JSON.stringify({ name: m.i.nome.slice(0, 255), ...valoresIndicador(eixo, m.codigo, m, false) }) } });
      else ops.push({ q: 'change_multiple_column_values(board_id: $b, item_id: $i, column_values: $v) { id }', v: { b: m.tipo === 'sai-obj' ? quadro.quadros.regras : quadro.quadros.base, i: m.id, v: JSON.stringify({ ativo: { label: 'Não' } }) } });
    }
    setProg({ feito: 0, total: ops.length });
    try {
      for (let k = 0; k < ops.length; k += 10) {
        const lote = ops.slice(k, k + 10);
        const defs: string[] = [], corpo: string[] = [], vars: Record<string, unknown> = {};
        lote.forEach((op, j) => {
          let q = op.q;
          for (const [nome, val] of Object.entries(op.v)) {
            const tipo = nome === 'b' || nome === 'i' ? 'ID!' : nome === 'v' ? 'JSON!' : 'String!';
            defs.push(`$${nome}${j}: ${tipo}`); vars[`${nome}${j}`] = val; q = q.replace(new RegExp(`\\$${nome}\\b`, 'g'), `$${nome}${j}`);
          }
          corpo.push(`m${j}: ${q}`);
        });
        await mApi(`mutation (${defs.join(', ')}) {\n${corpo.join('\n')}\n}`, vars);
        setProg({ feito: Math.min(k + 10, ops.length), total: ops.length });
      }
      setFeito(`${ops.length} mudança(s) gravadas nos quadros. A cópia do catálogo está sendo atualizada.`);
      setMud(null); aoAplicar();
    } catch (e) { setErro((e as Error).message); }
    setProg(null);
  }
  const grupos: { t: Mudanca['tipo']; nome: string }[] = [
    { t: 'novo-obj', nome: 'Objetivos novos' }, { t: 'alt-obj', nome: 'Objetivos alterados' }, { t: 'novo', nome: 'Indicadores novos' },
    { t: 'alterado', nome: 'Indicadores alterados' }, { t: 'sai', nome: 'Saem da planilha (ficam com Ativo = Não)' }, { t: 'sai-obj', nome: 'Objetivos que saem (ficam com Ativo = Não)' },
  ];
  const alternar = (c: string) => setFora((s) => { const n = new Set(s); if (n.has(c)) n.delete(c); else n.add(c); return n; });
  return (
    <div className="ci-card" style={{ marginTop: 22 }}>
      <b style={{ fontSize: 17 }}>Atualizar o catálogo pela planilha do eixo</b>
      <p className="ci-mut" style={{ lineHeight: 1.45 }}>Envie a planilha de análise do eixo. O app lê a aba do mapa estratégico, compara com os quadros <a href={`https://fgvdgpe-projetos.monday.com/boards/${cat.quadros.base}`} target="_blank" rel="noreferrer" style={{ color: 'inherit' }}>Base de Indicadores</a> e <a href={`https://fgvdgpe-projetos.monday.com/boards/${cat.quadros.regras}`} target="_blank" rel="noreferrer" style={{ color: 'inherit' }}>Regras</a> e mostra o que muda antes de gravar. Indicadores que saem não são apagados: ficam com Ativo = Não. Unidade, polaridade, temporalidade e fórmula já preenchidas na Base são mantidas.</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <label className="ci-btn2" style={{ cursor: 'pointer' }}><FileUp size={15} /> {arquivo ? arquivo.name : 'Escolher planilha (.xlsx)'}<input type="file" accept=".xlsx" style={{ display: 'none' }} onChange={(e) => { void abrir(e.target.files?.[0] ?? null); e.target.value = ''; }} /></label>
        {abas.length > 0 && <>
          <select className="ci-in" style={{ width: 'auto', height: 38 }} value={aba} onChange={(e) => setAba(e.target.value)}>{abas.map((a) => <option key={a.nome}>{a.nome}</option>)}</select>
          <select className="ci-in" style={{ width: 'auto', height: 38 }} value={eixo} onChange={(e) => setEixo(e.target.value)}><option value="">eixo…</option>{cat.eixos.map((e) => <option key={e.codigo} value={e.codigo}>{e.nome}</option>)}</select>
          <button className="ci-btn" disabled={!eixo} onClick={() => void compararAgora()}>Comparar</button>
        </>}
      </div>
      {erro && <div className="ci-aviso erro"><AlertTriangle size={16} /> {erro}</div>}
      {feito && <div className="ci-aviso"><Check size={16} /> {feito}</div>}
      {mud && !mud.length && <div className="ci-aviso"><Check size={16} /> A aba está igual ao catálogo. Nada a mudar.</div>}
      {mud && mud.length > 0 && <>
        {grupos.map((g) => { const l = mud.filter((m) => m.tipo === g.t); if (!l.length) return null; return (
          <div key={g.t} style={{ marginTop: 16 }}>
            <b>{g.nome} ({l.length})</b>
            {l.map((m) => (
              <div key={m.codigo} className="ci-doc" style={{ alignItems: 'flex-start' }}>
                <button onClick={() => alternar(m.codigo)}><Caixa on={!fora.has(m.codigo)} /></button>
                <span className="ci-tag">{m.codigo}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  {m.tipo === 'novo-obj' || m.tipo === 'alt-obj' ? m.o.nome : m.tipo === 'sai' || m.tipo === 'sai-obj' ? m.nome : m.i.nome}
                  {m.tipo === 'alt-obj' && <span className="ci-ev">muda: {m.campos.join(', ')}</span>}
                  {m.tipo === 'novo' && <span className="ci-ev">{m.i.bloco}{m.pai ? ` de ${m.pai}` : ''} · meta {m.i.meta || m.i.metaTexto || 'a definir'} · {m.i.modalidade}</span>}
                  {m.tipo === 'alterado' && <span className="ci-ev">{m.reativar ? 'volta a ficar ativo. ' : ''}{m.campos.map((c) => `${c.campo}: "${c.de.slice(0, 60) || 'vazio'}" para "${c.para.slice(0, 60) || 'vazio'}"`).join('; ') || 'só a ordem'}</span>}
                </div>
              </div>
            ))}
          </div>
        ); })}
        <div className="ci-res">
          <span>{mud.filter((m) => !fora.has(m.codigo)).length} de {mud.length} mudança(s) marcadas</span>
          <button className="ci-btn" disabled={!!prog} onClick={() => void aplicar()}>{prog ? `Gravando ${prog.feito} de ${prog.total}…` : 'Gravar nos quadros'}</button>
        </div>
      </>}
    </div>
  );
}
