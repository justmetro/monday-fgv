import { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import type { PersonWeek, WeekSummary } from '@generated/lib/engagementMetrics';
import { readableProjectName } from '@generated/lib/dashboardTheme';
import { EXEC_ACTIVE } from '@generated/lib/projectWeekStatus';
import { STATUSES, statusOf, type StatusKey } from '../charts/StatusCharts';

const br = (d: Date | null) => (d ? d.toLocaleDateString('pt-BR') : '—');
const statusLabel = (k: StatusKey) => STATUSES.find((s) => s.key === k)?.label ?? k;

function Dot({ k }: { k: StatusKey }) {
  const c = STATUSES.find((s) => s.key === k)?.color ?? '#999';
  return <span className="inline-flex items-center gap-1.5 whitespace-nowrap"><span className="h-2 w-2 rounded-full" style={{ background: c }} />{statusLabel(k)}</span>;
}

/** Status do projeto na semana, sem a marca de Execução ativa (que vai em coluna própria). */
const projectStatusText = (p: PersonWeek, proj: string) => (p.projectStatus[proj] ?? []).filter((s) => s !== EXEC_ACTIVE).join(', ') || '—';
const projectExec = (p: PersonWeek, proj: string) => (p.projectStatus[proj] ?? []).includes(EXEC_ACTIVE);

interface WeekProps {
  title: string; // "Semana 45 · 2026"
  range: string;
  week: WeekSummary;
  filter: (p: PersonWeek) => boolean; // mesmo recorte do gráfico
  onClose: () => void;
  onSelectPerson?: (p: PersonWeek) => void;
}

/** Detalhes da semana clicada no gráfico de evolução: projetos com status na semana e pessoas. */
export function WeekDetailsTable({ title, range, week, filter, onClose, onSelectPerson }: WeekProps) {
  const [tab, setTab] = useState<'projetos' | 'pessoas'>('projetos');
  const people = useMemo(() => week.people.filter(filter), [week, filter]);
  const projects = useMemo(() => {
    const m = new Map<string, { name: string; status: string; exec: boolean; total: number; engaged: number; away: number; managers: Set<string> }>();
    people.forEach((p) => p.activeProjects.forEach((pr) => {
      const cur = m.get(pr) ?? { name: pr, status: projectStatusText(p, pr), exec: projectExec(p, pr), total: 0, engaged: 0, away: 0, managers: new Set<string>() };
      if (p.activeAbsence) cur.away++;
      else { cur.total++; if (p.engaged) cur.engaged++; }
      p.managers.forEach((g) => cur.managers.add(g));
      m.set(pr, cur);
    }));
    return [...m.values()].map((r) => ({ ...r, rate: r.total ? Math.round((r.engaged / r.total) * 100) : null }))
      .sort((a, b) => (a.rate ?? 101) - (b.rate ?? 101) || a.name.localeCompare(b.name));
  }, [people]);
  const counted = people.filter((p) => !p.activeAbsence);
  const rate = counted.length ? Math.round((counted.filter((p) => p.engaged).length / counted.length) * 100) : null;

  return (
    <div className="mt-4 rounded-xl border border-border">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <div>
          <p className="text-sm font-medium text-foreground">{title} <span className="font-normal text-muted-foreground">· {range}</span></p>
          <p className="text-[11px] text-muted-foreground">
            {counted.length} pessoas no total (afastados fora) · {rate === null ? '—' : `${rate}%`} engajadas · {projects.length} projetos
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-border p-0.5 text-xs">
            {(['projetos', 'pessoas'] as const).map((t) => (
              <button key={t} type="button" onClick={() => setTab(t)}
                className={`rounded-md px-2.5 py-1 ${tab === t ? 'bg-muted text-foreground' : 'text-muted-foreground'}`}>{t === 'projetos' ? 'Projetos' : 'Pessoas'}</button>
            ))}
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar detalhes" className="rounded-md p-1 text-muted-foreground hover:bg-muted"><X className="h-4 w-4" /></button>
        </div>
      </div>
      <div className="max-h-[420px] overflow-auto">
        {tab === 'projetos' ? (
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-card text-muted-foreground">
              <tr className="text-left">
                <th className="px-3 py-2 font-medium">Projeto</th>
                <th className="px-3 py-2 font-medium">Status na semana</th>
                <th className="px-3 py-2 font-medium">Status da Execução</th>
                <th className="px-3 py-2 font-medium">Gerente</th>
                <th className="px-3 py-2 text-right font-medium">Pessoas</th>
                <th className="px-3 py-2 text-right font-medium">Engajadas</th>
                <th className="px-3 py-2 text-right font-medium">Afastadas</th>
                <th className="px-3 py-2 text-right font-medium">% engajada</th>
              </tr>
            </thead>
            <tbody>
              {projects.map((r) => (
                <tr key={r.name} className="border-t border-border">
                  <td className="max-w-[320px] px-3 py-2"><span className="block truncate" title={r.name}>{readableProjectName(r.name)}</span></td>
                  <td className="whitespace-nowrap px-3 py-2">{r.status}</td>
                  <td className="whitespace-nowrap px-3 py-2">{r.exec ? 'Execução ativa' : 'Execução inativa'}</td>
                  <td className="max-w-[180px] px-3 py-2"><span className="block truncate">{[...r.managers].join(', ') || '—'}</span></td>
                  <td className="px-3 py-2 text-right tabular-nums">{r.total}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{r.engaged}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{r.away || '—'}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{r.rate === null ? '—' : `${r.rate}%`}</td>
                </tr>
              ))}
              {!projects.length && <tr><td colSpan={8} className="px-3 py-6 text-center text-muted-foreground">Nenhum projeto no recorte nesta semana.</td></tr>}
            </tbody>
          </table>
        ) : (
          <PeopleRows people={people} onSelectPerson={onSelectPerson} showProjectStatus />
        )}
      </div>
    </div>
  );
}

function PeopleRows({ people, onSelectPerson, showProjectStatus = false }: { people: PersonWeek[]; onSelectPerson?: (p: PersonWeek) => void; showProjectStatus?: boolean }) {
  const sorted = [...people].sort((a, b) => a.name.localeCompare(b.name));
  return (
    <table className="w-full text-xs">
      <thead className="sticky top-0 bg-card text-muted-foreground">
        <tr className="text-left">
          <th className="px-3 py-2 font-medium">Pessoa</th>
          <th className="px-3 py-2 font-medium">Situação</th>
          <th className="px-3 py-2 font-medium">Projetos{showProjectStatus ? ' (status na semana)' : ''}</th>
          <th className="px-3 py-2 font-medium">Departamento</th>
          <th className="px-3 py-2 text-right font-medium">Último acesso</th>
          <th className="px-3 py-2 text-right font-medium">Dias sem acesso</th>
        </tr>
      </thead>
      <tbody>
        {sorted.map((p) => (
          <tr key={p.key} className="border-t border-border align-top">
            <td className="px-3 py-2">
              {onSelectPerson
                ? <button type="button" onClick={() => onSelectPerson(p)} className="text-left text-foreground hover:underline">{p.name}</button>
                : p.name}
              <span className="block text-[10px] text-muted-foreground">{p.email}</span>
            </td>
            <td className="px-3 py-2"><Dot k={statusOf(p)} /></td>
            <td className="max-w-[340px] px-3 py-2">
              {p.activeProjects.length ? p.activeProjects.map((pr) => (
                <span key={pr} className="block truncate" title={pr}>
                  {readableProjectName(pr)}{showProjectStatus && <span className="text-muted-foreground"> · {projectStatusText(p, pr)}{projectExec(p, pr) ? ', Execução ativa' : ''}</span>}
                </span>
              )) : '—'}
            </td>
            <td className="px-3 py-2">{p.departments.join(', ') || '—'}</td>
            <td className="px-3 py-2 text-right tabular-nums">{br(p.lastAccess)}</td>
            <td className="px-3 py-2 text-right tabular-nums">{p.daysWithoutAccess ?? '—'}</td>
          </tr>
        ))}
        {!sorted.length && <tr><td colSpan={6} className="px-3 py-6 text-center text-muted-foreground">Ninguém no recorte.</td></tr>}
      </tbody>
    </table>
  );
}

/** Pessoas da situação clicada no gráfico Status dos usuários. */
export function StatusPeopleTable({ status, people, onClose, onSelectPerson }: { status: StatusKey; people: PersonWeek[]; onClose: () => void; onSelectPerson?: (p: PersonWeek) => void }) {
  const list = useMemo(() => people.filter((p) => statusOf(p) === status), [people, status]);
  return (
    <div className="mt-4 rounded-xl border border-border">
      <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
        <p className="text-sm font-medium text-foreground"><Dot k={status} /> <span className="ml-1 font-normal text-muted-foreground">· {list.length} {list.length === 1 ? 'pessoa' : 'pessoas'}</span></p>
        <button type="button" onClick={onClose} aria-label="Fechar detalhes" className="rounded-md p-1 text-muted-foreground hover:bg-muted"><X className="h-4 w-4" /></button>
      </div>
      <div className="max-h-[420px] overflow-auto">
        <PeopleRows people={list} onSelectPerson={onSelectPerson} showProjectStatus />
      </div>
    </div>
  );
}
