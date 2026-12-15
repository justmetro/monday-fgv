import { useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { ApusData, ApusRow } from '../../../../server/apus';
import { CollapsibleCard } from './CollapsibleCard';
import { MultiCheckSelect } from '../MultiCheckSelect';
import type { ProjectStatusData } from '../../../../server/projectHistory';
import { DEFAULT_STATUS_FILTER, apusRowExec, apusRowStatus, apusWeekEndIso, passesStatus, projectWeekResolver } from '@generated/lib/projectWeekStatus';
import { weekTitle } from '@generated/lib/weekSeq';
import { StatusPicker } from '../StatusPicker';
import { weeksText } from '@generated/lib/weeklySeries';
import { useUserSession } from '@generated/hooks/useUserSession';
import { useProjectStatus } from '@generated/hooks/useProjectStatus';


const MIN = 80;

interface Props {
  data: ApusData | null; // semanas do quadro Relatórios dos projetos (histórico completo)
  scopeCode?: string | null; // projeto escolhido no filtro da aba (código AAAA/NNN)
  selected: string;
  onSelect: (manager: string) => void;
  syncWeeks?: number[]; // semanas da visão escolhida na aba (sincroniza a caixa de semanas)
}

/** % de usuários engajados por gerente: média dos projetos-semana marcados no quadro, com linha do mínimo de 80%. */
export function ManagerEngagementChart({ data, scopeCode, selected, onSelect, syncWeeks }: Props) {
  const { session } = useUserSession();
  const statusData: ProjectStatusData | null = useProjectStatus(session ?? null);
  const options = useMemo(
    () => (data?.weeks ?? []).map((w) => ({ value: String(w.weekNumber), label: weekTitle(w.weekNumber), subtitle: w.weekLabel })),
    [data]
  );
  const [picked, setPicked] = useState<string[] | null>(null);
  const [statuses, setStatuses] = useState<string[]>(DEFAULT_STATUS_FILTER); // padrão: só semanas com Execução ativa
  useEffect(() => { if (picked === null && options.length) setPicked(options.map((o) => o.value)); }, [options, picked]);
  // A semana (ou período) escolhida no filtro da aba passa a ser a seleção do gráfico
  const syncKey = (syncWeeks ?? []).join(',');
  useEffect(() => {
    if (!syncKey || !options.length) return;
    const avail = new Set(options.map((o) => o.value));
    const next = syncKey.split(',').filter((v) => avail.has(v));
    if (next.length) setPicked(next);
  }, [syncKey, options]);

  const chart = useMemo(() => {
    const set = new Set((picked ?? []).map(Number));
    const resolve = projectWeekResolver(statusData ?? null, data?.rows ?? []);
    const vals = new Map<string, { v: number[]; weeks: Set<number> }>();
    const detail: { manager: string; row: ApusRow; status: string; exec: boolean | null }[] = [];
    (data?.rows ?? [])
      .filter((r) => set.has(r.weekNumber) && r.pctEngaged !== null && r.users > 0 && (!scopeCode || r.code === scopeCode)) // equipe vazia fica fora da média
      .forEach((r) => {
        // Só semanas em que o projeto estava Em execução, para o gerente daquela semana
        const info = resolve(r.code, r.weekNumber, apusWeekEndIso(r.weekNumber), r.project);
        const status = apusRowStatus(resolve, r);
        const exec = apusRowExec(resolve, r);
        if (!passesStatus(statuses, status, exec)) return;
        const managers = info.managers.length ? info.managers : r.managers;
        managers.forEach((m) => {
          const cur = vals.get(m) ?? { v: [], weeks: new Set<number>() };
          cur.v.push(r.pctEngaged as number);
          cur.weeks.add(r.weekNumber);
          vals.set(m, cur);
          detail.push({ manager: m, row: r, status, exec });
        });
      });
    const bars = [...vals].map(([name, { v, weeks }]) => ({ name, value: Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10, weeks: v.length, weeksLabel: weeksText([...weeks]) }))
      .sort((a, b) => a.value - b.value);
    return Object.assign(bars, { detail });
  }, [data, picked, scopeCode, statusData, statuses]);
  // Linhas do quadro que formam a média (do gerente clicado ou de todos)
  const [shown, setShown] = useState(40);
  const detailRows = useMemo(() => {
    const list = chart.detail.filter((d) => selected === 'all' || d.manager === selected);
    return list.sort((a, b) => a.manager.localeCompare(b.manager) || a.row.team.localeCompare(b.row.team) || b.row.weekNumber - a.row.weekNumber);
  }, [chart, selected]);
  useEffect(() => setShown(40), [selected]);
  const below = chart.filter((d) => d.value < MIN).length;

  return (
    <CollapsibleCard
      title="Engajamento geral por gerente"
      subtitle={`${weeksText((picked ?? []).map(Number))} · média da % de usuários engajados dos projetos-semana com ${statuses.join(' ou ')} (equipes vazias fora da média), para o gerente daquela semana (quadro Relatórios dos projetos e Histórico de Projetos) · ${below} de ${chart.length} gerentes abaixo do mínimo de ${MIN}% · clique numa barra para segmentar`}
      actions={<span className="flex flex-wrap gap-2"><StatusPicker selected={statuses} onChange={setStatuses} /><MultiCheckSelect options={options} selected={picked ?? []} onChange={setPicked} noun={['semana', 'semanas']} buttonClassName="h-8 min-w-[150px]" /></span>}
    >
      {chart.length === 0 ? (
        <p className="py-10 text-center text-xs text-muted-foreground">Nenhuma semana marcada ou sem gerentes no recorte.</p>
      ) : (
        <div style={{ height: 380 }} className="w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chart} margin={{ top: 20, right: 8, bottom: 0, left: -8 }}
              onClick={(e) => { const n = e?.activeLabel; if (n) onSelect(selected === String(n) ? 'all' : String(n)); }}>
              <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
              <XAxis dataKey="name" tickLine={false} axisLine={false} interval={0} angle={-40} textAnchor="end" height={100}
                tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} />
              <YAxis tickLine={false} axisLine={false} width={44} domain={[0, 100]} tickFormatter={(v) => `${v}%`}
                tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} />
              <Tooltip cursor={{ fill: 'hsl(var(--muted) / 0.5)' }}
                formatter={(v, _n, item) => { const p = item.payload as { weeks: number; weeksLabel: string }; return [`${Number(v).toLocaleString('pt-BR')}% · ${p.weeks} projetos-semana · ${p.weeksLabel}`, 'Engajamento']; }} />
              <ReferenceLine y={MIN} stroke="hsl(var(--foreground))" strokeDasharray="5 4" strokeWidth={1.5}
                label={{ value: 'Mínimo', position: 'insideTopLeft', fontSize: 10, fill: 'hsl(var(--foreground))' }} />
              <Bar dataKey="value" radius={[3, 3, 0, 0]} maxBarSize={32} cursor="pointer">
                {chart.map((d) => <Cell key={d.name} fill="#cab641" fillOpacity={selected === 'all' || selected === d.name ? 1 : 0.35} />)}
                <LabelList dataKey="value" position="top" fontSize={10} fill="hsl(var(--foreground))" formatter={(v: unknown) => `${Number(v).toLocaleString('pt-BR')}%`} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
      {detailRows.length > 0 && (
        <div className="mt-4">
          <p className="mb-2 text-xs text-muted-foreground">
            {selected === 'all' ? 'Projetos-semana que formam as médias (clique numa barra para ver só um gerente)' : `${selected}: projetos-semana que formam a média`} · {detailRows.length} linhas do quadro Relatórios dos projetos, grupo Equipes - Por Semana
          </p>
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-xs">
              <thead className="bg-muted/50 text-muted-foreground">
                <tr className="text-left">
                  {selected === 'all' && <th className="px-3 py-2 font-medium">Gerente</th>}
                  <th className="px-3 py-2 font-medium">Elemento</th>
                  <th className="px-3 py-2 font-medium">Semana de referência</th>
                  <th className="px-3 py-2 font-medium">Status na semana</th>
                  <th className="px-3 py-2 font-medium">Status da Execução</th>
                  <th className="px-3 py-2 text-right font-medium"># usuários engajados</th>
                  <th className="px-3 py-2 text-right font-medium">Usuários totais</th>
                  <th className="px-3 py-2 text-right font-medium">% usuários engajados</th>
                </tr>
              </thead>
              <tbody>
                {detailRows.slice(0, shown).map((d, i) => (
                  <tr key={`${d.manager}-${d.row.team}-${d.row.weekNumber}-${i}`} className="border-t border-border">
                    {selected === 'all' && <td className="px-3 py-2">{d.manager}</td>}
                    <td className="px-3 py-2">{d.row.team}</td>
                    <td className="px-3 py-2 whitespace-nowrap">{weekTitle(d.row.weekNumber)} <span className="text-muted-foreground">({d.row.weekLabel})</span></td>
                    <td className="px-3 py-2 whitespace-nowrap">{d.status}</td>
                    <td className="px-3 py-2 whitespace-nowrap">{d.exec === null ? '—' : d.exec ? 'Execução ativa' : 'Execução inativa'}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{d.row.engaged ?? '—'}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{d.row.users || '—'}</td>
                    <td className={`px-3 py-2 text-right tabular-nums ${(d.row.pctEngaged ?? 0) < MIN ? 'text-destructive font-medium' : ''}`}>
                      {d.row.pctEngaged === null ? '—' : `${Math.round(d.row.pctEngaged * 10) / 10}%`.replace('.', ',')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {detailRows.length > shown && (
            <button type="button" onClick={() => setShown((n) => n + 60)} className="mt-2 text-xs text-muted-foreground underline">
              Mostrar mais ({detailRows.length - shown} restantes)
            </button>
          )}
        </div>
      )}
    </CollapsibleCard>
  );
}
