import { useEffect, useMemo, useState } from 'react';
import { Moon, Sun, Play, RotateCw, AlertTriangle, ArrowUpRight, ChevronDown } from 'lucide-react';
import { useMondayContext } from '@/context/MondayContextProvider';
import { EstadoCobranca as Estado, RodarCobranca as RodarAgora, DefinirModoCobranca as DefinirModo } from './server/cobrancaPainel';

type Tipo = 'vespera' | 'dia' | 'atraso' | 'branco';
type Aviso = { chave: string; tipo: Tipo; projeto: string; itemId: string; item: string; url: string; indicador: string; prazo: string | null; diasAtraso: number; pessoas: string[]; texto: string; situacao: 'previa' | 'enviado' | 'erro' | 'ja_enviado'; erro?: string };
type Problema = { projeto: string; motivo: string; url?: string };
type Exec = { em: string; hoje: string; origem: string; modo: 'teste' | 'ativo'; pulado?: string; resumo: { projetos: number; quadros: number; medicoes: number; avisos: Record<Tipo, number>; enviados: number; erros: number }; avisos?: Aviso[]; problemas?: Problema[] };
type Job = { status: 'rodando' | 'concluido' | 'erro'; startedAt: string; error?: string } | null;
type EstadoR = { modo: 'teste' | 'ativo'; hoje: string; autorizado: boolean; autorizadoPor: string | null; ultima: Exec | null; job: Job; historico: Exec[] };

const ROTULO: Record<Tipo, string> = { vespera: 'Véspera', dia: 'Vence hoje', atraso: 'Em atraso', branco: 'Prazo em branco' };
const SIT: Record<Aviso['situacao'], string> = { previa: 'Prévia', enviado: 'Enviado', erro: 'Erro', ja_enviado: 'Já enviado' };
const br = (d: string | null) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(2, 4)}` : 'sem prazo');
const quando = (s: string) => new Date(s).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

function useTema() {
  const { context } = useMondayContext();
  const [escolha, setEscolha] = useState<'claro' | 'escuro' | null>(() => {
    try { return (localStorage.getItem('cm-tema') as 'claro' | 'escuro' | null) ?? null; } catch { return null; }
  });
  const escuro = escolha ? escolha === 'escuro' : ((context?.theme as string | undefined) ?? 'light') !== 'light';
  useEffect(() => { document.documentElement.classList.toggle('dark', escuro); }, [escuro]);
  const alternar = () => {
    const novo = escuro ? 'claro' : 'escuro';
    setEscolha(novo);
    try { localStorage.setItem('cm-tema', novo); } catch { /* sem armazenamento */ }
  };
  return { escuro, alternar };
}

function LinhaAviso({ a }: { a: Aviso }) {
  const [aberto, setAberto] = useState(false);
  return (
    <li className="py-3">
      <button onClick={() => setAberto((x) => !x)} className="grid w-full grid-cols-[7rem_minmax(0,1.4fr)_minmax(0,1fr)_6rem_5.5rem_1rem] items-center gap-3 text-left text-[13px]">
        <span className={`w-fit rounded-full px-2.5 py-0.5 text-[11px] font-medium ${a.tipo === 'atraso' ? 'bg-destructive/10 text-destructive' : a.tipo === 'branco' ? 'bg-muted text-muted-foreground' : 'bg-warning/15 text-warning'}`}>{ROTULO[a.tipo]}</span>
        <span className="min-w-0">
          <span className="block truncate font-medium" title={a.indicador || a.item}>{a.indicador || a.item}</span>
          <span className="block truncate text-[12px] text-muted-foreground" title={a.projeto}>{a.projeto}</span>
        </span>
        <span className="truncate text-muted-foreground" title={a.pessoas.join(', ')}>{a.pessoas.join(', ') || 'ninguém para marcar'}</span>
        <span className="font-mono text-[12px] tabular-nums text-muted-foreground">{br(a.prazo)}{a.diasAtraso ? ` · ${a.diasAtraso}d` : ''}</span>
        <span className={`text-[12px] ${a.situacao === 'erro' ? 'text-destructive' : a.situacao === 'enviado' ? 'text-success' : 'text-muted-foreground'}`}>{SIT[a.situacao]}</span>
        <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${aberto ? 'rotate-180' : ''}`} />
      </button>
      {aberto && (
        <div className="mt-3 rounded-[var(--radius-md)] bg-muted/60 p-4 text-[13px]">
          <p className="whitespace-pre-line">{a.texto}</p>
          {a.erro && <p className="mt-2 text-destructive">{a.erro}</p>}
          <a href={a.url} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1 text-[12px] text-muted-foreground hover:text-foreground">Abrir item <ArrowUpRight className="h-3.5 w-3.5" /></a>
        </div>
      )}
    </li>
  );
}

export default function App() {
  const { escuro, alternar } = useTema();
  const [estado, setEstado] = useState<EstadoR | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [filtro, setFiltro] = useState<Tipo | 'todos'>('todos');
  const [verProblemas, setVerProblemas] = useState(false);

  async function carregar() {
    setCarregando(true); setErro('');
    try { setEstado((await Estado()) as EstadoR); } catch (e) { setErro((e as Error).message); }
    setCarregando(false);
  }
  useEffect(() => { void carregar(); }, []);

  const rodando = estado?.job?.status === 'rodando';
  useEffect(() => {
    if (!rodando) return;
    const t = setInterval(() => { Estado().then((r) => setEstado(r as EstadoR)).catch(() => null); }, 5000);
    return () => clearInterval(t);
  }, [rodando]);

  async function rodar() {
    const ativo = estado?.modo === 'ativo';
    if (ativo && !window.confirm('O modo ativo está ligado: os comentários serão postados nos quadros agora. Continuar?')) return;
    setErro('');
    try { await RodarAgora(); await carregar(); } catch (e) { setErro((e as Error).message); }
  }

  async function trocarModo() {
    const novo = estado?.modo === 'ativo' ? 'teste' : 'ativo';
    const msg = novo === 'ativo'
      ? 'Ligar o modo ativo? A partir da próxima execução (dias úteis às 17h) os comentários passam a ser postados nos itens.'
      : 'Voltar para o modo teste? As execuções só vão gerar a prévia, sem postar.';
    if (!window.confirm(msg)) return;
    setErro('');
    try { await DefinirModo({ data: { modo: novo } }); await carregar(); } catch (e) { setErro((e as Error).message); }
  }

  const ult = estado?.ultima ?? null;
  const avisos = useMemo(() => (ult?.avisos ?? []).filter((a) => filtro === 'todos' || a.tipo === filtro), [ult, filtro]);
  const problemas = ult?.problemas ?? [];

  return (
    <div className="min-h-screen px-4 py-6 sm:px-8 sm:py-8">
      <div className="mx-auto max-w-6xl">
        <header className="entrar flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">Coordenação de Monitoramento</p>
            <h1 className="mt-1 text-[28px] font-semibold tracking-tight">Cobrança de Medições</h1>
          </div>
          <div className="flex items-center gap-2">
            {estado && (
              <button onClick={trocarModo} title="Alternar modo (só admins)" className={`flex h-9 items-center gap-2 rounded-full px-4 text-[13px] font-medium ${estado.modo === 'ativo' ? 'bg-success/15 text-success' : 'bg-warning/15 text-warning'}`}>
                <span className={`h-2 w-2 rounded-full ${estado.modo === 'ativo' ? 'bg-success' : 'bg-warning'}`} />
                {estado.modo === 'ativo' ? 'Modo ativo' : 'Modo teste'}
              </button>
            )}
            <button onClick={carregar} disabled={carregando} title="Atualizar" className="grid h-9 w-9 place-items-center rounded-full bg-card text-muted-foreground transition-colors hover:text-foreground">
              <RotateCw className={`h-4 w-4 ${carregando ? 'animate-spin' : ''}`} />
            </button>
            <button onClick={alternar} title={escuro ? 'Modo claro' : 'Modo escuro'} className="grid h-9 w-9 place-items-center rounded-full bg-card text-muted-foreground transition-colors hover:text-foreground">
              {escuro ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button onClick={rodar} disabled={!estado || rodando || !estado.autorizado} className="flex h-9 items-center gap-2 rounded-full bg-primary px-4 text-[13px] font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-40">
              <Play className="h-3.5 w-3.5" />{rodando ? 'Rodando…' : estado?.modo === 'ativo' ? 'Rodar agora' : 'Gerar prévia agora'}
            </button>
          </div>
        </header>

        {erro && <div className="entrar mt-5 rounded-[var(--radius-md)] bg-destructive/10 px-4 py-3 text-[13px] text-destructive">{erro}</div>}
        {estado && !estado.autorizado && <div className="entrar mt-5 rounded-[var(--radius-md)] bg-warning/10 px-4 py-3 text-[13px]">O app ainda não foi autorizado. Um admin precisa abrir /oauth/start?alvo=cobranca no servidor do app.</div>}
        {rodando && <div className="entrar mt-5 rounded-[var(--radius-md)] bg-muted px-4 py-3 text-[13px] text-muted-foreground">Lendo os quadros de projeto. Isso leva alguns minutos; a tela atualiza sozinha.</div>}
        {estado?.job?.status === 'erro' && <div className="entrar mt-5 rounded-[var(--radius-md)] bg-destructive/10 px-4 py-3 text-[13px] text-destructive">A última execução falhou: {estado.job.error}</div>}

        <p className="mt-6 text-[13px] text-muted-foreground">
          {estado?.modo === 'ativo' ? 'Os comentários são postados' : 'Em modo teste, nada é postado: a rotina só monta a lista abaixo'} todo dia útil às 17h, nos quadros dos projetos em execução, em encerramento ou com pagamento pendente.
          {estado?.autorizadoPor ? ` Os comentários saem no nome de ${estado.autorizadoPor}.` : ''}
        </p>

        <section className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
          {[
            { r: 'Quadros lidos', v: ult ? String(ult.resumo.quadros) : '-' },
            { r: 'Véspera', v: ult ? String(ult.resumo.avisos.vespera) : '-' },
            { r: 'Vence hoje', v: ult ? String(ult.resumo.avisos.dia) : '-' },
            { r: 'Em atraso', v: ult ? String(ult.resumo.avisos.atraso) : '-' },
            { r: 'Prazo em branco', v: ult ? String(ult.resumo.avisos.branco) : '-' },
          ].map((k, i) => (
            <div key={k.r} className="card entrar rounded-[var(--radius-lg)] bg-card p-5" style={{ animationDelay: `${60 + i * 50}ms` }}>
              <p className="text-[12px] text-muted-foreground">{k.r}</p>
              <p className="mt-2 text-[34px] font-semibold leading-none tracking-tight">{k.v}</p>
            </div>
          ))}
        </section>

        {ult && (
          <p className="mt-4 font-mono text-[12px] text-muted-foreground">
            Última execução: {quando(ult.em)} · {ult.origem.startsWith('manual') ? 'manual' : 'automática'} · modo {ult.modo}
            {ult.pulado ? ` · ${ult.pulado}` : ` · ${ult.resumo.medicoes} medições verificadas`}
            {ult.modo === 'ativo' ? ` · ${ult.resumo.enviados} enviado(s), ${ult.resumo.erros} erro(s)` : ''}
          </p>
        )}

        {problemas.length > 0 && (
          <section className="entrar mt-5 rounded-[var(--radius-lg)] bg-card p-5">
            <button onClick={() => setVerProblemas((x) => !x)} className="flex w-full items-center justify-between text-left">
              <span className="flex items-center gap-2 text-[15px] font-semibold"><AlertTriangle className="h-4 w-4 text-warning" />{problemas.length} ponto(s) de atenção</span>
              <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${verProblemas ? 'rotate-180' : ''}`} />
            </button>
            {verProblemas && (
              <ul className="mt-3 divide-y">
                {problemas.map((p, i) => (
                  <li key={i} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[13px]">
                    <span className="min-w-0"><span className="font-medium">{p.projeto}</span><span className="text-muted-foreground"> · {p.motivo}</span></span>
                    {p.url && <a href={p.url} target="_blank" rel="noreferrer" className="text-muted-foreground hover:text-foreground"><ArrowUpRight className="h-4 w-4" /></a>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        <section className="entrar mt-5 rounded-[var(--radius-lg)] bg-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[15px] font-semibold">{ult?.modo === 'ativo' ? 'Comentários da última execução' : 'Comentários que seriam postados'}</h2>
            <div className="flex rounded-full bg-muted p-1">
              {(['todos', 'vespera', 'dia', 'atraso', 'branco'] as const).map((t) => (
                <button key={t} onClick={() => setFiltro(t)} className={`rounded-full px-3 py-1 text-[12px] font-medium transition-colors ${t === filtro ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>
                  {t === 'todos' ? 'Todos' : ROTULO[t]}
                </button>
              ))}
            </div>
          </div>
          {!ult && !carregando && <p className="mt-4 text-[13px] text-muted-foreground">Nenhuma execução ainda. Clique em "Gerar prévia agora".</p>}
          {ult && !avisos.length && <p className="mt-4 text-[13px] text-muted-foreground">Nada a comentar neste filtro.</p>}
          <ul className="mt-2 divide-y">{avisos.map((a) => <LinhaAviso key={a.chave} a={a} />)}</ul>
        </section>

        {(estado?.historico?.length ?? 0) > 1 && (
          <section className="entrar mt-5 rounded-[var(--radius-lg)] bg-card p-5">
            <h2 className="text-[15px] font-semibold">Execuções anteriores</h2>
            <ul className="mt-3 divide-y">
              {estado!.historico.map((h, i) => (
                <li key={i} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[13px]">
                  <span>{quando(h.em)} · {h.origem.startsWith('manual') ? 'manual' : 'automática'} · modo {h.modo}</span>
                  <span className="font-mono text-[12px] text-muted-foreground">
                    {h.pulado ?? `${h.resumo.avisos.vespera + h.resumo.avisos.dia + h.resumo.avisos.atraso + h.resumo.avisos.branco} aviso(s)${h.modo === 'ativo' ? ` · ${h.resumo.enviados} enviado(s)` : ''}`}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
