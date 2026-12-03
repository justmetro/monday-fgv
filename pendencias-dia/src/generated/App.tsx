import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  CalendarRange, RefreshCw, Settings, UserRound, CalendarClock, CheckSquare, AtSign, Bell, AlertTriangle, X, Plus, Trash2,
  ArrowUpRight, Check, History, Inbox,
} from 'lucide-react';
import { useMondayContext } from '@/context/MondayContextProvider';
import {
  PADRAO, montarResumo, store, abrirItem, colunasDoQuadro, hojeISO, somaDias, estaConcluido, quemSouEu, listarMembros,
  type Resumo, type Item, type Mencao, type QuadroCfg, type Historico, type Pessoa,
} from './dados';

type Eu = Pessoa & { admin: boolean };
type TipoPeriodo = 'hoje' | 'prox7' | 'ult7' | 'custom';
type Periodo = { tipo: TipoPeriodo; de: string; ate: string };
function periodoDe(tipo: TipoPeriodo, custom?: { de: string; ate: string }): Periodo {
  const h = hojeISO();
  if (tipo === 'prox7') return { tipo, de: h, ate: somaDias(h, 6) };
  if (tipo === 'ult7') return { tipo, de: somaDias(h, -6), ate: h };
  if (tipo === 'custom' && custom) return { tipo, de: custom.de <= custom.ate ? custom.de : custom.ate, ate: custom.de <= custom.ate ? custom.ate : custom.de };
  return { tipo: 'hoje', de: h, ate: h };
}
const OPCOES_PERIODO: { tipo: TipoPeriodo; rotulo: string }[] = [
  { tipo: 'hoje', rotulo: 'Hoje' },
  { tipo: 'prox7', rotulo: 'Próximos 7 dias' },
  { tipo: 'ult7', rotulo: 'Últimos 7 dias' },
  { tipo: 'custom', rotulo: 'Personalizado' },
];

const DIAS = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
function dataLonga(iso: string) {
  const [a, m, d] = iso.split('-').map(Number);
  return `${DIAS[new Date(a, m - 1, d).getDay()]}, ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${a}`;
}
const curta = (iso: string | null) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '');
const hora = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
function quando(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return hojeISO() === `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    ? `hoje ${hora(iso)}`
    : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}
const iniciais = (nome: string) => nome.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase() || '?';
const primeiroNome = (nome: string) => nome.split(' ')[0] ?? nome;

const TONS = {
  vermelho: 'bg-red-50 text-red-700 ring-red-200 dark:bg-red-500/15 dark:text-red-300 dark:ring-red-500/25',
  ambar: 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/25',
  cinza: 'bg-slate-100 text-slate-600 ring-slate-200 dark:bg-slate-500/15 dark:text-slate-300 dark:ring-slate-500/25',
  verde: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/25',
  azul: 'bg-blue-50 text-blue-700 ring-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:ring-blue-500/25',
  violeta: 'bg-violet-50 text-violet-700 ring-violet-200 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-500/25',
};
function tomStatus(s: string) {
  if (estaConcluido(s)) return TONS.verde;
  if (/parad|atras|bloq|risco|crít|crit/i.test(s)) return TONS.vermelho;
  if (/andamento|progresso|fazendo|execu|revis|aguard/i.test(s)) return TONS.ambar;
  if (!s || /n[ãa]o inic|a iniciar/i.test(s)) return TONS.cinza;
  return TONS.azul;
}

function Pilula({ tom, children }: { tom: string; children: ReactNode }) {
  return <span className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${tom}`}>{children}</span>;
}

function Contador({ icone, n, rotulo, tom }: { icone: ReactNode; n: number; rotulo: string; tom: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border bg-card p-4 shadow-sm shadow-black/[0.02]">
      <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ring-1 ring-inset ${n > 0 ? tom : TONS.cinza}`}>{icone}</div>
      <div className="min-w-0">
        <div className="text-2xl font-semibold tabular-nums leading-none">{n}</div>
        <div className="mt-1 truncate text-xs text-muted-foreground">{rotulo}</div>
      </div>
    </div>
  );
}

function Secao({ titulo, icone, tom, total, children }: { titulo: string; icone: ReactNode; tom: string; total?: number; children: ReactNode }) {
  return (
    <section className="flex flex-col rounded-2xl border bg-card shadow-sm shadow-black/[0.02]">
      <header className="flex items-center gap-2.5 px-4 pb-2 pt-4">
        <span className={`grid h-7 w-7 place-items-center rounded-lg ring-1 ring-inset ${tom}`}>{icone}</span>
        <h2 className="text-sm font-semibold">{titulo}</h2>
        {total !== undefined && <span className="ml-auto rounded-full bg-muted px-2 py-0.5 text-xs tabular-nums text-muted-foreground">{total}</span>}
      </header>
      <div className="px-2 pb-3">{children}</div>
    </section>
  );
}

const Subtitulo = ({ children, tom = 'text-muted-foreground' }: { children: ReactNode; tom?: string }) => (
  <p className={`px-2 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wide ${tom}`}>{children}</p>
);

const Vazio = ({ t }: { t: string }) => (
  <div className="flex items-center gap-2 px-2 py-4 text-sm text-muted-foreground"><Inbox className="h-4 w-4" />{t}</div>
);

function Caixa({ marcado, onClick, travado }: { marcado: boolean; onClick?: () => void; travado?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={travado}
      title={travado ? 'Só a própria pessoa marca, e só no dia atual' : marcado ? 'Desmarcar' : 'Marcar como resolvido hoje'}
      className={`grid h-[18px] w-[18px] shrink-0 place-items-center rounded-md border transition ${marcado ? 'border-primary bg-primary text-primary-foreground' : 'bg-card hover:border-primary'} disabled:cursor-not-allowed disabled:opacity-50`}
    >
      {marcado && <Check className="h-3 w-3" strokeWidth={3} />}
    </button>
  );
}

function LinhaItem({ i, feito, alternar, mostrarQuadro, detalhe, rotuloMeu, travado, tomDetalhe }: {
  i: Item; feito: boolean; alternar: () => void; mostrarQuadro?: boolean; detalhe?: string; rotuloMeu: string; travado: boolean; tomDetalhe?: string;
}) {
  return (
    <li className="group flex items-center gap-3 rounded-xl px-2 py-2 transition hover:bg-muted/70">
      <Caixa marcado={feito} onClick={alternar} travado={travado} />
      <div className={`min-w-0 flex-1 ${feito ? 'opacity-50' : ''}`}>
        <button onClick={() => abrirItem(i.id)} className={`flex max-w-full items-center gap-1 text-left text-sm font-medium ${feito ? 'line-through' : ''}`}>
          <span className="truncate group-hover:text-primary">{i.nome}</span>
          <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground opacity-0 transition group-hover:opacity-100" />
        </button>
        <div className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
          {detalhe && <span className={`shrink-0 font-medium ${tomDetalhe ?? ''}`}>{detalhe}</span>}
          <span className="truncate">{[mostrarQuadro ? i.quadro : null, i.meu ? rotuloMeu : i.responsaveis || 'sem responsável'].filter(Boolean).join(' · ')}</span>
        </div>
      </div>
      <Pilula tom={tomStatus(i.status)}>{i.status || 'Sem status'}</Pilula>
    </li>
  );
}

function LinhaMencao({ m }: { m: Mencao }) {
  return (
    <li className="group flex gap-3 rounded-xl px-2 py-2 transition hover:bg-muted/70">
      <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-muted text-[11px] font-semibold text-muted-foreground">{iniciais(m.autor)}</div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <button onClick={() => m.itemId && abrirItem(m.itemId, true)} disabled={!m.itemId} className="min-w-0 flex-1 truncate text-left text-sm font-medium group-hover:text-primary disabled:group-hover:text-inherit">{m.item}</button>
          {m.cancelado && <Pilula tom={TONS.vermelho}>item cancelado</Pilula>}
        </div>
        <div className="mt-0.5 text-xs text-muted-foreground">
          <span className="font-medium text-foreground/80">{m.autor || 'Alguém'}</span>, {quando(m.quando)}
          {m.respondida === null && ' · abra o item para conferir'}
        </div>
        {m.trecho && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{m.trecho}</p>}
      </div>
    </li>
  );
}

function agrupar(itens: Item[]) {
  const g = new Map<string, { quadro: string; quadroId: string; itens: Item[] }>();
  for (const i of itens) {
    if (!g.has(i.quadroId)) g.set(i.quadroId, { quadro: i.quadro, quadroId: i.quadroId, itens: [] });
    g.get(i.quadroId)!.itens.push(i);
  }
  return [...g.values()];
}

function Configuracao({ cfg, fechar, salvar }: { cfg: QuadroCfg[]; fechar: () => void; salvar: (c: QuadroCfg[]) => void }) {
  const [lista, setLista] = useState(cfg);
  const [cols, setCols] = useState<Record<string, { nome: string; colunas: { id: string; title: string; type: string }[] }>>({});
  const [novo, setNovo] = useState('');
  const [erro, setErro] = useState('');
  const pedidos = useRef(new Set<string>());

  useEffect(() => {
    lista.forEach((q) => {
      if (pedidos.current.has(q.id)) return;
      pedidos.current.add(q.id);
      colunasDoQuadro(q.id).then((c) => c && setCols((x) => ({ ...x, [q.id]: c }))).catch(() => pedidos.current.delete(q.id));
    });
  }, [lista]);

  const muda = (id: string, campo: keyof QuadroCfg, v: string) =>
    setLista((l) => l.map((q) => (q.id === id ? { ...q, [campo]: v || undefined } : q)));

  async function adicionar() {
    const m = novo.match(/boards\/(\d+)/) ?? novo.match(/(\d{6,})/);
    const id = m?.[1] ?? '';
    if (!id) return setErro('Informe o ID ou o link do quadro.');
    if (lista.some((q) => q.id === id)) return setErro('Esse quadro já está na lista.');
    setErro('');
    const c = await colunasDoQuadro(id).catch(() => null);
    if (!c) return setErro('Quadro não encontrado ou sem acesso.');
    const datas = c.colunas.filter((x) => x.type === 'date' || x.type === 'timeline');
    const data = datas.find((x) => /prazo/i.test(x.title)) ?? datas[0];
    if (!data) return setErro('O quadro não tem coluna de data ou cronograma.');
    pedidos.current.add(id);
    setCols((x) => ({ ...x, [id]: c }));
    setLista((l) => [...l, { id, data: data.id, pessoa: c.colunas.find((x) => x.type === 'people')?.id, status: c.colunas.find((x) => x.type === 'status')?.id }]);
    setNovo('');
  }

  const sel = (q: QuadroCfg, campo: keyof QuadroCfg, tipos: string[], opcional: boolean) => {
    const opcoes = (cols[q.id]?.colunas ?? []).filter((c) => tipos.includes(c.type));
    const atual = q[campo] as string | undefined;
    return (
      <select value={atual ?? ''} onChange={(e) => muda(q.id, campo, e.target.value)} className="w-full rounded-lg border bg-card px-2 py-1.5 text-xs">
        {opcional && <option value="">(nenhuma)</option>}
        {atual && !opcoes.some((o) => o.id === atual) && <option value={atual}>{cols[q.id] ? `${atual} (não encontrada)` : 'carregando…'}</option>}
        {opcoes.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
      </select>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-auto bg-black/40 p-6 backdrop-blur-[2px]" onClick={fechar}>
      <div className="w-full max-w-3xl rounded-2xl border bg-card p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-1 flex items-center">
          <h2 className="text-base font-semibold">Quadros acompanhados</h2>
          <button onClick={fechar} className="ml-auto rounded-lg p-1 hover:bg-muted"><X className="h-4 w-4" /></button>
        </div>
        <p className="mb-4 text-xs text-muted-foreground">Vale para todos que abrem esta aba. O prazo pode ser uma coluna de data ou de cronograma (usa a data final). Sem coluna de responsável, o quadro entra só em "Prazos que vencem hoje".</p>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="text-left text-muted-foreground">
              <tr><th className="py-1 font-medium">Quadro</th><th className="font-medium">Prazo</th><th className="font-medium">Responsável</th><th className="font-medium">Status</th><th /></tr>
            </thead>
            <tbody>
              {lista.map((q) => (
                <tr key={q.id} className="border-t">
                  <td className="max-w-[12rem] truncate py-2 pr-2 font-medium">{cols[q.id]?.nome ?? q.id}</td>
                  <td className="pr-2">{sel(q, 'data', ['date', 'timeline'], false)}</td>
                  <td className="pr-2">{sel(q, 'pessoa', ['people'], true)}</td>
                  <td className="pr-2">{sel(q, 'status', ['status'], true)}</td>
                  <td><button onClick={() => setLista((l) => l.filter((x) => x.id !== q.id))} className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-red-500"><Trash2 className="h-4 w-4" /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-3 flex gap-2">
          <input value={novo} onChange={(e) => setNovo(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && adicionar()} placeholder="ID ou link do quadro" className="flex-1 rounded-lg border bg-card px-3 py-1.5 text-sm" />
          <button onClick={adicionar} className="flex items-center gap-1 rounded-lg border px-3 text-sm hover:bg-muted"><Plus className="h-4 w-4" /> Adicionar</button>
        </div>
        {erro && <p className="mt-2 text-xs text-red-500">{erro}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <button onClick={() => setLista(PADRAO)} className="mr-auto text-xs text-muted-foreground hover:underline">Voltar ao padrão</button>
          <button onClick={fechar} className="rounded-lg border px-3 py-1.5 text-sm hover:bg-muted">Cancelar</button>
          <button onClick={() => salvar(lista)} disabled={!lista.length} className="rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground disabled:opacity-50">Salvar</button>
        </div>
      </div>
    </div>
  );
}

function Carregando() {
  return (
    <div className="mx-auto max-w-6xl space-y-4 p-5">
      <div className="esqueleto h-16 rounded-2xl" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="esqueleto h-[74px] rounded-2xl" />)}</div>
      <div className="grid gap-4 lg:grid-cols-2">{[0, 1, 2, 3].map((i) => <div key={i} className="esqueleto h-56 rounded-2xl" />)}</div>
    </div>
  );
}

function SeletorPessoa({ membros, alvo, eu, escolher }: { membros: Pessoa[]; alvo: Pessoa; eu: Eu; escolher: (p: Pessoa) => void }) {
  const [busca, setBusca] = useState('');
  const [aberto, setAberto] = useState(false);
  const filtrados = useMemo(() => {
    const t = busca.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
    return membros.filter((m) => m.nome.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().includes(t)).slice(0, 30);
  }, [busca, membros]);
  return (
    <div className="relative flex flex-wrap items-center gap-2">
      <UserRound className="h-4 w-4 text-muted-foreground" />
      <span className="text-sm text-muted-foreground">Ver pendências de</span>
      <div className="relative min-w-[16rem] flex-1 sm:flex-none">
        <input
          value={busca}
          onChange={(e) => { setBusca(e.target.value); setAberto(true); }}
          onFocus={() => setAberto(true)}
          onBlur={() => setTimeout(() => setAberto(false), 150)}
          placeholder={alvo.nome}
          className="w-full rounded-lg border bg-card px-3 py-1.5 text-sm placeholder:text-foreground"
        />
        {aberto && (
          <ul className="absolute left-0 right-0 top-full z-40 mt-1 max-h-72 overflow-auto rounded-xl border bg-card p-1 shadow-xl">
            {filtrados.length === 0 && <li className="px-3 py-2 text-sm text-muted-foreground">{membros.length ? 'Ninguém com esse nome.' : 'Carregando membros…'}</li>}
            {filtrados.map((m) => (
              <li key={m.id}>
                <button
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => { escolher(m); setBusca(''); setAberto(false); }}
                  className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-muted ${m.id === alvo.id ? 'text-primary' : ''}`}
                >
                  <span className="grid h-6 w-6 place-items-center rounded-full bg-muted text-[10px] font-semibold text-muted-foreground">{iniciais(m.nome)}</span>
                  <span className="truncate">{m.nome}</span>
                  {m.id === eu.id && <span className="ml-auto text-xs text-muted-foreground">você</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {alvo.id !== eu.id && <button onClick={() => escolher(eu)} className="rounded-lg border px-3 py-1.5 text-sm hover:bg-muted">Voltar para as minhas</button>}
    </div>
  );
}

export default function App() {
  const { context, isLoading } = useMondayContext();
  const [cfg, setCfg] = useState<QuadroCfg[] | null>(null);
  const [resumo, setResumo] = useState<Resumo | null>(null);
  const [historico, setHistorico] = useState<Historico[]>([]);
  const [feitos, setFeitos] = useState<string[]>([]);
  const [dia, setDia] = useState(hojeISO());
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState('');
  const [config, setConfig] = useState(false);
  const [eu, setEu] = useState<Eu | null>(null);
  const [membros, setMembros] = useState<Pessoa[]>([]);
  const [alvo, setAlvo] = useState<Pessoa | null>(null);
  const [periodo, setPeriodo] = useState<Periodo>(() => periodoDe('hoje'));
  const [custom, setCustom] = useState(() => ({ de: hojeISO(), ate: somaDias(hojeISO(), 6) }));
  const pedido = useRef(0);
  const iniciou = useRef(false);

  // Tema da monday (light, dark ou black).
  const tema = String(context?.theme ?? 'light');
  useEffect(() => {
    const el = document.documentElement;
    el.classList.toggle('dark', tema === 'dark' || tema === 'black');
    el.classList.toggle('preto', tema === 'black');
  }, [tema]);

  const atualizar = useCallback(async (c: QuadroCfg[], quem: Eu, de: Pessoa, per: Periodo = periodoDe('hoje')) => {
    const meu = ++pedido.current;
    setCarregando(true);
    setErro('');
    try {
      const r = await montarResumo(c, quem, de, per.tipo === 'hoje' ? undefined : { de: per.de, ate: per.ate });
      if (meu !== pedido.current) return; // chegou uma resposta mais nova
      const [f] = await Promise.all([store.feitos(r.usuario.id, r.data), r.proprio && r.de === r.data && r.ate === r.data ? store.guardar(r) : Promise.resolve()]);
      const h = await store.historico(r.usuario.id);
      if (meu !== pedido.current) return;
      setResumo(r);
      setDia(r.data);
      setFeitos(f);
      setHistorico(h);
    } catch (e) {
      if (meu === pedido.current) setErro((e as Error).message);
    } finally {
      if (meu === pedido.current) setCarregando(false);
    }
  }, []);

  useEffect(() => {
    if (isLoading || iniciou.current) return;
    iniciou.current = true;
    (async () => {
      try {
        const [c, quem] = await Promise.all([store.config(), quemSouEu()]);
        const usar = c?.length ? c : PADRAO;
        setCfg(usar);
        setEu(quem);
        setAlvo(quem);
        if (quem.admin) listarMembros().then(setMembros).catch(() => null);
        await atualizar(usar, quem, quem);
      } catch (e) {
        setErro((e as Error).message);
      }
    })();
  }, [isLoading, atualizar]);

  const recarregar = (per: Periodo = periodo.tipo === 'custom' ? periodo : periodoDe(periodo.tipo)) => {
    if (!eu || !alvo) return;
    setPeriodo(per);
    void atualizar(cfg ?? PADRAO, eu, alvo, per);
  };
  const escolherPeriodo = (tipo: TipoPeriodo) => {
    if (tipo === 'custom') { setPeriodo({ ...periodoDe('custom', custom) }); return; }
    recarregar(periodoDe(tipo));
  };

  function verPessoa(p: Pessoa) {
    if (!eu || !cfg || (!eu.admin && p.id !== eu.id)) return;
    setAlvo(p);
    void atualizar(cfg, eu, p, periodo);
  }

  async function verDia(d: string) {
    if (!resumo) return;
    if (d === hojeISO()) return recarregar(periodoDe('hoje'));
    const uid = resumo.usuario.id;
    const meu = ++pedido.current;
    setCarregando(false);
    const [r, f] = await Promise.all([store.resumo(uid, d), store.feitos(uid, d)]);
    if (meu !== pedido.current) return;
    if (r) { setResumo({ ...r, proprio: resumo.proprio }); setDia(d); setFeitos(f); }
    else setErro(`Não há registro salvo de ${curta(d)}.`);
  }

  const hoje = hojeISO();
  const ehHoje = dia === hoje;
  const travado = !resumo?.proprio || !ehHoje;

  function alternar(id: string) {
    if (!resumo || travado) return;
    const n = feitos.includes(id) ? feitos.filter((x) => x !== id) : [...feitos, id];
    setFeitos(n);
    void store.salvarFeitos(resumo.usuario.id, dia, n);
  }

  const grupos = useMemo(() => agrupar(resumo?.prazosHoje ?? []), [resumo]);
  const progresso = useMemo(() => {
    if (!resumo) return { total: 0, feitos: 0 };
    const ids = new Set([...resumo.prazosHoje.filter((i) => i.meu), ...resumo.minhasHoje, ...resumo.atrasadas].map((i) => i.id));
    return { total: ids.size, feitos: [...ids].filter((id) => feitos.includes(id)).length };
  }, [resumo, feitos]);

  if (!resumo) {
    if (!erro) return <Carregando />;
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-3 p-6 text-center text-sm text-muted-foreground">
        <AlertTriangle className="h-6 w-6 text-red-500" />
        <p className="max-w-md">{erro}</p>
        <button onClick={() => (eu && alvo ? recarregar() : window.location.reload())} className="rounded-lg border px-3 py-1.5 hover:bg-muted">Tentar de novo</button>
      </div>
    );
  }

  const primeiro = primeiroNome(resumo.usuario.nome);
  const deRes = resumo.de ?? resumo.data;
  const ateRes = resumo.ate ?? resumo.data;
  const ehDia = deRes === ateRes;
  const rotuloPer = ehDia ? (deRes === resumo.data ? 'hoje' : `em ${curta(deRes)}`) : `de ${curta(deRes)} a ${curta(ateRes)}`;
  const detalheData = (i: Item) => (ehDia ? undefined : curta(i.prazo));
  const rotuloMeu = resumo.proprio ? 'sua' : primeiro;
  const pFeitos = (id: string) => feitos.includes(id);
  const naoLidas = resumo.mencoes.filter((m) => !m.lida);
  const lidas = resumo.mencoes.filter((m) => m.lida);
  const totalMinhas = resumo.minhasHoje.length + resumo.atrasadas.length + resumo.proximas.length;
  const linha = (i: Item, extra: Partial<Parameters<typeof LinhaItem>[0]> = {}) => (
    <LinhaItem key={i.id} i={i} feito={pFeitos(i.id)} alternar={() => alternar(i.id)} rotuloMeu={rotuloMeu} travado={travado} {...extra} />
  );

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-5">
      <div className="rounded-2xl border bg-card p-4 shadow-sm shadow-black/[0.02]">
        <div className="flex flex-wrap items-start gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-primary">Pendências do dia</p>
            <h1 className="mt-0.5 text-xl font-semibold">{dataLonga(resumo.data)}</h1>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {resumo.proprio ? resumo.usuario.nome : `Vendo as pendências de ${resumo.usuario.nome}`} · atualizado às {hora(resumo.geradoEm)}
            </p>
          </div>
          <div className="ml-auto flex items-center gap-2">
            {ehDia && <label className="flex items-center gap-1.5 rounded-lg border bg-card px-2 py-1.5 text-sm">
              <History className="h-4 w-4 text-muted-foreground" />
              <select value={dia} onChange={(e) => verDia(e.target.value)} className="bg-transparent outline-none">
                <option value={hoje}>Hoje</option>
                {historico.filter((h) => h.data !== hoje).map((h) => (
                  <option key={h.data} value={h.data}>{curta(h.data)} · {h.prazos} prazos · {h.mencoes} menções</option>
                ))}
              </select>
            </label>}
            <button onClick={() => recarregar()} disabled={carregando} className="flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground transition hover:opacity-90 disabled:opacity-60">
              <RefreshCw className={`h-4 w-4 ${carregando ? 'animate-spin' : ''}`} /> Atualizar
            </button>
            {eu?.admin && (
              <button onClick={() => setConfig(true)} title="Quadros acompanhados" className="rounded-lg border bg-card p-2 hover:bg-muted"><Settings className="h-4 w-4" /></button>
            )}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <CalendarRange className="h-4 w-4 text-muted-foreground" />
          <div className="flex flex-wrap rounded-lg bg-muted p-0.5">
            {OPCOES_PERIODO.map((o) => (
              <button
                key={o.tipo}
                onClick={() => escolherPeriodo(o.tipo)}
                className={`rounded-md px-3 py-1 text-sm transition ${periodo.tipo === o.tipo ? 'bg-card font-medium shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
              >
                {o.rotulo}
              </button>
            ))}
          </div>
          {periodo.tipo === 'custom' && (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <input type="date" value={custom.de} onChange={(e) => setCustom((c) => ({ ...c, de: e.target.value }))} className="rounded-lg border bg-card px-2 py-1" />
              <span className="text-muted-foreground">até</span>
              <input type="date" value={custom.ate} onChange={(e) => setCustom((c) => ({ ...c, ate: e.target.value }))} className="rounded-lg border bg-card px-2 py-1" />
              <button
                onClick={() => custom.de && custom.ate && recarregar(periodoDe('custom', custom))}
                disabled={!custom.de || !custom.ate || carregando}
                className="rounded-lg bg-primary px-3 py-1 font-medium text-primary-foreground disabled:opacity-50"
              >
                Aplicar
              </button>
            </div>
          )}
          {!ehDia && <span className="text-xs text-muted-foreground">Mostrando {rotuloPer}</span>}
        </div>

        {progresso.total > 0 && ehHoje && (
          <div className="mt-4 flex items-center gap-3">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-primary transition-all duration-500" style={{ width: `${(progresso.feitos / progresso.total) * 100}%` }} />
            </div>
            <span className="text-xs tabular-nums text-muted-foreground">{progresso.feitos} de {progresso.total} resolvidas</span>
          </div>
        )}

        {eu?.admin && alvo && (
          <div className="mt-4 border-t pt-3">
            <SeletorPessoa membros={membros} alvo={alvo} eu={eu} escolher={verPessoa} />
          </div>
        )}
      </div>

      {!ehHoje && (
        <div className={`rounded-xl px-4 py-2 text-sm ring-1 ring-inset ${TONS.ambar}`}>
          Registro salvo de {curta(dia)}. As marcações ficam travadas. Escolha "Hoje" para atualizar.
        </div>
      )}
      {erro && <div className={`rounded-xl px-4 py-2 text-sm ring-1 ring-inset ${TONS.vermelho}`}>{erro}</div>}
      {resumo.avisos.map((a) => <div key={a} className={`rounded-xl px-4 py-2 text-xs ring-1 ring-inset ${TONS.ambar}`}>{a}</div>)}

      <div className={`grid grid-cols-2 gap-3 transition-opacity md:grid-cols-4 ${carregando ? 'opacity-60' : ''}`}>
        <Contador icone={<CalendarClock className="h-5 w-5" />} n={resumo.prazosHoje.length} rotulo={`prazos ${rotuloPer}`} tom={TONS.azul} />
        <Contador icone={<CheckSquare className="h-5 w-5" />} n={resumo.minhasHoje.length} rotulo={resumo.proprio ? `atividades suas ${rotuloPer}` : `atividades de ${primeiro} ${rotuloPer}`} tom={TONS.violeta} />
        <Contador icone={<AlertTriangle className="h-5 w-5" />} n={resumo.atrasadas.length} rotulo="atrasadas" tom={TONS.vermelho} />
        <Contador icone={<AtSign className="h-5 w-5" />} n={resumo.mencoes.length} rotulo="menções para responder" tom={TONS.ambar} />
      </div>

      <div className={`grid gap-4 transition-opacity lg:grid-cols-2 ${carregando ? 'opacity-60' : ''}`}>
        <Secao titulo={rotuloPer === 'hoje' ? "Prazos que vencem hoje" : `Prazos ${rotuloPer}`} icone={<CalendarClock className="h-4 w-4" />} tom={TONS.azul} total={resumo.prazosHoje.length}>
          {grupos.length === 0 ? <Vazio t={`Nenhum prazo ${rotuloPer} nos quadros acompanhados.`} /> : grupos.map((g) => (
            <div key={g.quadroId}>
              <a href={`https://fgvdgpe-projetos.monday.com/boards/${g.quadroId}`} target="_blank" rel="noreferrer" className="flex items-center gap-1 px-2 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground hover:text-primary">
                {g.quadro}<ArrowUpRight className="h-3 w-3" />
              </a>
              <ul>{g.itens.map((i) => linha(i, { detalhe: detalheData(i) }))}</ul>
            </div>
          ))}
        </Secao>

        <Secao titulo={resumo.proprio ? 'Minhas atividades' : `Atividades de ${primeiro}`} icone={<CheckSquare className="h-4 w-4" />} tom={TONS.violeta} total={totalMinhas}>
          {totalMinhas === 0 && <Vazio t={resumo.proprio ? `Nada atribuído a você com prazo ${rotuloPer}.` : `Nada atribuído a ${primeiro} com prazo ${rotuloPer}.`} />}
          {resumo.minhasHoje.length > 0 && (<><Subtitulo>{rotuloPer === 'hoje' ? 'Vence hoje' : `Prazo ${rotuloPer}`}</Subtitulo><ul>{resumo.minhasHoje.map((i) => linha(i, { mostrarQuadro: true, detalhe: detalheData(i) }))}</ul></>)}
          {resumo.atrasadas.length > 0 && (
            <><Subtitulo tom="text-red-500">{ehDia ? 'Atrasadas' : 'Atrasadas antes do período'}</Subtitulo><ul>{resumo.atrasadas.map((i) => linha(i, { mostrarQuadro: true, detalhe: `venceu ${curta(i.prazo)}`, tomDetalhe: 'text-red-500' }))}</ul></>
          )}
          {resumo.proximas.length > 0 && (
            <><Subtitulo>Próximos 3 dias</Subtitulo><ul>{resumo.proximas.map((i) => linha(i, { mostrarQuadro: true, detalhe: `prazo ${curta(i.prazo)}` }))}</ul></>
          )}
        </Secao>

        <Secao titulo="Menções para responder" icone={<AtSign className="h-4 w-4" />} tom={TONS.ambar} total={resumo.mencoes.length}>
          {!resumo.proprio && (
            <p className={`mx-2 mb-1 mt-1 rounded-lg px-3 py-2 text-xs ring-1 ring-inset ${TONS.ambar}`}>
              {resumo.notifEm
                ? `A monday só mostra as notificações para a própria pessoa. Este é o registro de quando ${primeiro} abriu o app (${new Date(resumo.notifEm).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}).`
                : `A monday só mostra as notificações para a própria pessoa. ${primeiro} ainda não abriu este app, então não há registro.`}
            </p>
          )}
          {resumo.mencoes.length === 0 && (resumo.proprio || resumo.notifEm) && <Vazio t="Nenhuma menção pendente nos últimos 14 dias." />}
          {naoLidas.length > 0 && (<><Subtitulo tom="text-red-500">Não visualizadas</Subtitulo><ul>{naoLidas.map((m) => <LinhaMencao key={m.id} m={m} />)}</ul></>)}
          {lidas.length > 0 && (<><Subtitulo>Visualizadas, sem resposta</Subtitulo><ul>{lidas.map((m) => <LinhaMencao key={m.id} m={m} />)}</ul></>)}
          {resumo.respondidas > 0 && <p className="px-2 pt-2 text-xs text-muted-foreground">{resumo.respondidas} menções já respondidas ficaram de fora.</p>}
        </Secao>

        <Secao titulo="Outras notificações não lidas" icone={<Bell className="h-4 w-4" />} tom={TONS.cinza} total={resumo.outras.total}>
          {resumo.outras.total === 0 ? (
            (resumo.proprio || resumo.notifEm) && <Vazio t="Nenhuma outra notificação não lida." />
          ) : (
            <div className="space-y-3 px-2 py-1">
              <p className="text-sm">{resumo.outras.total} atualizações em itens acompanhados</p>
              {resumo.outras.porAutor.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {resumo.outras.porAutor.slice(0, 6).map((a) => (
                    <span key={a.nome} className="inline-flex items-center gap-1.5 rounded-full bg-muted py-0.5 pl-0.5 pr-2 text-xs">
                      <span className="grid h-5 w-5 place-items-center rounded-full bg-card text-[9px] font-semibold">{iniciais(a.nome)}</span>
                      {primeiroNome(a.nome)} <span className="tabular-nums text-muted-foreground">{a.n}</span>
                    </span>
                  ))}
                </div>
              )}
              {resumo.outras.itens.length > 0 && (
                <ul className="-mx-2">
                  {resumo.outras.itens.map((i) => (
                    <li key={i.id}>
                      <button onClick={() => abrirItem(i.id, true)} className="group flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-muted/70">
                        <span className="min-w-0 flex-1 truncate text-sm group-hover:text-primary">{i.nome}</span>
                        <span className="max-w-[40%] shrink-0 truncate text-xs text-muted-foreground">{i.quadro}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {resumo.outras.sistema > 0 && <p className="px-2 pt-2 text-xs text-muted-foreground">{resumo.outras.sistema} avisos de sistema e automação ignorados.</p>}
        </Secao>
      </div>

      {config && cfg && (
        <Configuracao cfg={cfg} fechar={() => setConfig(false)} salvar={async (c) => {
          setConfig(false);
          setCfg(c);
          await store.salvarConfig(c);
          if (eu && alvo) void atualizar(c, eu, alvo, periodo);
        }} />
      )}
    </div>
  );
}
