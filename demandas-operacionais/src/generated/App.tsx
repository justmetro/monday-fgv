import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ChevronRight, MessageSquare, Moon, RefreshCw, Search, Sun } from 'lucide-react';
import { useMondayContext } from '@/context/MondayContextProvider';
import { BOARD_PADRAO, CATEGORIAS, STATUS_FECHADOS } from './config';
import { carregarDemandas, carregarMeta, type Demanda, type Meta } from './api';
import { lerCache, salvarCache } from './cache';
import { Avatar, COR_BARRA_STATUS, Card, Prioridade, StatusPill, cx, fmtData, tempoRelativo } from './ui';
import { Detalhe } from './Detalhe';

type Escopo = 'atuais' | 'historico' | 'todas';
type Ordem = 'recentes' | 'prazo' | 'comentario';

const INTERVALO = 30 * 60 * 1000;
const PAGINA = 60;

// Campos-chave mostrados na lista de cada aba (rótulo curto, coluna).
const DESTAQUES: Record<string, [string, string][]> = {
  contratacao: [['Vaga', 'single_select2sx1g18'], ['Info', 'short_texti32zm5r3'], ['Vigência', 'date_range9p6haj17']],
  realocacao: [['Gatilho', 'single_selectcbcy1sm'], ['Destaque', 'single_selectpwr6l1f'], ['Disponível em', 'date7ukjqhxe'], ['Vínculo', 'single_select04odzyq']],
  progressao: [['Atual', 'single_selecto5o3c34'], ['Desejado', 'single_selectn292mao'], ['Motivação', 'single_selecthwkolra']],
  desligamento: [['Tipo', 'single_selectnboijsb'], ['Repor', 'single_select555e3ou'], ['Vaga', 'short_texthe67gu47']],
  renovacao: [['Vaga', 'short_textes4v1fsn'], ['Por', 'single_selectftmz0h9'], ['Pode renovar', 'single_selectw4zo114']],
  drh: [['Vínculo', 'single_selectl63eozo']],
};

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const hoje = () => new Date().toISOString().slice(0, 10);

function temaInicial(ctxTema?: string): 'claro' | 'escuro' {
  try {
    const t = localStorage.getItem('painel-demandas-tema');
    if (t === 'claro' || t === 'escuro') return t;
  } catch { /* sem storage */ }
  if (ctxTema) return ctxTema === 'light' ? 'claro' : 'escuro';
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'escuro' : 'claro';
}

export default function App() {
  const { context, isLoading } = useMondayContext();
  const boardId = Number(context?.boardId ?? context?.boardIds?.[0] ?? BOARD_PADRAO) || BOARD_PADRAO;
  const [meta, setMeta] = useState<Meta | null>(null);
  const [dados, setDados] = useState<Demanda[] | null>(null);
  const [atualizadoEm, setAtualizadoEm] = useState(0);
  const [progresso, setProgresso] = useState(0);
  const [erro, setErro] = useState('');
  const [atualizando, setAtualizando] = useState(false);
  const [, tique] = useState(0);
  const [tema, setTema] = useState<'claro' | 'escuro' | null>(null);

  const [aba, setAba] = useState('geral');
  const [escopo, setEscopo] = useState<Escopo>('atuais');
  const [busca, setBusca] = useState('');
  const [fStatus, setFStatus] = useState('abertas');
  const [fResp, setFResp] = useState('');
  const [fPrio, setFPrio] = useState('');
  const [soAtrasadas, setSoAtrasadas] = useState(false);
  const [soComentadas, setSoComentadas] = useState(false);
  const [ordem, setOrdem] = useState<Ordem>('recentes');
  const [limite, setLimite] = useState(PAGINA);
  const [aberto, setAberto] = useState<string | null>(null);
  const listaRef = useRef<HTMLDivElement>(null);
  const emAndamento = useRef(false);
  const ultimaCarga = useRef(0);

  // Tema
  useEffect(() => { if (!isLoading && tema === null) setTema(temaInicial(context?.theme)); }, [isLoading, context?.theme, tema]);
  useEffect(() => {
    if (!tema) return;
    document.documentElement.classList.toggle('dark', tema === 'escuro');
    try { localStorage.setItem('painel-demandas-tema', tema); } catch { /* sem storage */ }
  }, [tema]);

  const carregar = async () => {
    if (emAndamento.current) return;
    emAndamento.current = true;
    setAtualizando(true); setErro(''); setProgresso(0);
    try {
      const [m, d] = await Promise.all([carregarMeta(boardId), carregarDemandas(boardId, setProgresso)]);
      const em = Date.now();
      setMeta(m); setDados(d); setAtualizadoEm(em); ultimaCarga.current = em;
      void salvarCache(boardId, { em, meta: m, dados: d });
    } catch (e) { setErro((e as Error).message); } finally { emAndamento.current = false; setAtualizando(false); }
  };

  // Abre pelo cache e busca de novo se tiver mais de 30 min; depois confere a cada minuto.
  useEffect(() => {
    if (isLoading) return;
    let vivo = true;
    void (async () => {
      const c = await lerCache(boardId);
      if (!vivo) return;
      if (c?.dados?.length && c.meta) {
        setMeta(c.meta); setDados(c.dados); setAtualizadoEm(c.em); ultimaCarga.current = c.em;
      }
      if (!c || Date.now() - c.em >= INTERVALO) void carregar();
    })();
    const t = setInterval(() => {
      tique((n) => n + 1);
      if (Date.now() - ultimaCarga.current >= INTERVALO && document.visibilityState === 'visible') void carregar();
    }, 60_000);
    return () => { vivo = false; clearInterval(t); };
  }, [boardId, isLoading]);

  // Edições feitas no painel também vão para o cache.
  useEffect(() => {
    if (meta && dados && atualizadoEm) void salvarCache(boardId, { em: atualizadoEm, meta, dados });
  }, [dados]);

  useEffect(() => setLimite(PAGINA), [aba, escopo, busca, fStatus, fResp, fPrio, soAtrasadas, soComentadas, ordem]);

  const usuarios = useMemo(() => new Map((meta?.usuarios ?? []).map((u) => [u.id, u])), [meta]);
  const noEscopo = useMemo(() => (dados ?? []).filter((d) => (escopo === 'todas' ? true : escopo === 'historico' ? d.historico : !d.historico)), [dados, escopo]);

  const filtradas = useMemo(() => {
    const q = norm(busca.trim());
    const l = noEscopo.filter((d) => {
      if (aba !== 'geral' && d.categoria !== aba) return false;
      if (fStatus === 'abertas' && STATUS_FECHADOS.includes(d.status)) return false;
      if (fStatus && fStatus !== 'abertas' && d.status !== fStatus) return false;
      if (fResp === '_sem' && d.responsaveis.length) return false;
      if (fResp && fResp !== '_sem' && !d.responsaveis.includes(fResp)) return false;
      if (fPrio && d.prioridade !== fPrio) return false;
      if (soAtrasadas && !d.atrasada) return false;
      if (soComentadas && !d.comentarios.length) return false;
      if (q) {
        const alvo = norm([d.nome, d.solicitante, d.projeto, d.colaborador, d.tipo, d.campos['long_text_mm5p1y8s']?.text, ...d.comentarios.map((c) => c.text_body)].join(' '));
        if (!q.split(/\s+/).every((t) => alvo.includes(t))) return false;
      }
      return true;
    });
    const ultimo = (d: Demanda) => d.comentarios[0]?.created_at ?? '';
    return l.sort((a, b) =>
      ordem === 'prazo' ? (a.prazo || '9999').localeCompare(b.prazo || '9999')
        : ordem === 'comentario' ? ultimo(b).localeCompare(ultimo(a))
          : (b.dataSolic || '').localeCompare(a.dataSolic || '') || b.id.localeCompare(a.id));
  }, [noEscopo, aba, busca, fStatus, fResp, fPrio, soAtrasadas, soComentadas, ordem]);

  const contagem = useMemo(() => {
    const abertas: Record<string, number> = {}, total: Record<string, number> = {};
    for (const d of noEscopo) {
      total[d.categoria] = (total[d.categoria] ?? 0) + 1;
      if (!STATUS_FECHADOS.includes(d.status)) abertas[d.categoria] = (abertas[d.categoria] ?? 0) + 1;
    }
    return { abertas, total };
  }, [noEscopo]);

  const atual = dados?.find((d) => d.id === aberto) ?? null;
  const alterar = (id: string, p: Partial<Demanda>) => setDados((l) => l?.map((d) => {
    if (d.id !== id) return d;
    const n = { ...d, ...p };
    if (p.status !== undefined) {
      n.campos = { ...n.campos, color_mm5p5n76: { ...(n.campos.color_mm5p5n76 ?? { value: null, type: 'status' }), text: p.status } };
      n.atrasada = !STATUS_FECHADOS.includes(p.status) && !!n.prazo && n.prazo < hoje();
    }
    return n;
  }) ?? null);

  // Atalhos da visão geral: aplicam o filtro e levam até a lista.
  const irPara = (f: { status?: string; atrasadas?: boolean; resp?: string; categoria?: string }) => {
    setFStatus(f.status ?? 'abertas');
    setSoAtrasadas(!!f.atrasadas);
    setFResp(f.resp ?? '');
    setFPrio(''); setSoComentadas(false); setBusca('');
    setAba(f.categoria ?? 'geral');
    requestAnimationFrame(() => listaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  if (erro && !dados) return <div className="mx-auto max-w-md p-8"><Card className="p-6 text-sm">Não foi possível carregar: {erro} <button onClick={carregar} className="ml-1 font-medium text-primary">Tentar de novo</button></Card></div>;
  if (!dados || !meta) return (
    <div className="flex h-screen flex-col items-center justify-center gap-3 text-sm text-muted-foreground">
      <RefreshCw className="h-5 w-5 animate-spin" />
      <span>Carregando demandas <span className="font-mono tabular-nums">{progresso || ''}</span></span>
    </div>
  );

  const grupos = [...new Set(CATEGORIAS.map((c) => c.grupo))];
  const statusLabels = meta.colunas['color_mm5p5n76']?.labels ?? [];
  const prioridades = [...new Set(dados.map((d) => d.prioridade).filter(Boolean))].sort();
  const respUsados = [...new Set(dados.flatMap((d) => d.responsaveis))].map((id) => usuarios.get(id) ?? { id, name: id }).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  const abertasTotal = noEscopo.filter((d) => !STATUS_FECHADOS.includes(d.status)).length;

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-border/70 bg-background/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-3 px-4 pt-4 sm:px-6">
          <img src="./capa.webp" alt="" className="h-10 w-10 rounded-xl object-cover object-[45%_35%]" />
          <div className="mr-auto min-w-0">
            <h1 className="truncate text-[17px] font-semibold tracking-tight">Demandas Operacionais</h1>
            <div className="text-xs text-muted-foreground">
              <span className="font-mono tabular-nums">{noEscopo.length}</span> no recorte · <span className="font-mono tabular-nums">{abertasTotal}</span> em aberto · {atualizando ? 'atualizando…' : `atualizado ${tempoRelativo(atualizadoEm)}`}
            </div>
          </div>
          <Segmento valor={escopo} onChange={(v) => setEscopo(v as Escopo)} opcoes={[['atuais', 'Atuais'], ['historico', 'Histórico'], ['todas', 'Todas']]} />
          <button onClick={() => setTema(tema === 'escuro' ? 'claro' : 'escuro')} title={tema === 'escuro' ? 'Modo claro' : 'Modo escuro'} className="pressionar rounded-full bg-card p-2 text-muted-foreground shadow-sm hover:text-foreground dark:ring-1 dark:ring-white/10">
            {tema === 'escuro' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          <button onClick={carregar} disabled={atualizando} className="pressionar inline-flex items-center gap-1.5 rounded-full bg-foreground px-3.5 py-2 text-sm font-medium text-background disabled:opacity-60">
            <RefreshCw className={cx('h-3.5 w-3.5', atualizando && 'animate-spin')} /> Recarregar
          </button>
        </div>
        <nav className="mx-auto mt-3 flex max-w-[1400px] gap-1 overflow-x-auto px-4 pb-3 sm:px-6 [scrollbar-width:none]">
          <Chip ativo={aba === 'geral'} onClick={() => setAba('geral')}>Visão geral</Chip>
          {grupos.map((g) => (
            <div key={g} className="flex items-center gap-1">
              <span className="ml-3 mr-1 whitespace-nowrap font-mono text-[10px] uppercase tracking-wider text-muted-foreground">{g}</span>
              {CATEGORIAS.filter((c) => c.grupo === g && (contagem.total[c.id] || ['contratacao', 'realocacao', 'progressao', 'desligamento', 'renovacao'].includes(c.id))).map((c) => (
                <Chip key={c.id} ativo={aba === c.id} onClick={() => setAba(c.id)} n={contagem.abertas[c.id]}>{c.nome}</Chip>
              ))}
            </div>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-[1400px] space-y-4 px-4 py-5 sm:px-6">
        {erro && <Card className="anim-aparecer p-3 text-sm text-danger">Falha ao atualizar: {erro}. Mostrando os dados salvos.</Card>}
        {aba === 'geral' && <VisaoGeral dados={noEscopo} usuarios={usuarios} irPara={irPara} onAbrir={setAberto} />}

        <div ref={listaRef} className="scroll-mt-32" />
        <Card className="flex flex-wrap items-center gap-2 p-2.5">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar em nome, projeto, colaborador, texto e comentários" className="w-full rounded-xl bg-muted py-2 pl-9 pr-3 text-sm outline-none placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/40" />
          </div>
          <Sel value={fStatus} onChange={setFStatus}>
            <option value="abertas">Em aberto</option>
            <option value="">Todos os status</option>
            {statusLabels.map((s) => <option key={s}>{s}</option>)}
          </Sel>
          <Sel value={fResp} onChange={setFResp}>
            <option value="">Todos os responsáveis</option>
            <option value="_sem">Sem responsável</option>
            {respUsados.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </Sel>
          <Sel value={fPrio} onChange={setFPrio}>
            <option value="">Toda prioridade</option>
            {prioridades.map((p) => <option key={p}>{p}</option>)}
          </Sel>
          <Sel value={ordem} onChange={(v) => setOrdem(v as Ordem)}>
            <option value="recentes">Mais recentes</option>
            <option value="prazo">Prazo mais próximo</option>
            <option value="comentario">Último comentário</option>
          </Sel>
          <Toggle ativo={soAtrasadas} onClick={() => setSoAtrasadas(!soAtrasadas)}>Atrasadas</Toggle>
          <Toggle ativo={soComentadas} onClick={() => setSoComentadas(!soComentadas)}>Com comentários</Toggle>
        </Card>

        <div className="px-1 text-xs text-muted-foreground"><span className="font-mono tabular-nums">{filtradas.length}</span> demanda{filtradas.length === 1 ? '' : 's'}</div>
        <div className="space-y-2">
          {filtradas.slice(0, limite).map((d) => <Linha key={d.id} d={d} usuarios={usuarios} onAbrir={() => setAberto(d.id)} />)}
          {!filtradas.length && <Card className="p-10 text-center text-sm text-muted-foreground">Nenhuma demanda com esses filtros.</Card>}
          {filtradas.length > limite && (
            <button onClick={() => setLimite(limite + PAGINA)} className="pressionar w-full rounded-2xl bg-card py-3 text-sm font-medium text-primary shadow-sm dark:ring-1 dark:ring-white/[0.06]">
              Mostrar mais <span className="font-mono tabular-nums">({filtradas.length - limite})</span>
            </button>
          )}
        </div>
      </main>

      {atual && <Detalhe d={atual} meta={meta} boardId={boardId} conta={meta.conta} onFechar={() => setAberto(null)} onAlterado={(p) => alterar(atual.id, p)} />}
    </div>
  );
}

function Segmento({ valor, onChange, opcoes }: { valor: string; onChange: (v: string) => void; opcoes: [string, string][] }) {
  return (
    <div className="flex rounded-full bg-muted p-0.5 text-sm">
      {opcoes.map(([v, r]) => (
        <button key={v} onClick={() => onChange(v)} className={cx('pressionar rounded-full px-3 py-1', valor === v ? 'bg-card font-medium shadow-sm dark:bg-white/15' : 'text-muted-foreground hover:text-foreground')}>{r}</button>
      ))}
    </div>
  );
}

function Chip({ ativo, onClick, n, children }: { ativo: boolean; onClick: () => void; n?: number; children: ReactNode }) {
  return (
    <button onClick={onClick} className={cx('pressionar inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-sm', ativo ? 'bg-foreground font-medium text-background' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}>
      {children}
      {!!n && <span className={cx('rounded-full px-1.5 font-mono text-[11px] tabular-nums', ativo ? 'bg-background/20' : 'bg-muted')}>{n}</span>}
    </button>
  );
}

function Sel({ value, onChange, children }: { value: string; onChange: (v: string) => void; children: ReactNode }) {
  return <select value={value} onChange={(e) => onChange(e.target.value)} className="rounded-xl bg-muted px-2.5 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/40">{children}</select>;
}

function Toggle({ ativo, onClick, children }: { ativo: boolean; onClick: () => void; children: ReactNode }) {
  return <button onClick={onClick} className={cx('pressionar rounded-xl px-3 py-2 text-sm', ativo ? 'bg-foreground font-medium text-background' : 'bg-muted text-muted-foreground hover:text-foreground')}>{children}</button>;
}

function Linha({ d, usuarios, onAbrir }: { d: Demanda; usuarios: Map<string, { name: string; photo?: string }>; onAbrir: () => void }) {
  const ult = d.comentarios[0];
  const extras = (DESTAQUES[d.categoria] ?? []).map(([r, c]) => {
    const f = d.campos[c];
    let t = f?.text?.trim() ?? '';
    if (f?.type === 'date') t = fmtData(t);
    if (f?.type === 'timeline' && f.value?.from) t = `${fmtData(f.value.from)} a ${fmtData(f.value.to)}`;
    return [r, t] as const;
  }).filter(([, t]) => t);
  return (
    <button onClick={onAbrir} className="anim-entrar pressionar block w-full text-left">
      <Card className="grid grid-cols-1 gap-3 p-4 hover:shadow-[0_2px_4px_rgba(0,0,0,0.05),0_8px_24px_rgba(0,0,0,0.06)] dark:hover:ring-white/15 md:grid-cols-[minmax(0,1fr)_auto]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium tracking-tight">{d.colaborador || d.nome}</span>
            {d.colaborador && <span className="text-xs text-muted-foreground">{d.nome}</span>}
            {d.historico && <span className="rounded-md bg-muted px-1.5 font-mono text-[10px] uppercase text-muted-foreground">histórico</span>}
          </div>
          <div className="mt-0.5 truncate text-xs text-muted-foreground" title={d.projeto}>
            {[d.tipo && d.categoria !== 'contratacao' && d.categoria !== 'realocacao' ? d.tipo : '', d.projeto, d.solicitante && `por ${d.solicitante}`].filter(Boolean).join(' · ')}
          </div>
          {extras.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {extras.map(([r, t]) => <span key={r} className="max-w-[260px] truncate rounded-lg bg-muted px-2 py-0.5 text-xs" title={`${r}: ${t}`}><span className="text-muted-foreground">{r}</span> {t}</span>)}
            </div>
          )}
          {ult && (
            <div className="mt-2.5 flex items-start gap-2 rounded-xl bg-muted/60 px-2.5 py-1.5 text-xs text-muted-foreground">
              <MessageSquare className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span className="line-clamp-2"><span className="font-medium text-foreground">{ult.autor}</span> · {tempoRelativo(ult.created_at)} · {ult.text_body}</span>
            </div>
          )}
        </div>
        <div className="flex flex-row flex-wrap items-center gap-3 md:flex-col md:items-end md:justify-between md:gap-1.5">
          <div className="flex items-center gap-2">
            {d.comentarios.length > 0 && <span className="inline-flex items-center gap-1 font-mono text-xs tabular-nums text-muted-foreground"><MessageSquare className="h-3.5 w-3.5" />{d.comentarios.length}</span>}
            <StatusPill status={d.status} />
          </div>
          <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums text-muted-foreground">
            <span>{fmtData(d.dataSolic)}</span>
            {d.prazo && <span className={cx(d.atrasada && 'font-semibold text-danger')}>prazo {fmtData(d.prazo)}</span>}
          </div>
          <div className="flex items-center gap-2">
            <Prioridade p={d.prioridade} />
            <div className="flex -space-x-1.5">
              {d.responsaveis.map((id) => <Avatar key={id} nome={usuarios.get(id)?.name ?? id} foto={usuarios.get(id)?.photo} />)}
            </div>
          </div>
        </div>
      </Card>
    </button>
  );
}

type IrPara = (f: { status?: string; atrasadas?: boolean; resp?: string; categoria?: string }) => void;

function VisaoGeral({ dados, usuarios, irPara, onAbrir }: { dados: Demanda[]; usuarios: Map<string, { name: string; photo?: string }>; irPara: IrPara; onAbrir: (id: string) => void }) {
  const abertas = dados.filter((d) => !STATUS_FECHADOS.includes(d.status));
  const concl = dados.filter((d) => d.status === 'Concluída');
  const noPrazo = concl.filter((d) => /no prazo|sim/i.test(d.campos['formula_mm5yk6z']?.text ?? ''));
  const atrasadas = abertas.filter((d) => d.atrasada);
  const porCat = CATEGORIAS.map((c) => {
    const l = dados.filter((d) => d.categoria === c.id);
    return { c, total: l.length, abertas: l.filter((d) => !STATUS_FECHADOS.includes(d.status)).length, atrasadas: l.filter((d) => d.atrasada).length };
  }).filter((x) => x.total);
  const maxCat = Math.max(1, ...porCat.map((x) => x.total));
  const porStatus = Object.entries(dados.reduce<Record<string, number>>((a, d) => { a[d.status || 'Sem status'] = (a[d.status || 'Sem status'] ?? 0) + 1; return a; }, {})).sort((a, b) => b[1] - a[1]);
  const porResp = Object.entries(abertas.reduce<Record<string, number>>((a, d) => { for (const r of d.responsaveis.length ? d.responsaveis : ['_sem']) a[r] = (a[r] ?? 0) + 1; return a; }, {})).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const feed = dados.flatMap((d) => d.comentarios.slice(0, 3).map((c) => ({ d, c }))).sort((a, b) => b.c.created_at.localeCompare(a.c.created_at)).slice(0, 8);

  return (
    <div className="anim-entrar space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi titulo="Total" valor={dados.length} sub="todas as situações" onClick={() => irPara({ status: '' })} />
        <Kpi titulo="Em aberto" valor={abertas.length} sub="recebidas, em validação, andamento ou paradas" onClick={() => irPara({ status: 'abertas' })} />
        <Kpi titulo="Atrasadas" valor={atrasadas.length} sub="prazo vencido e não concluídas" alerta={atrasadas.length > 0} onClick={() => irPara({ status: 'abertas', atrasadas: true })} />
        <Kpi titulo="Concluídas" valor={concl.length} sub={concl.length ? `${Math.round((noPrazo.length / concl.length) * 100)}% no prazo` : 'nenhuma ainda'} onClick={() => irPara({ status: 'Concluída' })} />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <Titulo>Por tipo de demanda</Titulo>
          <div className="space-y-1">
            {porCat.map(({ c, total, abertas: ab, atrasadas: at }) => (
              <button key={c.id} onClick={() => irPara({ categoria: c.id, status: 'abertas' })} className="pressionar group grid w-full grid-cols-[minmax(110px,160px)_minmax(0,1fr)_auto] items-center gap-3 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-muted">
                <span className="truncate">{c.nome}{c.grupo === 'Coord. de Planejamento' && <span className="ml-1 font-mono text-[10px] text-muted-foreground">PLAN</span>}</span>
                <span className="flex h-2 overflow-hidden rounded-full bg-muted group-hover:bg-background">
                  <span className="rounded-full bg-foreground transition-[width] duration-500" style={{ width: `${(ab / maxCat) * 100}%` }} />
                  <span className="bg-foreground/15" style={{ width: `${((total - ab) / maxCat) * 100}%` }} />
                </span>
                <span className="w-20 text-right font-mono text-xs tabular-nums text-muted-foreground">{ab}/{total}{at ? <span className="ml-1 text-danger">!{at}</span> : null}</span>
              </button>
            ))}
          </div>
          <div className="mt-3 px-2 text-xs text-muted-foreground">Escuro: em aberto. Claro: concluídas ou canceladas. Clique para ver as abertas do tipo.</div>
        </Card>
        <Card className="p-5">
          <Titulo>Status</Titulo>
          <div className="mb-4 flex h-2 gap-0.5 overflow-hidden rounded-full">
            {porStatus.map(([s, n]) => <span key={s} title={`${s}: ${n}`} className={COR_BARRA_STATUS[s] ?? 'bg-zinc-300'} style={{ width: `${(n / Math.max(1, dados.length)) * 100}%` }} />)}
          </div>
          <div className="space-y-0.5">
            {porStatus.map(([s, n]) => (
              <button key={s} onClick={() => irPara({ status: s === 'Sem status' ? '' : s })} className="pressionar flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-sm hover:bg-muted">
                <StatusPill status={s} /><span className="font-mono tabular-nums text-muted-foreground">{n}</span>
              </button>
            ))}
          </div>
        </Card>
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="p-5">
          <Titulo>Em aberto por responsável</Titulo>
          <div className="space-y-0.5">
            {porResp.map(([id, n]) => (
              <button key={id} onClick={() => irPara({ status: 'abertas', resp: id })} className="pressionar flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-muted">
                {id === '_sem' ? <span className="h-[22px] w-[22px] rounded-full border border-dashed border-muted-foreground/50" /> : <Avatar nome={usuarios.get(id)?.name ?? id} foto={usuarios.get(id)?.photo} />}
                <span className="flex-1 truncate">{id === '_sem' ? 'Sem responsável' : usuarios.get(id)?.name ?? id}</span>
                <span className="font-mono tabular-nums text-muted-foreground">{n}</span>
              </button>
            ))}
            {!porResp.length && <div className="px-2 text-sm text-muted-foreground">Nada em aberto.</div>}
          </div>
        </Card>
        <Card className="p-5 lg:col-span-2">
          <Titulo>Comentários recentes</Titulo>
          <div className="space-y-0.5">
            {feed.map(({ d, c }) => (
              <button key={c.id} onClick={() => onAbrir(d.id)} className="pressionar block w-full rounded-lg px-2 py-2 text-left hover:bg-muted">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Avatar nome={c.autor} size={18} />
                  <span className="font-medium text-foreground">{c.autor}</span>
                  <span className="font-mono text-[11px]">{tempoRelativo(c.created_at)}</span>
                  <span className="truncate">em {d.colaborador || d.nome}</span>
                </div>
                <div className="mt-1 line-clamp-2 pl-[26px] text-sm">{c.text_body}</div>
              </button>
            ))}
            {!feed.length && <div className="px-2 text-sm text-muted-foreground">Sem comentários no recorte.</div>}
          </div>
        </Card>
      </div>
    </div>
  );
}

function Titulo({ children }: { children: ReactNode }) {
  return <div className="mb-3 px-2 font-mono text-[11px] uppercase tracking-wider text-muted-foreground">{children}</div>;
}

function Kpi({ titulo, valor, sub, alerta, onClick }: { titulo: string; valor: number; sub?: string; alerta?: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} className="pressionar group text-left">
      <Card className="h-full p-5 hover:shadow-[0_2px_4px_rgba(0,0,0,0.05),0_8px_24px_rgba(0,0,0,0.06)] dark:hover:ring-white/15">
        <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
          <span className={cx(alerta && 'text-danger')}>{titulo}</span>
          <ChevronRight className="h-3.5 w-3.5 opacity-0 transition-opacity group-hover:opacity-100" />
        </div>
        <div className={cx('mt-2 font-mono text-4xl font-semibold tabular-nums tracking-tight', alerta && 'text-danger')}>{valor}</div>
        {sub && <div className="mt-1 text-xs text-muted-foreground">{sub}</div>}
      </Card>
    </button>
  );
}
