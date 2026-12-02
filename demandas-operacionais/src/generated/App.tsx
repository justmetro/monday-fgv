import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, Inbox, MessageSquare, RefreshCw, Search } from 'lucide-react';
import { useMondayContext } from '@/context/MondayContextProvider';
import { BOARD_PADRAO, CATEGORIAS, STATUS_FECHADOS } from './config';
import { carregarDemandas, carregarMeta, type Demanda, type Meta } from './api';
import { Avatar, COR_BARRA_STATUS, Card, Prioridade, StatusPill, cx, fmtData, tempoRelativo } from './ui';
import { Detalhe } from './Detalhe';

type Escopo = 'atuais' | 'historico' | 'todas';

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

export default function App() {
  const { context } = useMondayContext();
  const boardId = Number(context?.boardId ?? context?.boardIds?.[0] ?? BOARD_PADRAO) || BOARD_PADRAO;
  const [meta, setMeta] = useState<Meta | null>(null);
  const [dados, setDados] = useState<Demanda[] | null>(null);
  const [progresso, setProgresso] = useState(0);
  const [erro, setErro] = useState('');
  const [atualizando, setAtualizando] = useState(false);

  const [aba, setAba] = useState('geral');
  const [escopo, setEscopo] = useState<Escopo>('atuais');
  const [busca, setBusca] = useState('');
  const [fStatus, setFStatus] = useState('abertas');
  const [fResp, setFResp] = useState('');
  const [fPrio, setFPrio] = useState('');
  const [soAtrasadas, setSoAtrasadas] = useState(false);
  const [soComentadas, setSoComentadas] = useState(false);
  const [ordem, setOrdem] = useState<'recentes' | 'prazo' | 'comentario'>('recentes');
  const [aberto, setAberto] = useState<string | null>(null);

  const carregar = async () => {
    setAtualizando(true); setErro('');
    try {
      const [m, d] = await Promise.all([carregarMeta(boardId), carregarDemandas(boardId, setProgresso)]);
      setMeta(m); setDados(d);
    } catch (e) { setErro((e as Error).message); } finally { setAtualizando(false); }
  };
  useEffect(() => { if (context) void carregar(); }, [boardId, !!context]);

  const usuarios = useMemo(() => new Map((meta?.usuarios ?? []).map((u) => [u.id, u])), [meta]);

  const noEscopo = useMemo(() => (dados ?? []).filter((d) => (escopo === 'todas' ? true : escopo === 'historico' ? d.historico : !d.historico)), [dados, escopo]);

  const filtradas = useMemo(() => {
    const q = norm(busca.trim());
    let l = noEscopo.filter((d) => {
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
    l = [...l].sort((a, b) =>
      ordem === 'prazo' ? (a.prazo || '9999').localeCompare(b.prazo || '9999')
        : ordem === 'comentario' ? ultimo(b).localeCompare(ultimo(a))
          : (b.dataSolic || '').localeCompare(a.dataSolic || '') || b.id.localeCompare(a.id));
    return l;
  }, [noEscopo, aba, busca, fStatus, fResp, fPrio, soAtrasadas, soComentadas, ordem]);

  const contagem = useMemo(() => {
    const c: Record<string, number> = {};
    for (const d of noEscopo) if (!STATUS_FECHADOS.includes(d.status)) c[d.categoria] = (c[d.categoria] ?? 0) + 1;
    return c;
  }, [noEscopo]);
  const totalPorCat = useMemo(() => {
    const c: Record<string, number> = {};
    for (const d of noEscopo) c[d.categoria] = (c[d.categoria] ?? 0) + 1;
    return c;
  }, [noEscopo]);

  const atual = dados?.find((d) => d.id === aberto) ?? null;
  const alterar = (id: string, p: Partial<Demanda>) => setDados((l) => l?.map((d) => (d.id === id ? { ...d, ...p, atrasada: (p.status ?? d.status) !== 'Concluída' && (p.status ?? d.status) !== 'Cancelada' && !!d.prazo && d.prazo < new Date().toISOString().slice(0, 10) } : d)) ?? null);

  if (erro && !dados) return <div className="p-8"><Card className="p-6 text-sm text-rose-700">Não foi possível carregar: {erro} <button onClick={carregar} className="ml-2 underline">Tentar de novo</button></Card></div>;
  if (!dados || !meta) return <div className="flex h-screen items-center justify-center text-sm text-muted-foreground">Carregando demandas{progresso ? ` (${progresso})` : ''}...</div>;

  const grupos = [...new Set(CATEGORIAS.map((c) => c.grupo))];
  const statusLabels = meta.colunas['color_mm5p5n76']?.labels ?? [];
  const prioridades = [...new Set(dados.map((d) => d.prioridade).filter(Boolean))].sort();
  const respUsados = [...new Set(dados.flatMap((d) => d.responsaveis))].map((id) => usuarios.get(id) ?? { id, name: id }).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

  return (
    <div className="min-h-screen">
      <div className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur">
        <div className="flex flex-wrap items-center gap-3 px-5 pt-4">
          <img src="./capa.webp" alt="" className="h-11 w-11 rounded-xl object-cover object-[45%_35%] ring-1 ring-border" />
          <div className="mr-auto">
            <h1 className="text-lg font-semibold">Demandas Operacionais de Projetos</h1>
            <div className="text-xs text-muted-foreground">{noEscopo.length} demandas no recorte · {noEscopo.filter((d) => !STATUS_FECHADOS.includes(d.status)).length} em aberto</div>
          </div>
          <div className="flex rounded-lg bg-muted p-0.5 text-sm">
            {(['atuais', 'historico', 'todas'] as Escopo[]).map((e) => (
              <button key={e} onClick={() => setEscopo(e)} className={cx('rounded-md px-3 py-1', escopo === e ? 'bg-card font-medium shadow-sm' : 'text-muted-foreground')}>
                {e === 'atuais' ? 'Atuais' : e === 'historico' ? 'Histórico' : 'Todas'}
              </button>
            ))}
          </div>
          <button onClick={carregar} disabled={atualizando} title="Atualizar" className="rounded-md border border-border p-2 text-muted-foreground hover:bg-muted disabled:opacity-50">
            <RefreshCw className={cx('h-4 w-4', atualizando && 'animate-spin')} />
          </button>
        </div>
        <nav className="mt-3 flex gap-5 overflow-x-auto px-5 text-sm">
          <Tab ativo={aba === 'geral'} onClick={() => setAba('geral')}>Visão geral</Tab>
          {grupos.map((g) => (
            <div key={g} className="flex items-end gap-3 border-l border-border pl-4">
              <span className="pb-2 text-[11px] uppercase tracking-wide text-muted-foreground">{g}</span>
              {CATEGORIAS.filter((c) => c.grupo === g && (totalPorCat[c.id] || ['contratacao', 'realocacao', 'progressao', 'desligamento', 'renovacao'].includes(c.id))).map((c) => (
                <Tab key={c.id} ativo={aba === c.id} onClick={() => setAba(c.id)}>
                  {c.nome}{contagem[c.id] ? <span className="ml-1.5 rounded-full bg-muted px-1.5 text-xs text-muted-foreground">{contagem[c.id]}</span> : null}
                </Tab>
              ))}
            </div>
          ))}
        </nav>
      </div>

      <main className="space-y-4 p-5">
        {erro && <Card className="p-3 text-sm text-rose-700">{erro}</Card>}
        {aba === 'geral' && <VisaoGeral dados={noEscopo} usuarios={usuarios} onCategoria={setAba} onAbrir={setAberto} />}

        <Card className="flex flex-wrap items-center gap-2 p-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome, projeto, colaborador, texto ou comentário" className="w-full rounded-md border border-border bg-background py-2 pl-8 pr-3 text-sm outline-none focus:border-primary" />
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
          <Sel value={ordem} onChange={(v) => setOrdem(v as typeof ordem)}>
            <option value="recentes">Mais recentes</option>
            <option value="prazo">Prazo mais próximo</option>
            <option value="comentario">Último comentário</option>
          </Sel>
          <Toggle ativo={soAtrasadas} onClick={() => setSoAtrasadas(!soAtrasadas)}>Atrasadas</Toggle>
          <Toggle ativo={soComentadas} onClick={() => setSoComentadas(!soComentadas)}>Com comentários</Toggle>
        </Card>

        <div className="text-xs text-muted-foreground">{filtradas.length} demanda{filtradas.length === 1 ? '' : 's'}</div>
        <div className="space-y-2">
          {filtradas.map((d) => <Linha key={d.id} d={d} usuarios={usuarios} onAbrir={() => setAberto(d.id)} />)}
          {!filtradas.length && <Card className="p-8 text-center text-sm text-muted-foreground">Nenhuma demanda com esses filtros.</Card>}
        </div>
      </main>

      {atual && <Detalhe d={atual} meta={meta} boardId={boardId} conta={meta.conta} onFechar={() => setAberto(null)} onAlterado={(p) => alterar(atual.id, p)} />}
    </div>
  );
}

function Tab({ ativo, onClick, children }: { ativo: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className={cx('whitespace-nowrap border-b-2 pb-2 transition-colors', ativo ? 'border-primary font-medium text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground')}>
      {children}
    </button>
  );
}

function Sel({ value, onChange, children }: { value: string; onChange: (v: string) => void; children: React.ReactNode }) {
  return <select value={value} onChange={(e) => onChange(e.target.value)} className="rounded-md border border-border bg-background px-2 py-2 text-sm">{children}</select>;
}

function Toggle({ ativo, onClick, children }: { ativo: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button onClick={onClick} className={cx('rounded-md border px-3 py-2 text-sm', ativo ? 'border-primary bg-accent text-primary' : 'border-border text-muted-foreground')}>{children}</button>;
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
    <button onClick={onAbrir} className="block w-full text-left">
      <Card className="grid grid-cols-1 gap-3 p-3.5 transition-shadow hover:shadow-md md:grid-cols-[minmax(0,1fr)_auto]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{d.colaborador || d.nome}</span>
            {d.colaborador && <span className="text-xs text-muted-foreground">{d.nome}</span>}
            {d.historico && <span className="rounded bg-muted px-1.5 text-[11px] text-muted-foreground">histórico</span>}
          </div>
          <div className="mt-0.5 truncate text-xs text-muted-foreground" title={d.projeto}>
            {[d.tipo && d.categoria !== 'contratacao' && d.categoria !== 'realocacao' ? d.tipo : '', d.projeto, d.solicitante && `por ${d.solicitante}`].filter(Boolean).join(' · ')}
          </div>
          {extras.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {extras.map(([r, t]) => <span key={r} className="max-w-[260px] truncate rounded-md bg-muted px-2 py-0.5 text-xs" title={`${r}: ${t}`}><span className="text-muted-foreground">{r}:</span> {t}</span>)}
            </div>
          )}
          {ult && (
            <div className="mt-2 flex items-start gap-1.5 text-xs text-muted-foreground">
              <MessageSquare className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span className="line-clamp-2"><span className="font-medium text-foreground">{ult.autor}</span> {tempoRelativo(ult.created_at)}: {ult.text_body}</span>
            </div>
          )}
        </div>
        <div className="flex flex-row flex-wrap items-center gap-3 md:flex-col md:items-end md:gap-1.5">
          <div className="flex items-center gap-2">
            {d.comentarios.length > 0 && <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><MessageSquare className="h-3.5 w-3.5" />{d.comentarios.length}</span>}
            <StatusPill status={d.status} />
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>Solic. {fmtData(d.dataSolic)}</span>
            {d.prazo && <span className={cx(d.atrasada && 'font-medium text-rose-600')}>Prazo {fmtData(d.prazo)}</span>}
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

function VisaoGeral({ dados, usuarios, onCategoria, onAbrir }: { dados: Demanda[]; usuarios: Map<string, { name: string; photo?: string }>; onCategoria: (c: string) => void; onAbrir: (id: string) => void }) {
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
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icone={<Inbox className="h-4 w-4" />} titulo="Total" valor={dados.length} />
        <Kpi icone={<Clock className="h-4 w-4" />} titulo="Em aberto" valor={abertas.length} />
        <Kpi icone={<AlertTriangle className="h-4 w-4" />} titulo="Atrasadas" valor={atrasadas.length} destaque={atrasadas.length > 0} />
        <Kpi icone={<CheckCircle2 className="h-4 w-4" />} titulo="Concluídas" valor={concl.length} sub={concl.length ? `${Math.round((noPrazo.length / concl.length) * 100)}% no prazo` : undefined} />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="p-4 lg:col-span-2">
          <div className="mb-3 text-sm font-semibold">Por tipo de demanda</div>
          <div className="space-y-2">
            {porCat.map(({ c, total, abertas: ab, atrasadas: at }) => (
              <button key={c.id} onClick={() => onCategoria(c.id)} className="grid w-full grid-cols-[150px_minmax(0,1fr)_90px] items-center gap-3 text-left text-sm hover:opacity-80">
                <span className="truncate">{c.nome}<span className="ml-1 text-xs text-muted-foreground">{c.grupo === 'Coord. de Planejamento' ? 'Plan.' : ''}</span></span>
                <span className="flex h-2.5 overflow-hidden rounded-full bg-muted">
                  <span className="bg-primary" style={{ width: `${(ab / maxCat) * 100}%` }} />
                  <span className="bg-primary/25" style={{ width: `${((total - ab) / maxCat) * 100}%` }} />
                </span>
                <span className="text-right text-xs text-muted-foreground">{ab} / {total}{at ? <span className="ml-1 text-rose-600">· {at}!</span> : null}</span>
              </button>
            ))}
          </div>
          <div className="mt-3 text-xs text-muted-foreground">Barra escura: em aberto. Clara: concluídas ou canceladas. Clique para abrir a aba.</div>
        </Card>
        <Card className="p-4">
          <div className="mb-3 text-sm font-semibold">Status</div>
          <div className="mb-3 flex h-3 overflow-hidden rounded-full bg-muted">
            {porStatus.map(([s, n]) => <span key={s} title={`${s}: ${n}`} className={COR_BARRA_STATUS[s] ?? 'bg-slate-300'} style={{ width: `${(n / Math.max(1, dados.length)) * 100}%` }} />)}
          </div>
          <div className="space-y-1.5">
            {porStatus.map(([s, n]) => <div key={s} className="flex items-center justify-between text-sm"><StatusPill status={s} /><span className="text-muted-foreground">{n}</span></div>)}
          </div>
        </Card>
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="p-4">
          <div className="mb-3 text-sm font-semibold">Em aberto por responsável</div>
          <div className="space-y-2">
            {porResp.map(([id, n]) => (
              <div key={id} className="flex items-center gap-2 text-sm">
                {id === '_sem' ? <span className="h-[22px] w-[22px] rounded-full bg-muted" /> : <Avatar nome={usuarios.get(id)?.name ?? id} foto={usuarios.get(id)?.photo} />}
                <span className="flex-1 truncate">{id === '_sem' ? 'Sem responsável' : usuarios.get(id)?.name ?? id}</span>
                <span className="text-muted-foreground">{n}</span>
              </div>
            ))}
            {!porResp.length && <div className="text-sm text-muted-foreground">Nada em aberto.</div>}
          </div>
        </Card>
        <Card className="p-4 lg:col-span-2">
          <div className="mb-3 text-sm font-semibold">Comentários recentes</div>
          <div className="divide-y divide-border">
            {feed.map(({ d, c }) => (
              <button key={c.id} onClick={() => onAbrir(d.id)} className="block w-full py-2 text-left hover:bg-muted/50">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">{c.autor}</span>
                  <span>{tempoRelativo(c.created_at)}</span>
                  <span className="truncate">em {d.colaborador || d.nome}</span>
                </div>
                <div className="mt-0.5 line-clamp-2 text-sm">{c.text_body}</div>
              </button>
            ))}
            {!feed.length && <div className="py-2 text-sm text-muted-foreground">Sem comentários no recorte.</div>}
          </div>
        </Card>
      </div>
    </div>
  );
}

function Kpi({ icone, titulo, valor, sub, destaque }: { icone: React.ReactNode; titulo: string; valor: number; sub?: string; destaque?: boolean }) {
  return (
    <Card className="p-4">
      <div className={cx('flex items-center gap-1.5 text-xs', destaque ? 'text-rose-600' : 'text-muted-foreground')}>{icone}{titulo}</div>
      <div className={cx('mt-1 text-2xl font-semibold', destaque && 'text-rose-600')}>{valor}</div>
      {sub && <div className="text-xs text-muted-foreground">{sub}</div>}
    </Card>
  );
}
