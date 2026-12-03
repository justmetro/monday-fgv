import { useEffect, useMemo, useState } from 'react';
import { Moon, Sun, Play, RotateCw, Check, AlertTriangle, ArrowUpRight } from 'lucide-react';
import { useMondayContext } from '@/context/MondayContextProvider';
import { Previa, GerarMes, Historico } from './server/recorrentes';

type SubPlano = { nome: string; de: string | null; ate: string | null };
type Plano = { modeloId: string; nome: string; responsavel: string; de: string | null; ate: string | null; subitens: SubPlano[]; semData: number; existente: { id: string; url: string } | null };
type PreviaR = { mes: string; rotulo: string; inicio: string; planos: Plano[]; hoje: string };
type Exec = { em: string; origem: string; mes: string; criados: { nome: string }[]; pulados: { nome: string; motivo: string }[] };

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const nomeMes = (m: string) => `${MESES[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`;
const br = (d: string | null) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : '--/--');
const diaN = (d: string) => Date.parse(`${d}T12:00:00Z`) / 86400000;
const nomeBase = (n: string) => n.replace(/\s*\[[^\]]+\]\s*$/, '');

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

export default function App() {
  const { escuro, alternar } = useTema();
  const opcoes = useMemo(mesesOpcoes, []);
  const [mes, setMes] = useState(opcoes[1]);
  const [previa, setPrevia] = useState<PreviaR | null>(null);
  const [hist, setHist] = useState<Exec[]>([]);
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
      const r = (await GerarMes({ data: { mes } })) as Exec;
      setAviso(`${r.criados.length} atividade(s) criada(s)${r.pulados.length ? `, ${r.pulados.length} já existia(m)` : ''}.`);
      await carregar(mes);
    } catch (e) { setErro((e as Error).message); }
    setGerando(false);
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
            <article key={p.modeloId} className="card entrar rounded-[var(--radius-lg)] bg-card p-5" style={{ animationDelay: `${120 + i * 60}ms` }}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="truncate text-[17px] font-semibold tracking-tight">{nomeBase(p.nome)}</h2>
                  <p className="mt-0.5 text-[13px] text-muted-foreground">{p.responsavel || 'Sem responsável'}</p>
                </div>
                {p.existente ? (
                  <a href={p.existente.url} target="_blank" rel="noreferrer" className="flex shrink-0 items-center gap-1 rounded-full bg-success/12 px-2.5 py-1 text-[12px] font-medium text-success">
                    <Check className="h-3 w-3" />Criado<ArrowUpRight className="h-3 w-3" />
                  </a>
                ) : (
                  <span className="shrink-0 rounded-full bg-muted px-2.5 py-1 text-[12px] font-medium text-muted-foreground">A criar</span>
                )}
              </div>
              <p className="mt-4 font-mono text-[22px] font-medium tabular-nums tracking-tight">
                {br(p.de)} <span className="text-muted-foreground">→</span> {br(p.ate)}
              </p>
              {p.de ? <Linha plano={p} /> : (
                <ul className="mt-4 space-y-1.5 text-[13px]">
                  {p.subitens.map((s, j) => <li key={j} className="flex justify-between gap-3"><span className="truncate">{s.nome}</span><span className="font-mono text-[12px] text-muted-foreground">sem data</span></li>)}
                </ul>
              )}
              {p.semData > 0 && (
                <p className="mt-4 flex items-center gap-1.5 text-[12px] text-warning"><AlertTriangle className="h-3.5 w-3.5" />Preencha início e duração desses subitens no modelo.</p>
              )}
            </article>
          ))}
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
