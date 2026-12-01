import type { WeekSummary, PersonWeek } from './engagementMetrics';
import type { TrendPoint } from '../components/charts/WeeklyTrendChart';

const d2 = (n: number) => String(n).padStart(2, '0');
export const brFromDate = (d: Date) => `${d2(d.getDate())}/${d2(d.getMonth() + 1)}/${d.getFullYear()}`;
export const brFromIso = (iso: string) => iso.split('-').reverse().join('/');
export const projectCode = (name: string) => name.match(/(\d{4}\/\d{3})/)?.[1] ?? '';

/** Semanas em ordem cronológica, sem repetir o mesmo grupo. */
export function chronological(weeks: WeekSummary[]): WeekSummary[] {
  const seen = new Set<string>();
  return [...weeks]
    .sort((a, b) => a.windowStart.getTime() - b.windowStart.getTime())
    .filter((w) => (seen.has(w.groupName) ? false : (seen.add(w.groupName), true)));
}

export function withRunningAverage(points: Omit<TrendPoint, 'line'>[]): TrendPoint[] {
  let sum = 0, n = 0;
  return points.map((p) => {
    if (p.bar !== null) { sum += p.bar; n++; }
    return { ...p, line: n ? Math.round(sum / n) : null };
  });
}

/** % da equipe engajada por semana (barras) e média acumulada (linha). */
export function engagementSeries(weeks: WeekSummary[], filter?: (p: PersonWeek) => boolean): TrendPoint[] {
  return withRunningAverage(
    chronological(weeks).map((w) => {
      let rate: number | null = w.rate;
      if (filter) {
        const ppl = w.people.filter((p) => filter(p) && !p.activeAbsence);
        rate = ppl.length ? Math.round((ppl.filter((p) => p.engaged).length / ppl.length) * 100) : null;
      }
      return { label: w.groupName || w.label, range: `${brFromDate(w.windowStart)} a ${brFromDate(w.windowEnd)}`, bar: rate };
    })
  );
}

const weekNo = (group: string) => Number(group.match(/\d+/)?.[0] ?? NaN);

/** Semanas (números "Semana N") da visão escolhida na aba: a semana do filtro ou as semanas do período. */
export function weekNumbersOf(current: WeekSummary | null, weeks: WeekSummary[]): number[] {
  if (!current) return [];
  if (current.granularity === 'weekly' && current.groupName) return [weekNo(current.groupName)].filter(Number.isFinite);
  const a = current.windowStart.getTime(), b = current.windowEnd.getTime();
  return weeks.filter((w) => w.windowEnd.getTime() >= a && w.windowEnd.getTime() <= b + 86400000).map((w) => weekNo(w.groupName)).filter(Number.isFinite);
}

/** Intervalo e rótulo da visão escolhida (para filtrar afastamentos). */
export function rangeOf(current: WeekSummary | null): { start: Date; end: Date; label: string } | null {
  if (!current) return null;
  const br = (d: Date) => `${d2(d.getDate())}/${d2(d.getMonth() + 1)}`;
  const name = current.granularity === 'weekly' ? current.groupName || 'Semana' : current.periodName;
  return { start: current.windowStart, end: current.windowEnd, label: `${name} (${br(current.windowStart)} a ${br(current.windowEnd)})` };
}

/** "Semanas 37 a 40" ou "Semanas 36, 38 e 40". */
export function weeksText(nums: number[]): string {
  const s = [...new Set(nums)].sort((a, b) => a - b);
  if (s.length === 0) return 'nenhuma semana';
  if (s.length === 1) return `Semana ${s[0]}`;
  const contiguous = s.every((n, i) => i === 0 || n === s[i - 1] + 1);
  if (contiguous) return `Semanas ${s[0]} a ${s[s.length - 1]}`;
  return `Semanas ${s.slice(0, -1).join(', ')} e ${s[s.length - 1]}`;
}
