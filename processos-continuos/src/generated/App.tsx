import { useEffect, useMemo, useState } from 'react';
import { CalendarClock, Play, RefreshCw, CheckCircle2, AlertTriangle, ExternalLink } from 'lucide-react';
import { Previa, GerarMes, Historico } from './server/recorrentes';

type SubPlano = { nome: string; de: string | null; ate: string | null };
type Plano = { modeloId: string; nome: string; responsavel: string; de: string | null; ate: string | null; subitens: SubPlano[]; semData: number; existente: { id: string; url: string } | null };
type PreviaR = { mes: string; rotulo: string; inicio: string; planos: Plano[]; hoje: string };
type Exec = { em: string; origem: string; mes: string; criados: { nome: string }[]; pulados: { nome: string; motivo: string }[] };

const br = (d: string | null) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : '–');
function mesesOpcoes() {
  const h = new Date(Date.now() - 3 * 3600000);
  return [0, 1, 2].map((k) => {
    const d = new Date(Date.UTC(h.getUTCFullYear(), h.getUTCMonth() + k, 1));
    return d.toISOString().slice(0, 7);
  });
}
const NOMES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const nomeMes = (m: string) => `${NOMES[Number(m.slice(5)) - 1]}/${m.slice(0, 4)}`;

export default function App() {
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
      setPrevia((await Previa({ data: { mes: m } })) as PreviaR);
      setHist(((await Historico()) as Exec[]) ?? []);
    } catch (e) { setErro((e as Error).message); }
    setCarregando(false);
  }
  useEffect(() => { void carregar(mes); }, [mes]);

  async function gerarAgora() {
    if (!previa) return;
    const novos = previa.planos.filter((p) => !p.existente).length;
    if (!novos) return;
    if (!window.confirm(`Criar ${novos} atividade(s) de ${nomeMes(mes)} no grupo Mapa de Atividades?`)) return;
    setGerando(true); setErro(''); setAviso('');
    try {
      const r = (await GerarMes({ data: { mes } })) as Exec;
      setAviso(`${r.criados.length} atividade(s) criada(s)${r.pulados.length ? `, ${r.pulados.length} já existia(m)` : ''}.`);
      await carregar(mes);
    } catch (e) { setErro((e as Error).message); }
    setGerando(false);
  }

  const novos = previa?.planos.filter((p) => !p.existente).length ?? 0;

  return (
    <div className="min-h-screen bg-background p-6 text-sm">
      <div className="mx-auto max-w-5xl space-y-5">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-xl font-semibold"><CalendarClock className="h-5 w-5 text-primary" />Processos Contínuos</h1>
            <p className="mt-1 text-muted-foreground">Cria todo mês, no 1º dia útil às 7h, as atividades do grupo "Modelos de Processos Contínuos" com subitens e cronograma em dias úteis.</p>
          </div>
          <div className="flex items-center gap-2">
            <select value={mes} onChange={(e) => setMes(e.target.value)} className="rounded-md border bg-card px-3 py-2">
              {opcoes.map((o) => <option key={o} value={o}>{nomeMes(o)}</option>)}
            </select>
            <button onClick={() => carregar()} disabled={carregando} className="rounded-md border bg-card p-2 hover:bg-muted" title="Atualizar">
              <RefreshCw className={`h-4 w-4 ${carregando ? 'animate-spin' : ''}`} />
            </button>
            <button onClick={gerarAgora} disabled={gerando || carregando || !novos} className="flex items-center gap-2 rounded-md bg-primary px-4 py-2 font-medium text-primary-foreground disabled:opacity-50">
              <Play className="h-4 w-4" />{gerando ? 'Gerando…' : 'Gerar mês agora'}
            </button>
          </div>
        </header>

        {erro && <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-destructive">{erro}</div>}
        {aviso && <div className="rounded-md border border-success/40 bg-success/5 p-3">{aviso}</div>}
        {gerando && <div className="rounded-md bg-muted p-3 text-muted-foreground">Gravando no quadro pelo seu login. Mantenha esta aba aberta.</div>}

        {previa && (
          <p className="text-muted-foreground">Prévia de {nomeMes(mes)}: 1º dia útil em {br(previa.inicio)}. Fins de semana e feriados nacionais são pulados.</p>
        )}

        <div className="grid gap-4 md:grid-cols-2">
          {previa?.planos.map((p) => (
            <section key={p.modeloId} className="rounded-lg border bg-card p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-semibold">{p.nome}</h2>
                  <p className="text-muted-foreground">{p.responsavel || 'Sem responsável'} · {br(p.de)} a {br(p.ate)}</p>
                </div>
                {p.existente ? (
                  <a href={p.existente.url} target="_blank" rel="noreferrer" className="flex shrink-0 items-center gap-1 rounded-full bg-success/10 px-2 py-0.5 text-xs">
                    <CheckCircle2 className="h-3 w-3" />já criado<ExternalLink className="h-3 w-3" />
                  </a>
                ) : (
                  <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">a criar</span>
                )}
              </div>
              <ul className="mt-3 divide-y">
                {p.subitens.map((s, i) => (
                  <li key={i} className="flex justify-between gap-3 py-1.5">
                    <span>{s.nome}</span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">{s.de ? (s.de === s.ate ? br(s.de) : `${br(s.de)} a ${br(s.ate)}`) : 'sem data'}</span>
                  </li>
                ))}
              </ul>
              {p.semData > 0 && (
                <p className="mt-2 flex items-center gap-1 text-xs text-muted-foreground"><AlertTriangle className="h-3 w-3" />Preencha início e duração desses subitens no modelo.</p>
              )}
            </section>
          ))}
        </div>

        {hist.length > 0 && (
          <section className="rounded-lg border bg-card p-4">
            <h2 className="mb-2 font-semibold">Últimas execuções</h2>
            <ul className="space-y-1 text-muted-foreground">
              {hist.map((h, i) => (
                <li key={i}>{new Date(h.em).toLocaleString('pt-BR')} · {nomeMes(h.mes)} · {h.origem.startsWith('manual') ? 'manual' : 'automática'} · {h.criados.length} criada(s){h.pulados.length ? `, ${h.pulados.length} já existia(m)` : ''}</li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
