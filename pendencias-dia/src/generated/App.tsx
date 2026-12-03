import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, Settings, UserRound, CalendarClock, CheckSquare, AtSign, Bell, AlertTriangle, X, Plus, Trash2 } from 'lucide-react';
import { useMondayContext } from '@/context/MondayContextProvider';
import {
  PADRAO, montarResumo, store, abrirItem, colunasDoQuadro, hojeISO, estaConcluido, quemSouEu, listarMembros,
  type Resumo, type Item, type Mencao, type QuadroCfg, type Historico, type Pessoa,
} from './dados';

const DIAS = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
function dataLonga(iso: string) {
  const [a, m, d] = iso.split('-').map(Number);
  return `${DIAS[new Date(a, m - 1, d).getDay()]}, ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${a}`;
}
const curta = (iso: string | null) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '');
function quando(iso: string) {
  const d = new Date(iso);
  const dia = d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  const hoje = new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  return dia === hoje ? `hoje ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : dia;
}

function corStatus(s: string) {
  if (/parad|atras|bloq|risco|crít/i.test(s)) return 'bg-red-50 text-red-700 ring-red-200';
  if (/andamento|progresso|fazendo|execu|revis|aguard/i.test(s)) return 'bg-amber-50 text-amber-700 ring-amber-200';
  if (/não inic|nao inic|^$/i.test(s)) return 'bg-slate-100 text-slate-600 ring-slate-200';
  if (estaConcluido(s)) return 'bg-emerald-50 text-emerald-700 ring-emerald-200';
  return 'bg-blue-50 text-blue-700 ring-blue-200';
}

function Status({ s }: { s: string }) {
  return <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${corStatus(s)}`}>{s || 'Sem status'}</span>;
}

function Contador({ icone, n, rotulo, alerta }: { icone: React.ReactNode; n: number; rotulo: string; alerta?: boolean }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3">
      <div className={`rounded-lg p-2 ${alerta && n > 0 ? 'bg-red-50 text-red-600' : 'bg-muted text-muted-foreground'}`}>{icone}</div>
      <div>
        <div className="text-2xl font-semibold leading-none">{n}</div>
        <div className="mt-1 text-xs text-muted-foreground">{rotulo}</div>
      </div>
    </div>
  );
}

function Secao({ titulo, icone, total, children }: { titulo: string; icone: React.ReactNode; total?: number; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border bg-card">
      <header className="flex items-center gap-2 border-b px-4 py-3">
        <span className="text-muted-foreground">{icone}</span>
        <h2 className="text-sm font-semibold">{titulo}</h2>
        {total !== undefined && <span className="ml-auto rounded-full bg-muted px-2 text-xs text-muted-foreground">{total}</span>}
      </header>
      <div className="px-4 py-2">{children}</div>
    </section>
  );
}

const Vazio = ({ t }: { t: string }) => <p className="py-3 text-sm text-muted-foreground">{t}</p>;

function LinhaItem({ i, feito, alternar, mostrarQuadro, detalhe, rotuloMeu = 'sua', travado }: {
  i: Item; feito?: boolean; alternar?: () => void; mostrarQuadro?: boolean; detalhe?: string; rotuloMeu?: string; travado?: boolean;
}) {
  return (
    <li className="flex items-center gap-3 py-2">
      {alternar && (
        <input type="checkbox" checked={!!feito} onChange={alternar} disabled={travado} title={travado ? 'Só a própria pessoa marca' : 'Marcar como resolvido hoje'} className="h-4 w-4 shrink-0 accent-[hsl(var(--primary))]" />
      )}
      <div className={`min-w-0 flex-1 ${feito ? 'opacity-50' : ''}`}>
        <button onClick={() => abrirItem(i.id)} className={`block max-w-full truncate text-left text-sm hover:text-primary hover:underline ${feito ? 'line-through' : ''}`}>{i.nome}</button>
        <div className="truncate text-xs text-muted-foreground">
          {[mostrarQuadro ? i.quadro : null, detalhe, i.meu ? rotuloMeu : i.responsaveis || 'sem responsável'].filter(Boolean).join(' · ')}
        </div>
      </div>
      <Status s={i.status} />
    </li>
  );
}

function LinhaMencao({ m }: { m: Mencao }) {
  return (
    <li className="py-2">
      <div className="flex items-center gap-2">
        <button onClick={() => m.itemId && abrirItem(m.itemId, true)} className="min-w-0 flex-1 truncate text-left text-sm hover:text-primary hover:underline">{m.item}</button>
        {m.cancelado && <span className="shrink-0 rounded-full bg-red-50 px-2 py-0.5 text-[11px] text-red-700 ring-1 ring-inset ring-red-200">item cancelado</span>}
      </div>
      <div className="truncate text-xs text-muted-foreground">
        {m.autor}, {quando(m.quando)}{m.trecho ? ` · ${m.trecho}` : ''}{m.respondida === null ? ' · abra o item para conferir' : ''}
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

  useEffect(() => {
    lista.forEach((q) => {
      if (cols[q.id]) return;
      colunasDoQuadro(q.id).then((c) => c && setCols((x) => ({ ...x, [q.id]: c }))).catch(() => null);
    });
  }, [lista]); // eslint-disable-line react-hooks/exhaustive-deps

  const muda = (id: string, campo: keyof QuadroCfg, v: string) =>
    setLista((l) => l.map((q) => (q.id === id ? { ...q, [campo]: v || undefined } : q)));

  async function adicionar() {
    const id = novo.replace(/\D/g, '');
    if (!id || lista.some((q) => q.id === id)) return;
    setErro('');
    const c = await colunasDoQuadro(id).catch(() => null);
    if (!c) return setErro('Quadro não encontrado ou sem acesso.');
    const data = c.colunas.find((x) => /prazo/i.test(x.title) && (x.type === 'date' || x.type === 'timeline')) ?? c.colunas.find((x) => x.type === 'date' || x.type === 'timeline');
    if (!data) return setErro('O quadro não tem coluna de data ou cronograma.');
    setCols((x) => ({ ...x, [id]: c }));
    setLista((l) => [...l, {
      id,
      data: data.id,
      pessoa: c.colunas.find((x) => x.type === 'people')?.id,
      status: c.colunas.find((x) => x.type === 'status')?.id,
    }]);
    setNovo('');
  }

  const sel = (q: QuadroCfg, campo: keyof QuadroCfg, tipos: string[], opcional: boolean) => (
    <select value={(q[campo] as string) ?? ''} onChange={(e) => muda(q.id, campo, e.target.value)} className="w-full rounded-md border bg-card px-2 py-1 text-xs">
      {opcional && <option value="">(nenhuma)</option>}
      {(cols[q.id]?.colunas ?? []).filter((c) => tipos.includes(c.type)).map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
    </select>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-auto bg-black/30 p-6">
      <div className="w-full max-w-3xl rounded-xl border bg-card p-5 shadow-xl">
        <div className="mb-4 flex items-center">
          <h2 className="text-base font-semibold">Quadros acompanhados</h2>
          <button onClick={fechar} className="ml-auto rounded p-1 hover:bg-muted"><X className="h-4 w-4" /></button>
        </div>
        <p className="mb-3 text-xs text-muted-foreground">Vale para todos que abrem esta aba. Prazo pode ser coluna de data ou cronograma (usa a data final). Sem coluna de pessoa, o quadro entra só em "Prazos que vencem hoje".</p>
        <table className="w-full text-xs">
          <thead className="text-left text-muted-foreground">
            <tr><th className="py-1">Quadro</th><th>Prazo</th><th>Responsável</th><th>Status</th><th /></tr>
          </thead>
          <tbody>
            {lista.map((q) => (
              <tr key={q.id} className="border-t">
                <td className="py-2 pr-2">{cols[q.id]?.nome ?? q.id}</td>
                <td className="pr-2">{sel(q, 'data', ['date', 'timeline'], false)}</td>
                <td className="pr-2">{sel(q, 'pessoa', ['people'], true)}</td>
                <td className="pr-2">{sel(q, 'status', ['status'], true)}</td>
                <td><button onClick={() => setLista((l) => l.filter((x) => x.id !== q.id))} className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-red-600"><Trash2 className="h-4 w-4" /></button></td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-3 flex gap-2">
          <input value={novo} onChange={(e) => setNovo(e.target.value)} placeholder="ID ou link do quadro" className="flex-1 rounded-md border px-2 py-1.5 text-sm" />
          <button onClick={adicionar} className="flex items-center gap-1 rounded-md border px-3 text-sm hover:bg-muted"><Plus className="h-4 w-4" /> Adicionar</button>
        </div>
        {erro && <p className="mt-2 text-xs text-red-600">{erro}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <button onClick={() => setLista(PADRAO)} className="mr-auto text-xs text-muted-foreground hover:underline">Voltar ao padrão</button>
          <button onClick={fechar} className="rounded-md border px-3 py-1.5 text-sm hover:bg-muted">Cancelar</button>
          <button onClick={() => salvar(lista)} className="rounded-md bg-primary px-3 py-1.5 text-sm text-primary-foreground">Salvar</button>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const { isLoading } = useMondayContext();
  const [cfg, setCfg] = useState<QuadroCfg[] | null>(null);
  const [resumo, setResumo] = useState<Resumo | null>(null);
  const [historico, setHistorico] = useState<Historico[]>([]);
  const [feitos, setFeitos] = useState<string[]>([]);
  const [dia, setDia] = useState(hojeISO());
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState('');
  const [config, setConfig] = useState(false);
  const [eu, setEu] = useState<(Pessoa & { admin: boolean }) | null>(null);
  const [membros, setMembros] = useState<Pessoa[]>([]);
  const [alvo, setAlvo] = useState<Pessoa | null>(null);
  const [busca, setBusca] = useState('');
  const hoje = hojeISO();
  const ehHoje = dia === hoje;

  const atualizar = useCallback(async (c: QuadroCfg[], quem: Pessoa & { admin?: boolean }, de: Pessoa) => {
    setCarregando(true);
    setErro('');
    try {
      const r = await montarResumo(c, quem, de);
      setResumo(r);
      setDia(r.data);
      setFeitos(await store.feitos(r.usuario.id, r.data));
      if (r.proprio) await store.guardar(r);
      setHistorico(await store.historico(r.usuario.id));
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    if (isLoading) return;
    (async () => {
      try {
        const [c, quem] = await Promise.all([store.config(), quemSouEu()]);
        const usar = c?.length ? c : PADRAO;
        setCfg(usar);
        setEu(quem);
        setAlvo(quem);
        if (quem.admin) listarMembros().then(setMembros).catch(() => null);
        void atualizar(usar, quem, quem);
      } catch (e) {
        setErro((e as Error).message);
      }
    })();
  }, [isLoading, atualizar]);

  function verPessoa(p: Pessoa) {
    if (!eu?.admin || !cfg) return;
    setAlvo(p);
    setBusca('');
    void atualizar(cfg, eu, p);
  }
  const recarregar = () => eu && alvo && atualizar(cfg ?? PADRAO, eu, alvo);

  async function verDia(d: string) {
    if (!resumo) return;
    if (d === hoje) { setDia(d); return void recarregar(); }
    const uid = resumo.usuario.id;
    const r = await store.resumo(uid, d);
    if (r) { setResumo(r); setDia(d); setFeitos(await store.feitos(uid, d)); }
  }

  function alternar(id: string) {
    if (!resumo || !resumo.proprio) return;
    const n = feitos.includes(id) ? feitos.filter((x) => x !== id) : [...feitos, id];
    setFeitos(n);
    void store.salvarFeitos(resumo.usuario.id, dia, n);
  }

  const primeiro = resumo?.usuario.nome.split(' ')[0] ?? '';
  const rotuloMeu = resumo?.proprio === false ? primeiro : 'sua';
  const grupos = useMemo(() => agrupar(resumo?.prazosHoje ?? []), [resumo]);
  const naoLidas = resumo?.mencoes.filter((m) => !m.lida) ?? [];
  const lidas = resumo?.mencoes.filter((m) => m.lida) ?? [];

  if (!resumo) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-3 text-sm text-muted-foreground">
        {erro ? <><AlertTriangle className="h-6 w-6 text-red-500" /><p>{erro}</p><button onClick={() => (eu && alvo ? recarregar() : window.location.reload())} className="rounded-md border px-3 py-1.5 hover:bg-muted">Tentar de novo</button></>
          : <><RefreshCw className="h-5 w-5 animate-spin" /><p>Montando suas pendências do dia…</p></>}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-5">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <h1 className="text-lg font-semibold">{dataLonga(resumo.data)}</h1>
          <p className="text-xs text-muted-foreground">{resumo.usuario.nome} · atualizado às {new Date(resumo.geradoEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <select value={dia} onChange={(e) => verDia(e.target.value)} className="rounded-md border bg-card px-2 py-1.5 text-sm">
            <option value={hoje}>Hoje</option>
            {historico.filter((h) => h.data !== hoje).map((h) => <option key={h.data} value={h.data}>{curta(h.data)}/{h.data.slice(0, 4)} · {h.prazos} prazos · {h.mencoes} menções</option>)}
          </select>
          <button onClick={recarregar} disabled={carregando} className="flex items-center gap-1.5 rounded-md border bg-card px-3 py-1.5 text-sm hover:bg-muted disabled:opacity-60">
            <RefreshCw className={`h-4 w-4 ${carregando ? 'animate-spin' : ''}`} /> Atualizar
          </button>
          {eu?.admin && <button onClick={() => setConfig(true)} title="Quadros acompanhados" className="rounded-md border bg-card p-1.5 hover:bg-muted"><Settings className="h-4 w-4" /></button>}
        </div>
      </div>

      {eu?.admin && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card px-4 py-2.5">
          <UserRound className="h-4 w-4 text-muted-foreground" />
          <span className="text-sm text-muted-foreground">Ver pendências de</span>
          <input
            list="membros"
            value={busca}
            onChange={(e) => {
              const v = e.target.value;
              setBusca(v);
              const p = membros.find((m) => m.nome === v);
              if (p) verPessoa(p);
            }}
            placeholder={alvo?.nome ?? 'Buscar membro'}
            className="min-w-[16rem] flex-1 rounded-md border bg-card px-2 py-1 text-sm"
          />
          <datalist id="membros">{membros.map((m) => <option key={m.id} value={m.nome} />)}</datalist>
          {!resumo.proprio && eu && <button onClick={() => verPessoa(eu)} className="rounded-md border px-3 py-1 text-sm hover:bg-muted">Voltar para as minhas</button>}
        </div>
      )}

      {!ehHoje && <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-800">Você está vendo o registro salvo de {curta(dia)}. Escolha "Hoje" para atualizar.</div>}
      {erro && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">{erro}</div>}
      {resumo.avisos.map((a) => <div key={a} className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-800">{a}</div>)}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Contador icone={<CalendarClock className="h-5 w-5" />} n={resumo.prazosHoje.length} rotulo="prazos hoje" />
        <Contador icone={<CheckSquare className="h-5 w-5" />} n={resumo.minhasHoje.length} rotulo={resumo.proprio ? "atividades suas hoje" : `atividades de ${primeiro} hoje`} />
        <Contador icone={<AlertTriangle className="h-5 w-5" />} n={resumo.atrasadas.length} rotulo={resumo.proprio ? "suas atrasadas" : "atrasadas"} alerta />
        <Contador icone={<AtSign className="h-5 w-5" />} n={resumo.mencoes.length} rotulo="menções para responder" alerta />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Secao titulo="Prazos que vencem hoje" icone={<CalendarClock className="h-4 w-4" />} total={resumo.prazosHoje.length}>
          {grupos.length === 0 ? <Vazio t="Nenhum prazo vence hoje nos quadros acompanhados." /> : grupos.map((g) => (
            <div key={g.quadroId} className="py-1">
              <a href={`https://fgvdgpe-projetos.monday.com/boards/${g.quadroId}`} target="_blank" rel="noreferrer" className="text-xs font-semibold text-muted-foreground hover:text-primary">{g.quadro}</a>
              <ul className="divide-y">{g.itens.map((i) => <LinhaItem key={i.id} i={i} feito={feitos.includes(i.id)} alternar={() => alternar(i.id)} rotuloMeu={rotuloMeu} travado={!resumo.proprio} />)}</ul>
            </div>
          ))}
        </Secao>

        <Secao titulo={resumo.proprio ? "Minhas atividades" : `Atividades de ${primeiro}`} icone={<CheckSquare className="h-4 w-4" />} total={resumo.minhasHoje.length + resumo.atrasadas.length + resumo.proximas.length}>
          {resumo.minhasHoje.length + resumo.atrasadas.length + resumo.proximas.length === 0 && <Vazio t={resumo.proprio ? "Nada atribuído a você com prazo próximo." : `Nada atribuído a ${primeiro} com prazo próximo.`} />}
          {resumo.minhasHoje.length > 0 && (
            <ul className="divide-y">{resumo.minhasHoje.map((i) => <LinhaItem key={i.id} i={i} mostrarQuadro feito={feitos.includes(i.id)} alternar={() => alternar(i.id)} rotuloMeu={rotuloMeu} travado={!resumo.proprio} />)}</ul>
          )}
          {resumo.atrasadas.length > 0 && (
            <>
              <p className="mt-3 text-xs font-semibold text-red-600">Atrasadas</p>
              <ul className="divide-y">{resumo.atrasadas.map((i) => <LinhaItem key={i.id} i={i} mostrarQuadro detalhe={`prazo ${curta(i.prazo)}`} feito={feitos.includes(i.id)} alternar={() => alternar(i.id)} rotuloMeu={rotuloMeu} travado={!resumo.proprio} />)}</ul>
            </>
          )}
          {resumo.proximas.length > 0 && (
            <>
              <p className="mt-3 text-xs font-semibold text-muted-foreground">Prazo nos próximos 3 dias</p>
              <ul className="divide-y">{resumo.proximas.map((i) => <LinhaItem key={i.id} i={i} mostrarQuadro detalhe={`prazo ${curta(i.prazo)}`} feito={feitos.includes(i.id)} alternar={() => alternar(i.id)} rotuloMeu={rotuloMeu} travado={!resumo.proprio} />)}</ul>
            </>
          )}
        </Secao>

        <Secao titulo="Menções para responder" icone={<AtSign className="h-4 w-4" />} total={resumo.mencoes.length}>
          {!resumo.proprio && (
            <p className="py-2 text-xs text-amber-700">
              {resumo.notifEm
                ? `A monday só mostra as notificações para a própria pessoa. Este é o registro de quando ${primeiro} abriu o app (${new Date(resumo.notifEm).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}).`
                : `A monday só mostra as notificações para a própria pessoa. ${primeiro} ainda não abriu este app, então não há registro.`}
            </p>
          )}
          {resumo.mencoes.length === 0 && (resumo.proprio || resumo.notifEm) && <Vazio t="Nenhuma menção pendente nos últimos 14 dias." />}
          {naoLidas.length > 0 && (<><p className="mt-1 text-xs font-semibold text-red-600">Não visualizadas</p><ul className="divide-y">{naoLidas.map((m) => <LinhaMencao key={m.id} m={m} />)}</ul></>)}
          {lidas.length > 0 && (<><p className="mt-3 text-xs font-semibold text-muted-foreground">Visualizadas, sem resposta</p><ul className="divide-y">{lidas.map((m) => <LinhaMencao key={m.id} m={m} />)}</ul></>)}
          {resumo.respondidas > 0 && <p className="mt-2 text-xs text-muted-foreground">{resumo.respondidas} menções já respondidas ficaram de fora.</p>}
        </Secao>

        <Secao titulo="Outras notificações não lidas" icone={<Bell className="h-4 w-4" />} total={resumo.outras.total}>
          {resumo.outras.total === 0 ? <Vazio t="Nenhuma outra notificação não lida." /> : (
            <ul className="space-y-2 py-1 text-sm">
              <li>{resumo.outras.total} atualizações em itens que você acompanha{resumo.outras.porAutor.length ? ` · ${resumo.outras.porAutor.slice(0, 4).map((a) => `${a.nome.split(' ')[0]} (${a.n})`).join(', ')}` : ''}</li>
              {resumo.outras.itens.length > 0 && (
                <li className="flex flex-wrap gap-x-3 gap-y-1">
                  {resumo.outras.itens.map((i) => <button key={i.id} onClick={() => abrirItem(i.id, true)} className="max-w-[16rem] truncate text-left text-xs text-primary hover:underline" title={`${i.quadro} · ${i.nome}`}>{i.nome}</button>)}
                </li>
              )}
            </ul>
          )}
          {resumo.outras.sistema > 0 && <p className="pb-1 text-xs text-muted-foreground">{resumo.outras.sistema} avisos de sistema e automação ignorados.</p>}
        </Secao>
      </div>

      {config && cfg && (
        <Configuracao cfg={cfg} fechar={() => setConfig(false)} salvar={async (c) => {
          setConfig(false);
          setCfg(c);
          await store.salvarConfig(c);
          if (eu && alvo) void atualizar(c, eu, alvo);
        }} />
      )}
    </div>
  );
}
