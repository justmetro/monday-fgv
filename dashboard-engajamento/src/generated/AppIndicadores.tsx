import { useEffect, useMemo, useRef, useState } from 'react';
import { Moon, Sun, RotateCw, Search, Check, ArrowUpRight, AlertTriangle, Info, ChevronDown, Plus, Database } from 'lucide-react';
import { useMondayContext, mondayClient } from '@/context/MondayContextProvider';
import { CatalogoIndicadores, ProjetosIndicadores, ProjetoIndicadores, SalvarFormularioIndicadores, RegistrarCriacaoIndicadores, LimparCacheIndicadores } from './server/indicadores';
import type { Catalogo, Estrutura, IndicadorAtual, ProjetoLista } from './server/indicadores';
import { montarArvore, validarArvore, paraCriar, diagnosticar, formularioVazio, precisaModalidade, nomeObjetivo, type Formulario, type NoArvore, type ObjetivoArvore, type Modalidade, type Ajuste } from './lib/motorIndicadores';

type Aba = 'formulario' | 'arvore' | 'diagnostico';
type DadosProjeto = { estrutura: Estrutura; atuais: IndicadorAtual[]; rascunho: { dados: unknown; por: string; em: string } | null };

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

const CSS = `
.ci{--bg:#eef0f3;--sf:#fff;--sf2:#f6f7f9;--ink:#16181c;--mut:#646b76;--line:#e1e4e9;--btn:#16181c;--btnt:#fff;--kr:#2a5fc4;--kpi:#a86400;--err:#c3362b;--ok:#1e7a46;--warn:#a86400;
font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;color:var(--ink);background:var(--bg);min-height:100vh;-webkit-font-smoothing:antialiased;font-feature-settings:"tnum" 1}
.ci.escuro{--bg:#141619;--sf:#1d2024;--sf2:#24282d;--ink:#eef0f2;--mut:#9aa1ab;--line:#2e3238;--btn:#eef0f2;--btnt:#141619;--kr:#6d9cff;--kpi:#f0a43a;--err:#ff6b5e;--ok:#4cc47f;--warn:#f0a43a}
.ci *{box-sizing:border-box}
.ci :where(button){font:inherit;color:inherit;cursor:pointer;background:none;border:0;padding:0}
.ci :where(input,select,textarea){font:inherit;color:var(--ink)}
.ci :focus-visible{outline:2px solid var(--kr);outline-offset:2px;border-radius:8px}
.ci-wrap{max-width:1120px;margin:0 auto;padding:28px 24px 80px}
.ci-top{display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:16px}
.ci-h1{font-size:30px;line-height:1.1;font-weight:700;letter-spacing:-.02em;margin:0}
.ci-sub{margin:6px 0 0;color:var(--mut);font-size:14px;max-width:64ch;line-height:1.45}
.ci-acoes{display:flex;gap:8px;align-items:center}
.ci-ic{width:38px;height:38px;border-radius:12px;background:var(--sf);display:grid;place-items:center;color:var(--mut)}
.ci-ic:hover{color:var(--ink)}
.ci-btn{height:38px;padding:0 16px;border-radius:12px;background:var(--btn);color:var(--btnt)!important;font-size:14px;font-weight:600;display:inline-flex;align-items:center;gap:8px}
.ci-btn:disabled{opacity:.4;cursor:default}
.ci-btn2{height:38px;padding:0 14px;border-radius:12px;background:var(--sf);font-size:14px;font-weight:500;display:inline-flex;align-items:center;gap:8px}
.ci-card{margin-top:16px;padding:18px 20px;border-radius:18px;background:var(--sf)}
.ci-aviso{margin-top:12px;padding:12px 16px;border-radius:14px;background:var(--sf);font-size:14px;display:flex;gap:10px;align-items:flex-start;line-height:1.45}
.ci-aviso.erro{color:var(--err)}
.ci-proj{position:relative;margin-top:22px}
.ci-sel{width:100%;display:flex;align-items:center;gap:12px;padding:14px 16px;border-radius:16px;background:var(--sf);text-align:left}
.ci-sel b{font-size:16px;display:block}.ci-sel span{font-size:13px;color:var(--mut)}
.ci-pop{position:absolute;left:0;right:0;top:calc(100% + 6px);z-index:30;max-height:420px;display:flex;flex-direction:column;border-radius:16px;background:var(--sf);box-shadow:0 18px 50px rgba(15,20,30,.18);border:1px solid var(--line)}
.ci-busca{display:flex;align-items:center;gap:8px;height:44px;padding:0 14px;border-bottom:1px solid var(--line);color:var(--mut)}
.ci-busca input{flex:1;border:0;background:transparent;outline:none;font-size:14px}
.ci-lista{overflow:auto;padding:6px}
.ci-op{display:block;width:100%;text-align:left;padding:9px 10px;border-radius:10px;font-size:14px}
.ci-op:hover,.ci-op.on{background:var(--sf2)}
.ci-op small{display:block;color:var(--mut);font-size:12px;margin-top:2px}
.ci-tabs{display:flex;gap:4px;margin-top:22px;background:var(--sf);padding:4px;border-radius:14px;width:fit-content}
.ci-tab{height:34px;padding:0 14px;border-radius:10px;font-size:14px;font-weight:500;color:var(--mut)}
.ci-tab.on{background:var(--btn);color:var(--btnt)}
.ci-lbl{display:block;font-size:13px;font-weight:600;margin:18px 0 8px}
.ci-lbl:first-child{margin-top:0}
.ci-chips{display:flex;flex-wrap:wrap;gap:8px}
.ci-chip{padding:8px 14px;border-radius:999px;background:var(--sf2);font-size:14px;border:2px solid transparent}
.ci-chip.on{border-color:var(--ink);font-weight:600}
.ci-obj{display:grid;grid-template-columns:22px 1fr;gap:12px;padding:14px;border-radius:14px;background:var(--sf2);margin-top:8px;border:2px solid transparent;text-align:left;width:100%}
.ci-obj.on{border-color:var(--ink);background:var(--sf)}
.ci-obj b{font-size:14px}.ci-obj p{margin:4px 0 0;color:var(--mut);font-size:13px;line-height:1.45}
.ci-cx{width:20px;height:20px;border-radius:6px;border:2px solid var(--line);display:grid;place-items:center;background:var(--sf)}
.ci-cx.on{background:var(--ink);border-color:var(--ink);color:var(--bg)}
.ci-ta{width:100%;min-height:72px;border:1px solid var(--line);background:var(--sf);border-radius:12px;padding:10px 12px;font-size:14px;line-height:1.45;resize:vertical}
.ci-tag{display:inline-flex;align-items:center;height:22px;padding:0 8px;border-radius:7px;font-size:11px;font-weight:700;letter-spacing:.02em;background:var(--sf2);color:var(--mut);white-space:nowrap}
.ci-tag.kr{color:var(--kr)}.ci-tag.kpi{color:var(--kpi)}
.ci-ob{margin-top:18px}
.ci-ob h3{margin:0;font-size:17px;letter-spacing:-.01em}
.ci-ob>p{margin:4px 0 10px;color:var(--mut);font-size:13px;line-height:1.45;max-width:90ch}
.ci-row{display:grid;grid-template-columns:22px 92px minmax(0,1fr) 120px 112px;gap:10px;align-items:center;padding:9px 12px;border-radius:12px}
.ci-row.kr{background:var(--sf);margin-top:8px}
.ci-row.kpi{padding-left:34px}
.ci-row.off .ci-nm{color:var(--mut)}
.ci-nm{font-size:14px;line-height:1.35;min-width:0}
.ci-nm small{display:block;color:var(--mut);font-size:12px;margin-top:2px}
.ci-in{width:100%;height:32px;border:1px solid var(--line);background:var(--sf);border-radius:9px;padding:0 8px;font-size:13px}
.ci-res{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;position:sticky;bottom:12px;margin-top:20px;padding:12px 12px 12px 18px;border-radius:16px;background:var(--sf);box-shadow:0 10px 30px rgba(15,20,30,.12)}
.ci-res span{color:var(--mut);font-size:13px}
.ci-tb{width:100%;border-collapse:separate;border-spacing:0 6px;font-size:13px}
.ci-tb th{text-align:left;color:var(--mut);font-weight:600;font-size:12px;padding:0 10px}
.ci-tb td{background:var(--sf);padding:10px;vertical-align:top}
.ci-tb td:first-child{border-radius:12px 0 0 12px}.ci-tb td:last-child{border-radius:0 12px 12px 0}
.ci-al{display:inline-block;margin:0 4px 4px 0;padding:2px 8px;border-radius:7px;font-size:12px;background:color-mix(in srgb,var(--err) 12%,transparent);color:var(--err)}
.ci-al.leve{background:var(--sf2);color:var(--mut)}
.ci-ok{color:var(--ok);font-size:12px}
.ci-mut{color:var(--mut);font-size:13px}
.ci-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-top:16px}
.ci-kpi{padding:16px;border-radius:16px;background:var(--sf)}
.ci-kpi b{display:block;font-size:30px;letter-spacing:-.03em}.ci-kpi span{font-size:13px;color:var(--mut)}
@media (max-width:760px){.ci-row{grid-template-columns:22px minmax(0,1fr) 90px}.ci-row>.ci-tag,.ci-row>.ci-tp{display:none}.ci-kpis{grid-template-columns:1fr 1fr}}
`;

function useTema() {
  const { context } = useMondayContext();
  const [escolha, setEscolha] = useState<'claro' | 'escuro' | null>(() => { try { return (localStorage.getItem('ci-tema') as any) ?? null; } catch { return null; } });
  const escuro = escolha ? escolha === 'escuro' : ((context?.theme as string | undefined) ?? 'light') !== 'light';
  return { escuro, alternar: () => { const n = escuro ? 'claro' : 'escuro'; setEscolha(n); try { localStorage.setItem('ci-tema', n); } catch { /* */ } } };
}
const Caixa = ({ on }: { on: boolean }) => <span className={`ci-cx ${on ? 'on' : ''}`}>{on && <Check size={12} strokeWidth={3} />}</span>;

export default function AppIndicadores() {
  const { escuro, alternar } = useTema();
  const [cat, setCat] = useState<Catalogo | null>(null);
  const [projetos, setProjetos] = useState<ProjetoLista[]>([]);
  const [erro, setErro] = useState('');
  const [proj, setProj] = useState<ProjetoLista | null>(null);
  const [dados, setDados] = useState<DadosProjeto | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [form, setForm] = useState<Formulario>(formularioVazio());
  const [aba, setAba] = useState<Aba>('formulario');
  const [salvoEm, setSalvoEm] = useState('');
  const pronto = useRef(false);

  async function carregarBase(forcar = false) {
    setErro('');
    try {
      if (forcar) await LimparCacheIndicadores();
      const [c, p] = await Promise.all([CatalogoIndicadores({ data: { forcar } }) as Promise<Catalogo>, ProjetosIndicadores() as Promise<ProjetoLista[]>]);
      setCat(c); setProjetos(p);
    } catch (e) { setErro((e as Error).message); }
  }
  useEffect(() => { void carregarBase(); }, []);

  async function abrirProjeto(p: ProjetoLista) {
    setProj(p); setDados(null); setCarregando(true); setErro(''); pronto.current = false;
    try {
      const d = (await ProjetoIndicadores({ data: { itemId: p.itemId, quadroId: p.quadroId } })) as DadosProjeto;
      setDados(d);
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
      try { const r = (await SalvarFormularioIndicadores({ data: { itemId: proj.itemId, dados: form as unknown as Record<string, unknown> } })) as { em: string }; setSalvoEm(r.em); } catch { /* tenta de novo na próxima mudança */ }
    }, 1500);
    return () => clearTimeout(t);
  }, [form, proj]);

  const arvore = useMemo(() => (cat && dados ? montarArvore(cat, form, dados.atuais) : []), [cat, form, dados]);
  const avisos = useMemo(() => (cat ? validarArvore(cat, form, arvore) : []), [cat, form, arvore]);

  return (
    <div className={`ci ${escuro ? 'escuro' : ''}`}>
      <style>{CSS}</style>
      <div className="ci-wrap">
        <div className="ci-top">
          <div>
            <h1 className="ci-h1">Motor de Indicadores</h1>
            <p className="ci-sub">O gerente responde o formulário do projeto, o motor monta a árvore de objetivos, KRs e KPIs a partir dos mapas estratégicos dos eixos e cria os indicadores no quadro do projeto. Sem IA: as regras ficam nos quadros Base de Indicadores e Regras.</p>
          </div>
          <div className="ci-acoes">
            {cat && <a className="ci-btn2" href={`https://fgvdgpe-projetos.monday.com/boards/${cat.quadros.base}`} target="_blank" rel="noreferrer"><Database size={15} /> Catálogo</a>}
            <button className="ci-ic" title="Recarregar catálogo e projetos" onClick={() => void carregarBase(true)}><RotateCw size={16} /></button>
            <button className="ci-ic" title="Tema" onClick={alternar}>{escuro ? <Sun size={16} /> : <Moon size={16} />}</button>
          </div>
        </div>
        {erro && <div className="ci-aviso erro"><AlertTriangle size={16} /> {erro}</div>}
        {!cat && !erro && <div className="ci-aviso">Carregando catálogo…</div>}
        {cat?.vazio && <CargaInicial cat={cat} aoTerminar={() => void carregarBase(true)} />}
        {cat && !cat.vazio && (
          <>
            <SeletorProjeto projetos={projetos} atual={proj} escolher={abrirProjeto} />
            {carregando && <div className="ci-aviso">Lendo o quadro do projeto…</div>}
            {proj && dados && (
              <>
                {!dados.estrutura.grupoId && <div className="ci-aviso erro"><AlertTriangle size={16} /> O quadro "{dados.estrutura.nome}" não tem grupo de indicadores. Crie um grupo chamado Indicador para o motor gravar.</div>}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                  <div className="ci-tabs">
                    <button className={`ci-tab ${aba === 'formulario' ? 'on' : ''}`} onClick={() => setAba('formulario')}>1. Formulário</button>
                    <button className={`ci-tab ${aba === 'arvore' ? 'on' : ''}`} onClick={() => setAba('arvore')}>2. Árvore sugerida</button>
                    <button className={`ci-tab ${aba === 'diagnostico' ? 'on' : ''}`} onClick={() => setAba('diagnostico')}>3. Diagnóstico ({dados.atuais.length})</button>
                  </div>
                  <span className="ci-mut">{salvoEm ? `Rascunho salvo ${quando(salvoEm)}` : 'Rascunho ainda não salvo'} · <a href={dados.estrutura.url} target="_blank" rel="noreferrer" style={{ color: 'inherit' }}>abrir quadro</a></span>
                </div>
                {aba === 'formulario' && <FormularioProjeto cat={cat} form={form} setForm={setForm} avancar={() => setAba('arvore')} />}
                {aba === 'arvore' && <Arvore cat={cat} form={form} setForm={setForm} arvore={arvore} avisos={avisos} dados={dados} projeto={proj} recarregar={() => abrirProjeto(proj)} />}
                {aba === 'diagnostico' && <DiagnosticoProjeto cat={cat} dados={dados} form={form} />}
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function SeletorProjeto({ projetos, atual, escolher }: { projetos: ProjetoLista[]; atual: ProjetoLista | null; escolher: (p: ProjetoLista) => void }) {
  const [aberto, setAberto] = useState(!atual);
  const [q, setQ] = useState('');
  const [todos, setTodos] = useState(false);
  const meus = projetos.filter((p) => p.meu);
  const base = todos || !meus.length ? projetos : meus;
  const lista = base.filter((p) => !q || normq(`${p.nome} ${p.gerentes.join(' ')} ${p.status}`).includes(normq(q))).slice(0, 200);
  return (
    <div className="ci-proj">
      <button className="ci-sel" onClick={() => setAberto((x) => !x)}>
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
                {p.nome}<small>{p.status || 'sem status'} · {p.gerentes.join(', ') || 'sem gerente'}</small>
              </button>
            ))}
            {!lista.length && <div className="ci-op ci-mut">Nenhum projeto encontrado.</div>}
          </div>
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
        {cat.eixos.map((e) => (
          <button key={e.codigo} className={`ci-chip ${form.eixo === e.codigo ? 'on' : ''}`} onClick={() => setForm({ ...form, eixo: e.codigo, objetivos: form.eixo === e.codigo ? form.objetivos : [] })}>{e.nome}</button>
        ))}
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
            {(['Presencial', 'EaD', 'Híbrido'] as Modalidade[]).map((m) => <button key={m} className={`ci-chip ${form.modalidade === m ? 'on' : ''}`} onClick={() => setForm({ ...form, modalidade: m })}>{m}</button>)}
          </div>
          <p className="ci-mut" style={{ marginTop: 8 }}>Define os indicadores de AVA e fórum (EaD) e de visitas e logística (presencial).</p>
        </>
      )}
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
      else if (col.tipo === 'dropdown') out[col.id] = { labels: [v.slice(0, 250)] };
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
      if (kr && C.kr) { const id = idsKR.get(kr.ind.codigo); if (id) cv[C.kr.id] = { item_ids: [Number(id)] }; }
      try {
        const d = await mApi('mutation ($b: ID!, $g: String!, $n: String!, $v: JSON!) { create_item(board_id: $b, group_id: $g, item_name: $n, column_values: $v, create_labels_if_missing: true) { id } }',
          { b: est.quadroId, g: est.grupoId, n: no.nome.slice(0, 255), v: JSON.stringify(cv) });
        const id = String(d?.create_item?.id ?? '');
        if (no.ind.bloco === 'KR') idsKR.set(no.ind.codigo, id);
        criados.push({ codigo: no.ind.codigo, nome: no.nome, id });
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
            <div key={k.ind.codigo}>
              <Linha no={k} kr ajustar={ajustar} />
              {k.kpis.map((x) => <Linha key={x.ind.codigo} no={x} ajustar={ajustar} />)}
            </div>
          ))}
        </div>
      ))}
      {resultado && <div className={`ci-aviso ${resultado.erros.length ? 'erro' : ''}`}>{resultado.erros.length ? <AlertTriangle size={16} /> : <Check size={16} />} <div>{resultado.ok} indicador(es) criados no grupo {dados.estrutura.grupoNome}.{resultado.erros.map((e, i) => <div key={i}>{e}</div>)}</div></div>}
      <div className="ci-res">
        <div><b>{lista.length} indicador(es) para criar</b><br /><span>{lista.filter((x) => x.no.ind.bloco === 'KR').length} KRs e {lista.filter((x) => x.no.ind.bloco === 'KPI').length} KPIs no grupo {dados.estrutura.grupoNome || 'Indicador'} · os que o quadro já tem ficam de fora</span></div>
        <button className="ci-btn" disabled={bloqueio || !lista.length || !!criando} onClick={() => void criar()}>
          <Plus size={16} /> {criando ? `Criando ${criando.feito} de ${criando.total}…` : 'Criar no quadro do projeto'}
        </button>
      </div>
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
        <button className="ci-nm" style={{ textAlign: 'left' }} onClick={() => setAberto((x) => !x)}>
          {no.nome}
          <small>{[i.unidade, i.polaridade, i.modalidade !== 'Ambos' ? i.modalidade : '', no.motivo, no.existente ? `no quadro: ${no.existente.nome}` : '', i.metaTexto ? `meta na base: ${i.metaTexto}` : ''].filter(Boolean).join(' · ')}</small>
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
          <span className="ci-mut">Fórmula de cálculo</span>
          <textarea className="ci-ta" style={{ minHeight: 48 }} value={no.formula} onChange={(e) => ajustar(i.codigo, { formula: e.target.value })} placeholder="(Nº de ... / Nº total de ...) x 100" />
          {i.orientacoes && <p className="ci-mut" style={{ lineHeight: 1.45 }}>Orientações e origem: {i.orientacoes}</p>}
        </div>
      )}
    </>
  );
}

function DiagnosticoProjeto({ cat, dados, form }: { cat: Catalogo; dados: DadosProjeto; form: Formulario }) {
  const d = useMemo(() => diagnosticar(cat, dados.atuais, !!dados.estrutura.colunas.kr, form.objetivos.map((o) => o.codigo), form.eixo), [cat, dados, form.objetivos, form.eixo]);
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
