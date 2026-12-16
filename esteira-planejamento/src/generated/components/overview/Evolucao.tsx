import { useEffect, useMemo, useRef, useState } from 'react';
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useVibeQuery } from '@vibe/db/client';
import { cn } from '@lib/utils';
import { type Projeto, fmtBRLCompact, fmtDate } from '@generated/lib/format';
import { type Granularidade, historicoDesde, metricasAtuais, serie } from '@generated/lib/evolucao';
import { snapshotsSemanais } from '@generated/models';
import { listarSnapshots, gravarSnapshot } from '@generated/server/snapshots';
import { Panel } from '@generated/components/ui-bits';
import { EvolucaoEmpilhada } from '@generated/components/overview/EvolucaoEmpilhada';

type Metrica = 'fluxo' | 'saldo';
const METRICAS: { k: Metrica; label: string }[] = [{ k: 'fluxo', label: 'Esteira acumulada' }, { k: 'saldo', label: 'Saldo financeiro' }];
const seg = (on: boolean) => cn('h-11 rounded-[var(--radius-sm)] px-2.5 text-xs md:h-7', on ? 'bg-[hsl(var(--surface-3))] text-foreground' : 'text-muted-foreground hover:text-foreground');

/**
 * "Evolução da esteira": monthly / quarterly series. `items` (current filters) rebuilds what the board dates allow;
 * `baseSnapshot` (whole esteira, no filters) feeds the weekly snapshot saved in the app.
 */
export function Evolucao({ items, baseSnapshot }: { items: Projeto[]; baseSnapshot: Projeto[] }) {
  const [g, setG] = useState<Granularidade>('mes');
  const [m, setM] = useState<Metrica>('fluxo');
  const q = useVibeQuery(['snapshots'], () => listarSnapshots({ data: {} }), { collections: [snapshotsSemanais.name] });
  const snaps = useMemo(() => q.data ?? [], [q.data]);

  // Weekly snapshot: written once per session per week (the server keeps one doc per week, latest wins).
  const gravado = useRef<string | null>(null);
  useEffect(() => {
    if (!baseSnapshot.length) return;
    const mtr = metricasAtuais(baseSnapshot);
    if (gravado.current === mtr.semana) return;
    gravado.current = mtr.semana;
    gravarSnapshot({ data: mtr }).catch((e) => { console.error('Falha ao gravar o retrato semanal', e); gravado.current = null; });
  }, [baseSnapshot]);

  const pontos = useMemo(() => serie(items, snaps, g), [items, snaps, g]);
  const desde = useMemo(() => historicoDesde(items, snaps), [items, snaps]);
  // Only closed periods: the current (partial) month/quarter is left out of the chart.
  const per = g === 'mes' ? 'mês' : 'trimestre';
  const grafico = useMemo(() => pontos.slice(0, -1), [pontos]);

  return (
    <Panel title="Evolução da esteira" recolhivel="evolucao" aside={
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span>{desde ? `histórico a partir de ${fmtDate(desde)}` : 'sem histórico ainda'}</span>
        <fieldset className="m-0 inline-flex rounded-[var(--radius-md)] border border-input p-0.5">
          <legend className="sr-only">Agrupar por</legend>
          <button type="button" aria-pressed={g === 'mes'} className={seg(g === 'mes')} onClick={() => setG('mes')}>Mês</button>
          <button type="button" aria-pressed={g === 'trimestre'} className={seg(g === 'trimestre')} onClick={() => setG('trimestre')}>Trimestre</button>
        </fieldset>
      </div>
    }>
      <div className="flex flex-wrap gap-1 px-4 pt-3">
        {METRICAS.map((x) => <button key={x.k} type="button" aria-pressed={m === x.k} className={seg(m === x.k)} onClick={() => setM(x.k)}>{x.label}</button>)}
      </div>
      <figure className="m-0 h-72 px-2 pb-3 pt-2" aria-label={`Evolução da esteira: ${METRICAS.find((x) => x.k === m)?.label} por ${per}`}>
        {m === 'fluxo' ? <EvolucaoEmpilhada dados={grafico} /> : (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={grafico} margin={{ top: 8, right: 12, bottom: 0, left: 0 }} stackOffset="sign">
              <CartesianGrid stroke="hsl(var(--border))" vertical={false} />
              <XAxis dataKey="rotulo" tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} width={64} tickFormatter={(v: number) => fmtBRLCompact(v)} />
              <Tooltip contentStyle={{ background: 'hsl(var(--popover))', border: '1px solid hsl(var(--border))', borderRadius: 8, fontSize: 12 }}
                formatter={(v) => (typeof v === 'number' ? fmtBRLCompact(v) : '—')} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="saldoEquipe" name="Saldo de equipe" stackId="s" fill="hsl(var(--chart-2))" maxBarSize={48} />
              <Bar dataKey="saldoInsumo" name="Saldo de insumos" stackId="s" fill="hsl(var(--chart-4))" maxBarSize={48} />
              <Line dataKey="saldoTotal" name="Saldo total (equipe + insumos)" stroke="hsl(var(--foreground))" strokeWidth={2} connectNulls />
            </ComposedChart>
          </ResponsiveContainer>
        )}
      </figure>
      {m === 'fluxo' && (
        <p className="px-4 pb-3 text-[11px] text-[hsl(var(--fg-subtle))]">
          Barra inteira = planejamentos registrados no SGI desde {grafico[0]?.rotulo ?? 'o primeiro período'}. Verde: aprovados no SGI (Data Validação SGI), somados mês a mês. Laranja: registrados (Conclusão Registro SGI) ainda sem aprovação no fim do {per}. Filtros do topo aplicados.
        </p>
      )}
      {m === 'saldo' && (
        <p className="px-4 pb-3 text-[11px] text-[hsl(var(--fg-subtle))]">
          Esteira inteira, sem filtros. Esta métrica não pode ser reconstruída pelas datas do quadro: vem dos retratos semanais gravados pelo app{snaps.length ? ` (${snaps.length} semana${snaps.length === 1 ? '' : 's'})` : ' — o primeiro foi gravado agora'}.
        </p>
      )}
    </Panel>
  );
}
