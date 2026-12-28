import { useEffect, useMemo, useState } from 'react';
import { Moon, Sun, Play, RotateCw, Check, AlertTriangle, ArrowUpRight, Pencil, Trash2, Plus, X } from 'lucide-react';
import { useMondayContext } from '@/context/MondayContextProvider';
import { Previa, GerarMes, Historico } from './server/recorrentes';
import { SalvarModelo, CriarModelo, ListarUsuarios } from './server/edicao';

type SubPlano = { id: string; nome: string; inicio: number | null; duracao: number | null; de: string | null; ate: string | null; pessoas: number[] };
type Usuario = { id: number; nome: string };
type Plano = { modeloId: string; nome: string; responsavel: string; de: string | null; ate: string | null; subitens: SubPlano[]; semData: number; existente: { id: string; url: string } | null };
type PreviaR = { mes: string; rotulo: string; inicio: string; uteis: string[]; planos: Plano[]; hoje: string };
type Exec = { em: string; origem: string; mes: string; criados: { nome: string }[]; pulados: { nome: string; motivo: string }[] };

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const nomeMes = (m: string) => `${MESES[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`;
const br = (d: string | null) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : '--/--');
const diaN = (d: string) => Date.parse(`${d}T12:00:00Z`) / 86400000;
const nomeBase = (n: string) => n.replace(/\s*\[[^\]]+\]\s*$/, '');
const mesmaLista = (a: number[], b: number[]) => [...a].sort().join() === [...b].sort().join();
const primeiroNome = (n: string) => n.split(' ')[0];

function mesesOpcoes() {
  const h = new Date(Date.now() - 3 * 3600000);
  return [0, 1, 2].map((k) => new Date(Date.UTC(h.getUTCFullYear(), h.getUTCMonth() + k, 1)).toISOString().slice(0, 7));
}

function useTema() {
  const { context } = useMondayContext();
  const [escolha, setEscolha] = useState<'claro' | 'escuro' | null>(() => {
    try { return (localStorage.getItem('pc-tema') as 'claro' | 'escuro' | null) ?? null; } catch { return null; }
  });
  const doMonday = (context?.theme as string | undefined) ?? 'light';
  const escuro = escolha ? escolha === 'escuro' : doMonday !== 'light';
  useEffect(() => { document.documentElement.classList.toggle('dark', escuro); }, [escuro]);
  const alternar = () => {
    const novo = escuro ? 'claro' : 'escuro';
    setEscolha(novo);
    try { localStorage.setItem('pc-tema', novo); } catch { /* sem armazenamento */ }
  };
  return { escuro, alternar };
}

function Linha({ plano }: { plano: Plano }) {
  const com = plano.subitens.filter((s) => s.de && s.ate);
  if (!plano.de || !plano.ate || !com.length) return null;
  const ini = diaN(plano.de), total = diaN(plano.ate) - ini + 1;
  return (
    <div className="mt-4 space-y-1.5">
      {plano.subitens.map((s, i) => {
        const l = s.de ? ((diaN(s.de) - ini) / total) * 100 : 0;
        const w = s.de && s.ate ? ((diaN(s.ate) - diaN(s.de) + 1) / total) * 100 : 0;
        return (
          <div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)_3.5rem] items-center gap-3 text-[13px]">
            <span className="truncate" title={s.nome}>{s.nome}</span>
            <div className="relative h-2 rounded-full bg-muted">
              {s.de && <div className="barra absolute inset-y-0 rounded-full bg-foreground/80" style={{ left: `${l}%`, width: `${Math.max(w, 3)}%`, animationDelay: `${120 + i * 40}ms` }} />}
            </div>
            <span className="text-right font-mono text-[12px] tabular-nums text-muted-foreground">{s.de ? br(s.de) : 'sem data'}</span>
          </div>
        );
      })}
    </div>
  );
}

type LinhaEd = { id?: string; nome: string; inicio: number | null; duracao: number | null; pessoas: number[]; removido?: boolean };

function CardModelo({ plano, uteis, usuarios, atraso, onSalvo }: { plano: Plano; uteis: string[]; usuarios: Usuario[]; atraso: number; onSalvo: () => void }) {
  const nomeDe = (id: number) => usuarios.find((u) => u.id === id)?.nome ?? `#${id}`;
  const equipeAtual = [...new Set(plano.subitens.flatMap((s) => s.pessoas))];
  const [equipe, setEquipe] = useState<number[]>([]);
  const [editando, setEditando] = useState(false);
  const [nome, setNome] = useState(nomeBase(plano.nome));
  const [linhas, setLinhas] = useState<LinhaEd[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');

  function abrir() {
    setNome(nomeBase(plano.nome));
    setLinhas(plano.subitens.map((s) => ({ id: s.id, nome: s.nome, inicio: s.inicio, duracao: s.duracao, pessoas: [...s.pessoas] })));
    setEquipe(equipeAtual);
    setErro(''); setEditando(true);
  }
  const mudar = (i: number, p: Partial<LinhaEd>) => setLinhas((ls) => ls.map((l, j) => (j === i ? { ...l, ...p } : l)));
  const adicionarNaEquipe = (id: number) => {
    if (!id || equipe.includes(id)) return;
    setEquipe((e) => [...e, id]);
    setLinhas((ls) => ls.map((l) => ({ ...l, pessoas: [...l.pessoas, id] })));
  };
  const tirarDaEquipe = (id: number) => {
    setEquipe((e) => e.filter((x) => x !== id));
    setLinhas((ls) => ls.map((l) => ({ ...l, pessoas: l.pessoas.filter((x) => x !== id) })));
  };
  const todosEmTodas = () => setLinhas((ls) => ls.map((l) => ({ ...l, pessoas: [...equipe] })));
  const alternarPessoa = (i: number, id: number) => setLinhas((ls) => ls.map((l, j) => (j !== i ? l : { ...l, pessoas: l.pessoas.includes(id) ? l.pessoas.filter((x) => x !== id) : [...l.pessoas, id] })));
  const idxDe = (d: string) => { const i = uteis.findIndex((u) => u >= d); return i < 0 ? uteis.length - 1 : i; };
  const idxAte = (d: string) => { let i = -1; uteis.forEach((u, j) => { if (u <= d) i = j; }); return Math.max(i, 0); };
  const dataDe = (l: LinhaEd) => (l.inicio ? uteis[l.inicio - 1] ?? '' : '');
  const dataAte = (l: LinhaEd) => (l.inicio && l.duracao ? uteis[l.inicio + l.duracao - 2] ?? '' : '');

  async function salvar() {
    setSalvando(true); setErro('');
    try {
      const orig = new Map(plano.subitens.map((s) => [s.id, s]));
      const subitens = linhas.filter((l) => l.id && !l.removido).map((l) => {
        const o = orig.get(l.id!)!;
        return { id: l.id!, ...(l.nome.trim() !== o.nome ? { nome: l.nome.trim() } : {}), ...(l.inicio !== o.inicio ? { inicio: l.inicio } : {}), ...(l.duracao !== o.duracao ? { duracao: l.duracao } : {}), ...(!mesmaLista(l.pessoas, o.pessoas) ? { pessoas: l.pessoas } : {}) };
      }).filter((x) => Object.keys(x).length > 1);
      const novos = linhas.filter((l) => !l.id && !l.removido && l.nome.trim()).map((l) => ({ nome: l.nome.trim(), inicio: l.inicio, duracao: l.duracao, pessoas: l.pessoas }));
      const excluir = linhas.filter((l) => l.id && l.removido).map((l) => l.id!);
      if (excluir.length && !window.confirm(`Excluir ${excluir.length} etapa(s) do modelo?`)) { setSalvando(false); return; }
      await SalvarModelo({ data: { id: plano.modeloId, ...(nome.trim() !== nomeBase(plano.nome) ? { nome: nome.trim() } : {}), subitens, novos, excluir } });
      setEditando(false);
      onSalvo();
    } catch (e) { setErro((e as Error).message); }
    setSalvando(false);
  }

  const campo = 'w-full rounded-md border bg-background px-2 py-1.5 text-[13px] outline-none focus:border-foreground/40';

  return (
    <article className="card entrar rounded-[var(--radius-lg)] bg-card p-5" style={{ animationDelay: `${atraso}ms` }}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          {editando
            ? <input value={nome} onChange={(e) => setNome(e.target.value)} className={`${campo} text-[15px] font-semibold`} />
            : <h2 className="truncate text-[17px] font-semibold tracking-tight">{nomeBase(plano.nome)}</h2>}
          <p className="mt-0.5 text-[13px] text-muted-foreground">{plano.responsavel || 'Sem responsável'}</p>
          {!editando && equipeAtual.length > 1 && <p className="mt-0.5 truncate text-[12px] text-muted-foreground" title={equipeAtual.map(nomeDe).join(', ')}>Equipe: {equipeAtual.map((id) => primeiroNome(nomeDe(id))).join(', ')}</p>}
        </div>
        {!editando && (
          <div className="flex shrink-0 items-center gap-1.5">
            {plano.existente ? (
              <a href={plano.existente.url} target="_blank" rel="noreferrer" className="flex items-center gap-1 rounded-full bg-success/12 px-2.5 py-1 text-[12px] font-medium text-success">
                <Check className="h-3 w-3" />Criado<ArrowUpRight className="h-3 w-3" />
              </a>
            ) : <span className="rounded-full bg-muted px-2.5 py-1 text-[12px] font-medium text-muted-foreground">A criar</span>}
            <button onClick={abrir} title="Editar modelo" className="grid h-7 w-7 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"><Pencil className="h-3.5 w-3.5" /></button>
          </div>
        )}
      </div>

      {editando ? (
        <div className="mt-4">
          <div className="mb-4 rounded-md bg-muted/50 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[12px] font-medium">Colaboradores da atividade</span>
              <button onClick={todosEmTodas} disabled={!equipe.length} className="rounded-full bg-card px-2.5 py-1 text-[12px] text-muted-foreground hover:text-foreground disabled:opacity-40">Todos em todas as etapas</button>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {equipe.map((id) => (
                <span key={id} className="flex items-center gap-1 rounded-full bg-card px-2.5 py-1 text-[12px]">{nomeDe(id)}
                  <button onClick={() => tirarDaEquipe(id)} title="Tirar de todas as etapas" className="text-muted-foreground hover:text-destructive"><X className="h-3 w-3" /></button>
                </span>
              ))}
              <select value="" onChange={(e) => adicionarNaEquipe(Number(e.target.value))} className="rounded-full border bg-background px-2 py-1 text-[12px] outline-none">
                <option value="">+ Adicionar pessoa</option>
                {usuarios.filter((u) => !equipe.includes(u.id)).map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
              </select>
            </div>
            <p className="mt-2 text-[11px] text-muted-foreground">Quem entra aqui vai para todas as etapas. Nas etapas, clique no nome para tirar ou pôr a pessoa só naquela.</p>
          </div>
          <div className="hidden grid-cols-[minmax(0,1fr)_8.5rem_8.5rem_1.75rem] gap-2 px-0.5 pb-1 text-[11px] text-muted-foreground sm:grid">
            <span>Etapa</span><span>Início</span><span>Fim</span><span />
          </div>
          <div className="space-y-2">
            {linhas.map((l, i) => !l.removido && (
              <div key={l.id ?? `n${i}`} className="grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1fr)_8.5rem_8.5rem_1.75rem]">
                <input value={l.nome} onChange={(e) => mudar(i, { nome: e.target.value })} placeholder="Nome da etapa" className={`${campo} col-span-2 sm:col-span-1`} />
                <input type="date" value={dataDe(l)} min={uteis[0]} max={uteis[uteis.length - 1]} onChange={(e) => {
                  if (!e.target.value) return mudar(i, { inicio: null });
                  const ini = idxDe(e.target.value) + 1;
                  mudar(i, { inicio: ini, duracao: l.duracao ?? 1 });
                }} className={`${campo} font-mono`} />
                <input type="date" value={dataAte(l)} min={dataDe(l) || uteis[0]} max={uteis[uteis.length - 1]} disabled={!l.inicio} onChange={(e) => {
                  if (!e.target.value || !l.inicio) return;
                  mudar(i, { duracao: Math.max(1, idxAte(e.target.value) - (l.inicio - 1) + 1) });
                }} className={`${campo} font-mono disabled:opacity-40`} />
                <button onClick={() => (l.id ? mudar(i, { removido: true }) : setLinhas((ls) => ls.filter((_, j) => j !== i)))} title="Excluir etapa" className="grid h-8 w-7 place-items-center rounded-md text-muted-foreground hover:text-destructive"><Trash2 className="h-3.5 w-3.5" /></button>
                {equipe.length > 0 && (
                  <div className="col-span-2 -mt-1 flex flex-wrap gap-1 sm:col-span-4">
                    {equipe.map((id) => {
                      const on = l.pessoas.includes(id);
                      return <button key={id} onClick={() => alternarPessoa(i, id)} className={`rounded-full px-2 py-0.5 text-[11px] transition-colors ${on ? 'bg-foreground/85 text-background' : 'bg-muted text-muted-foreground line-through'}`}>{primeiroNome(nomeDe(id))}</button>;
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>
          <button onClick={() => setLinhas((ls) => [...ls, { nome: '', inicio: null, duracao: null, pessoas: [...equipe] }])} className="mt-3 flex items-center gap-1.5 text-[13px] text-muted-foreground hover:text-foreground"><Plus className="h-3.5 w-3.5" />Adicionar etapa</button>
          <p className="mt-3 text-[12px] text-muted-foreground">As datas deste mês viram posição em dias úteis (ex.: 3º dia útil, dura 2) e valem para todos os meses seguintes.</p>
          {erro && <p className="mt-2 text-[12px] text-destructive">{erro}</p>}
          <div className="mt-4 flex justify-end gap-2">
            <button onClick={() => setEditando(false)} disabled={salvando} className="flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] text-muted-foreground hover:bg-muted"><X className="h-3.5 w-3.5" />Cancelar</button>
            <button onClick={salvar} disabled={salvando} className="flex h-8 items-center gap-1.5 rounded-full bg-primary px-4 text-[13px] font-medium text-primary-foreground disabled:opacity-50"><Check className="h-3.5 w-3.5" />{salvando ? 'Salvando…' : 'Salvar'}</button>
          </div>
        </div>
      ) : (
        <>
          <p className="mt-4 font-mono text-[22px] font-medium tabular-nums tracking-tight">
            {br(plano.de)} <span className="text-muted-foreground">→</span> {br(plano.ate)}
          </p>
          {plano.de ? <Linha plano={plano} /> : (
            <ul className="mt-4 space-y-1.5 text-[13px]">
              {plano.subitens.map((s, j) => <li key={j} className="flex justify-between gap-3"><span className="truncate">{s.nome}</span><span className="font-mono text-[12px] text-muted-foreground">sem data</span></li>)}
            </ul>
          )}
          {plano.semData > 0 && (
            <p className="mt-4 flex items-center gap-1.5 text-[12px] text-warning"><AlertTriangle className="h-3.5 w-3.5" />{plano.semData} etapa(s) sem data. Clique no lápis para definir.</p>
          )}
        </>
      )}
    </article>
  );
}

export default function App() {
  const { escuro, alternar } = useTema();
  const opcoes = useMemo(mesesOpcoes, []);
  const [mes, setMes] = useState(opcoes[1]);
  const [previa, setPrevia] = useState<PreviaR | null>(null);
  const [hist, setHist] = useState<Exec[]>([]);
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  useEffect(() => { ListarUsuarios().then((u) => setUsuarios(u as Usuario[])).catch(() => null); }, []);
  const [carregando, setCarregando] = useState(false);
  const [gerando, setGerando] = useState(false);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');

  async function carregar(m = mes) {
    setCarregando(true); setErro('');
    try {
      const [p, h] = await Promise.all([Previa({ data: { mes: m } }), Historico()]);
      setPrevia(p as PreviaR);
      setHist((h as Exec[]) ?? []);
    } catch (e) { setErro((e as Error).message); }
    setCarregando(false);
  }
  useEffect(() => { setPrevia(null); void carregar(mes); }, [mes]);

  const planos = previa?.planos ?? [];
  const novos = planos.filter((p) => !p.existente).length;
  const subitens = planos.reduce((n, p) => n + p.subitens.length, 0);
  const semData = planos.reduce((n, p) => n + p.semData, 0);

  async function gerarAgora() {
    if (!novos) return;
    if (!window.confirm(`Criar ${novos} atividade(s) de ${nomeMes(mes)} no Mapa de Atividades?`)) return;
    setGerando(true); setErro(''); setAviso('');
    try {
      const r = { criados: [] as Exec['criados'], pulados: [] as Exec['pulados'] };
      // cada chamada gera por uns 25 s e devolve incompleto até o mês terminar
      for (let n = 0; ; n++) {
        const parte = (await GerarMes({ data: { mes } })) as Exec & { incompleto?: boolean };
        r.criados.push(...parte.criados);
        r.pulados = parte.pulados;
        if (!parte.incompleto) break;
        if (n >= 40) throw new Error('A geração não terminou. Clique em "Gerar mês agora" para continuar de onde parou.');
        setAviso(`Gerando… ${r.criados.length} atividade(s) pronta(s). Mantenha a aba aberta.`);
      }
      setAviso(`${r.criados.length} atividade(s) criada(s)${r.pulados.length ? `, ${r.pulados.length} já existia(m)` : ''}.`);
      await carregar(mes);
    } catch (e) { setErro((e as Error).message); }
    setGerando(false);
  }

  async function novoModelo() {
    const nome = window.prompt('Nome do novo processo contínuo:')?.trim();
    if (!nome) return;
    setErro('');
    try { await CriarModelo({ data: { nome } }); await carregar(mes); setAviso(`Processo "${nome}" criado. Clique em Editar no cartão para adicionar as etapas.`); }
    catch (e) { setErro((e as Error).message); }
  }

  return (
    <div className="min-h-screen px-4 py-6 sm:px-8 sm:py-8">
      <div className="mx-auto max-w-6xl">
        <header className="entrar flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">01.01 Mapa de Atividades</p>
            <h1 className="mt-1 text-[28px] font-semibold tracking-tight">Processos Contínuos</h1>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-full bg-muted p-1">
              {opcoes.map((o) => (
                <button key={o} onClick={() => setMes(o)} className={`rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors ${o === mes ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>
                  {nomeMes(o)}
                </button>
              ))}
            </div>
            <button onClick={() => carregar()} disabled={carregando} title="Atualizar" className="grid h-9 w-9 place-items-center rounded-full bg-card text-muted-foreground transition-colors hover:text-foreground">
              <RotateCw className={`h-4 w-4 ${carregando ? 'animate-spin' : ''}`} />
            </button>
            <button onClick={alternar} title={escuro ? 'Modo claro' : 'Modo escuro'} className="grid h-9 w-9 place-items-center rounded-full bg-card text-muted-foreground transition-colors hover:text-foreground">
              {escuro ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button onClick={gerarAgora} disabled={gerando || carregando || !novos} className="flex h-9 items-center gap-2 rounded-full bg-primary px-4 text-[13px] font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-40">
              <Play className="h-3.5 w-3.5" />{gerando ? 'Gerando…' : 'Gerar mês agora'}
            </button>
          </div>
        </header>

        {erro && <div className="entrar mt-5 rounded-[var(--radius-md)] bg-destructive/10 px-4 py-3 text-[13px] text-destructive">{erro}</div>}
        {aviso && <div className="entrar mt-5 flex items-center gap-2 rounded-[var(--radius-md)] bg-success/10 px-4 py-3 text-[13px]"><Check className="h-4 w-4 text-success" />{aviso}</div>}
        {gerando && <div className="entrar mt-5 rounded-[var(--radius-md)] bg-muted px-4 py-3 text-[13px] text-muted-foreground">Gravando no quadro pelo seu login. Mantenha esta aba aberta.</div>}

        <section className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            { r: '1º dia útil', v: previa ? br(previa.inicio) : '--/--', mono: true },
            { r: 'Processos', v: String(planos.length) },
            { r: 'A criar', v: String(novos) },
            { r: 'Subitens', v: String(subitens), extra: semData ? `${semData} sem data` : '' },
          ].map((k, i) => (
            <div key={k.r} className="card entrar rounded-[var(--radius-lg)] bg-card p-5" style={{ animationDelay: `${60 + i * 50}ms` }}>
              <p className="text-[12px] text-muted-foreground">{k.r}</p>
              <p className={`mt-2 text-[34px] font-semibold leading-none tracking-tight ${k.mono ? 'font-mono' : ''} ${carregando && !previa ? 'opacity-30' : ''}`}>{k.v}</p>
              {k.extra && <p className="mt-2 font-mono text-[11px] text-warning">{k.extra}</p>}
            </div>
          ))}
        </section>

        <p className="mt-6 text-[13px] text-muted-foreground">Prévia de {nomeMes(mes)}. A rotina cria os itens sozinha às 7h do 1º dia útil, pulando fins de semana e feriados. Os modelos ficam no grupo "Modelos de Processos Contínuos".</p>

        <section className="mt-4 grid gap-3 md:grid-cols-2">
          {!previa && carregando && [0, 1].map((i) => <div key={i} className="h-56 animate-pulse rounded-[var(--radius-lg)] bg-card" />)}
          {planos.map((p, i) => (
            <CardModelo key={p.modeloId} plano={p} uteis={previa?.uteis ?? []} usuarios={usuarios} atraso={120 + i * 60} onSalvo={() => carregar(mes)} />
          ))}
          {previa && (
            <button onClick={novoModelo} className="card entrar flex min-h-40 items-center justify-center gap-2 rounded-[var(--radius-lg)] border border-dashed bg-transparent text-[13px] text-muted-foreground hover:text-foreground">
              <Plus className="h-4 w-4" />Novo processo
            </button>
          )}
        </section>

        {hist.length > 0 && (
          <section className="entrar mt-6 rounded-[var(--radius-lg)] bg-card p-5">
            <h2 className="text-[15px] font-semibold">Execuções</h2>
            <ul className="mt-3 divide-y">
              {hist.map((h, i) => (
                <li key={i} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[13px]">
                  <span>{nomeMes(h.mes)} · {h.origem.startsWith('manual') ? 'manual' : 'automática'}</span>
                  <span className="font-mono text-[12px] text-muted-foreground">{h.criados.length} criada(s){h.pulados.length ? ` · ${h.pulados.length} já existia(m)` : ''} · {new Date(h.em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
