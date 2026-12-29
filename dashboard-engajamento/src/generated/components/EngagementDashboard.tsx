import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { WeekSummary, PersonWeek } from '@generated/lib/engagementMetrics';
import type { StoredProjectItem, AbsenceDoc } from '@generated/models';
import { applyFilter, filterWeekByStatus } from '@generated/lib/engagementMetrics';
import { formatBR, type TimeGranularity } from '@generated/lib/dates';
import { BAND_LABELS, countBands, personBand, readableProjectName, type ScoreBand } from '@generated/lib/dashboardTheme';
import { PersonProfileDrawer } from './PersonProfileDrawer';
import { SegmentBar } from './dashboard/SegmentBar';
import { HeroScoreCard } from './dashboard/HeroScoreCard';
import { ClassificationCard } from './dashboard/ClassificationCard';
import { ProjectBarsCard } from './dashboard/ProjectBarsCard';
import { PeopleScoreTable } from './dashboard/PeopleScoreTable';
import { AbsenceListCard } from './dashboard/AbsenceListCard';
import { PeriodInfoLine } from './dashboard/PeriodInfoLine';
import type { PeriodView } from '@generated/hooks/useStoredEngagement';
import { WeeklyTrendChart } from './charts/WeeklyTrendChart';
import { CollapsibleCard } from './charts/CollapsibleCard';
import { StatusBarChart } from './charts/StatusCharts';
import { ManagerEngagementChart } from './charts/ManagerEngagementChart';
import { MultiCheckSelect } from './MultiCheckSelect';
import { SharedViewBar } from './dashboard/SharedViewBar';
import { StatusPicker } from './StatusPicker';
import { DEFAULT_STATUS_FILTER } from '@generated/lib/projectWeekStatus';
import { WeekDetailsTable, StatusPeopleTable } from './dashboard/WeekDetails';
import type { StatusKey } from './charts/StatusCharts';
import type { SharedViewInput, SharedViewState } from '@generated/hooks/useSharedView';
import type { ApusData } from '../../../server/apus';
import { projectCode } from '@generated/lib/weeklySeries';
import { chronological, engagementSeries, rangeOf, weekNumbersOf, weekSeqOf } from '@generated/lib/weeklySeries';
import { weekTitle } from '@generated/lib/weekSeq';

interface Props {
  weeks: WeekSummary[];
  activeProjects: StoredProjectItem[];
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  granularity: TimeGranularity;
  onGranularityChange: (g: TimeGranularity) => void;
  period: PeriodView;
  onPeriodChange: (key: string) => void;
  absences: (AbsenceDoc & { id: string })[];
  onAbsenceChanged: () => void;
  userName?: string;
  weekGroupNames?: Record<string, string>;
  canManage?: boolean; // dono, admin ou PMO: gerencia afastamentos de qualquer pessoa
  apusData?: ApusData | null; // histórico do quadro Relatórios dos projetos
  shared?: SharedViewState;
  onApplyShared?: (part: Partial<SharedViewInput>) => void;
}

const DEFAULT_DEPT = 'Projeto';

/** Frase do período nas visões não semanais: "em setembro de 2026", "no 1º trimestre de 2026", "no ano de 2026". */
function periodWords(week: WeekSummary): string {
  return `${week.granularity === 'monthly' ? 'em' : 'no'} ${week.periodName}`;
}

/** Período do título do card: "na Semana 2" ou a frase do período escolhido. */
function headlinePeriod(week: WeekSummary, groupName: string | undefined): string {
  if (week.granularity !== 'weekly') return periodWords(week);
  const seq = weekSeqOf({ ...week, groupName: groupName || week.groupName });
  if (Number.isFinite(seq)) return `na ${weekTitle(seq)}`;
  return groupName ? `na ${groupName}` : `na semana de ${formatBR(week.refDate)}`;
}

function periodPhrase(week: WeekSummary, weekly: boolean): string {
  if (weekly) return `na semana de ${formatBR(week.refDate)}`;
  return periodWords(week);
}

function scopePhrase(project: string, dept: string): string | undefined {
  const parts: string[] = [];
  if (project !== 'all') parts.push(`do projeto ${readableProjectName(project)}`);
  if (dept !== 'all') parts.push(project !== 'all' ? `em ${dept}` : `de ${dept}`);
  return parts.length ? parts.join(' ') : undefined;
}

export function EngagementDashboard({
  weeks,
  activeProjects,
  loading,
  refreshing,
  error,
  granularity,
  onGranularityChange,
  period,
  onPeriodChange,
  absences,
  onAbsenceChanged,
  weekGroupNames,
  canManage = false, apusData, shared, onApplyShared }: Props) {
  const [focusAbsence, setFocusAbsence] = useState(false);
  const [weekKey, setWeekKey] = useState<string>('latest');
  const [project, setProject] = useState('all');
  // Padrão do Painel Geral: departamento "Projeto" (o usuário pode trocar)
  const [dept, setDept] = useState(DEFAULT_DEPT);
  const [band, setBand] = useState<ScoreBand | null>(null);
  const [manager, setManager] = useState('all');
  const [selectedPerson, setSelectedPerson] = useState<PersonWeek | null>(null);
  // Filtros padrão para todos: aplicados uma vez ao abrir
  const sharedDone = useRef(false);
  useEffect(() => {
    if (sharedDone.current || !shared?.loaded) return;
    sharedDone.current = true;
    const v = shared.view;
    if (!v) return;
    setWeekKey(v.weekKey || 'latest'); setProject(v.project || 'all'); setDept(v.dept || DEFAULT_DEPT);
  }, [shared?.loaded, shared?.view]);

  const weekly = granularity === 'weekly';
  // Status do projeto (na semana): vale para a aba inteira (padrão: Execução ativa)
  const [statuses, setStatuses] = useState<string[]>(DEFAULT_STATUS_FILTER);
  const weeksByStatus = useMemo(() => weeks.map((w) => filterWeekByStatus(w, statuses)), [weeks, statuses]);
  // Filtro próprio de cada gráfico: começa igual ao da aba e acompanha quando o da aba muda
  const [trendStatuses, setTrendStatuses] = useState<string[]>(DEFAULT_STATUS_FILTER);
  const [usersStatuses, setUsersStatuses] = useState<string[]>(DEFAULT_STATUS_FILTER);
  const statusKey = statuses.join('|');
  useEffect(() => { setTrendStatuses(statuses); setUsersStatuses(statuses); }, [statusKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const trendWeeks = useMemo(() => weeks.map((w) => filterWeekByStatus(w, trendStatuses)), [weeks, trendStatuses]);
  const [trendKey, setTrendKey] = useState<string | null>(null);
  const [userStatus, setUserStatus] = useState<StatusKey | null>(null);

  // As faixas mudam entre Semanal e os demais períodos
  const selectedPeriodKey = period.selected?.key ?? '';
  useEffect(() => setBand(null), [granularity, selectedPeriodKey]);

  // Semanal: a semana escolhida (padrão: a mais recente). Demais: o período escolhido.
  const baseWeek = useMemo(
    () => (!weekly ? period.summary : weeks.length === 0 ? null : weeks.find((w) => w.weekKey === weekKey) ?? weeks[weeks.length - 1] ?? null),
    [weekly, period.summary, weeks, weekKey]
  );
  const currentWeek = useMemo(() => (baseWeek ? filterWeekByStatus(baseWeek, statuses) : baseWeek), [baseWeek, statuses]);
  // Pessoas do gráfico Status dos usuários, com o filtro de status do próprio gráfico
  const usersPeople = useMemo(() => {
    if (!baseWeek) return [];
    return applyFilter(filterWeekByStatus(baseWeek, usersStatuses), dept, project, manager, true, activeProjects).people;
  }, [baseWeek, usersStatuses, dept, project, manager, activeProjects]);
  const weeksCount = currentWeek?.evaluatedPeriodInfo?.weeksCount ?? 0;
  const emptyPeriod = !weekly && weeksCount === 0;

  // Departamentos disponíveis: só os das pessoas do projeto escolhido (todos em "Todos os projetos")
  const departmentOptions = useMemo(() => {
    if (!currentWeek) return [];
    const ppl = currentWeek.people.filter((p) => (project === 'all' ? p.activeProjects.length > 0 : p.activeProjects.includes(project)));
    return Array.from(new Set(ppl.flatMap((p) => (p.departments.length ? p.departments : ['Sem departamento'])))).sort((a: string, b: string) =>
      a.localeCompare(b)
    );
  }, [currentWeek, project]);

  // Se o departamento escolhido não existe no projeto novo, volta para "Todos"
  useEffect(() => {
    // Só depois de os dados chegarem (senão o padrão "Projeto" seria descartado durante o carregamento)
    if (!currentWeek || departmentOptions.length === 0) return;
    if (dept !== 'all' && !departmentOptions.includes(dept)) setDept('all');
  }, [departmentOptions, dept, currentWeek]);

  /**
   * Só quem está em equipe de projeto entra nesta aba (o engajamento de todos fica na aba DGPE).
   * LISTA ÚNICA de pessoas filtradas (projeto E departamento), calculada só aqui.
   * Anel, números do topo, classificação, gráfico por projeto, tabela e Score do usuário leem dela.
   */
  const unmanaged = useMemo(
    () => (currentWeek ? applyFilter(currentWeek, dept, project, 'all', true, activeProjects) : null),
    [currentWeek, dept, project, activeProjects]
  );
  const segmented = useMemo(
    () => (currentWeek && manager !== 'all' ? applyFilter(currentWeek, dept, project, manager, true, activeProjects) : unmanaged),
    [currentWeek, dept, project, manager, activeProjects, unmanaged]
  );
  // Gerente escolhido que saiu do recorte volta para "Todos"
  useEffect(() => {
    if (manager !== 'all' && unmanaged && !unmanaged.managers.some((m) => m.name === manager)) setManager('all');
  }, [unmanaged, manager]);
  const filteredPeople = useMemo(() => segmented?.people ?? [], [segmented]);

  // Afastamentos: só os das pessoas do recorte (projeto escolhido ou equipes de projeto), em qualquer semana
  const scopeEmails = useMemo(() => {
    const set = new Set<string>();
    weeksByStatus.forEach((w) => w.people.forEach((p) => {
      const inScope = (project === 'all' ? p.activeProjects.length > 0 : p.activeProjects.includes(project)) && (manager === 'all' || p.managers.includes(manager));
      if (inScope && p.email) set.add(p.email.toLowerCase().trim());
    }));
    return set;
  }, [weeksByStatus, project, manager]);

  const managerScope = useCallback(
    (p: PersonWeek) => (project === 'all' ? p.activeProjects.length > 0 : p.activeProjects.includes(project)) && (dept === 'all' || p.departments.includes(dept)),
    [project, dept]
  );

  const counts = useMemo(() => countBands(filteredPeople, weekly), [filteredPeople, weekly]);

  // Evolução semanal: mesmo recorte de projeto, departamento e gerente; clique abre os detalhes da semana
  const trendFilter = useCallback(
    (p: PersonWeek) => (project === 'all' ? p.activeProjects.length > 0 : p.activeProjects.includes(project)) && (dept === 'all' || p.departments.includes(dept)) && (manager === 'all' || p.managers.includes(manager)),
    [project, dept, manager]
  );
  const [trendWeekKeys, setTrendWeekKeys] = useState<string[] | null>(null); // semanas do gráfico (null = todas)
  const trendWeekOptions = useMemo(() => chronological(weeks).reverse().map((w) => {
    const seq = weekSeqOf(w);
    return { value: w.weekKey, label: Number.isFinite(seq) ? weekTitle(seq) : w.label, subtitle: `${formatBR(w.windowStart)} a ${formatBR(w.windowEnd)}` };
  }), [weeks]);
  const trendPicked = useMemo(() => (trendWeekKeys ? trendWeeks.filter((w) => trendWeekKeys.includes(w.weekKey)) : trendWeeks), [trendWeeks, trendWeekKeys]);
  const trendSeries = useMemo(() => engagementSeries(trendPicked, trendFilter), [trendPicked, trendFilter]);
  // Acumulado das semanas marcadas: pessoas-semana engajadas sobre o total, sem afastados
  const trendTotal = useMemo(() => {
    const ppl = chronological(trendPicked).flatMap((w) => w.people.filter((p) => trendFilter(p) && !p.activeAbsence));
    const engaged = ppl.filter((p) => p.engaged).length;
    return { total: ppl.length, engaged, rate: ppl.length ? Math.round((engaged / ppl.length) * 100) : null };
  }, [trendPicked, trendFilter]);
  const trendDetail = useMemo(() => {
    if (!trendKey) return null;
    const point = trendSeries.find((t) => t.key === trendKey);
    const week = trendWeeks.find((w) => w.weekKey === trendKey);
    return point && week ? { point, week } : null;
  }, [trendKey, trendSeries, trendWeeks]);

  // Faixa clicada afeta só a tabela / Score do usuário
  const tablePeople = useMemo(
    () => (band ? filteredPeople.filter((p) => personBand(p, weekly) === band) : filteredPeople),
    [filteredPeople, band, weekly]
  );

  if (loading) {
    return (
      <div className="space-y-5">
        <div className="h-20 rounded-3xl bg-muted animate-pulse" />
        <div className="h-64 rounded-3xl bg-muted animate-pulse" />
        <div className="grid lg:grid-cols-2 gap-5">
          <div className="h-72 rounded-3xl bg-muted animate-pulse" />
          <div className="h-72 rounded-3xl bg-muted animate-pulse" />
        </div>
      </div>
    );
  }

  if (error) {
    return <div className="bg-destructive/10 text-destructive p-4 rounded-2xl border border-destructive/20 text-xs">{error}</div>;
  }

  if (!currentWeek || !segmented) return null;


  return (
    <div className={`space-y-5 transition-opacity ${refreshing ? 'opacity-70' : ''}`}>
      <HeroScoreCard
        weekly={weekly}
        headlinePeriod={headlinePeriod(segmented, segmented.groupName || weekGroupNames?.[segmented.weekKey])}
        periodPhrase={periodPhrase(segmented, weekly)}
        scopePhrase={scopePhrase(project, dept)}
        counts={counts}
        averageProjectsScore={segmented.averageProjectsScore}
        empty={emptyPeriod}
      />

      <SegmentBar
        projects={activeProjects}
        project={project}
        onProject={setProject}
        departments={departmentOptions}
        dept={dept}
        onDept={setDept}
        projectsInScope={dept === 'all' ? activeProjects.length : segmented.projects.length}
        granularity={granularity}
        onGranularityChange={onGranularityChange}
        weeks={weeks}
        weekKey={currentWeek.weekKey}
        onWeek={setWeekKey}
        periodOptions={period.options}
        periodKey={selectedPeriodKey}
        onPeriod={onPeriodChange}
      />

      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span>Status do projeto na semana:</span>
        <StatusPicker selected={statuses} onChange={setStatuses} />
        <span>a aba inteira considera só projetos com {statuses.join(' ou ')} em cada semana; cada gráfico também tem o próprio filtro</span>
      </div>

      {shared && onApplyShared && (
        <SharedViewBar shared={shared} onApply={() => onApplyShared({
          weekKey: currentWeek.weekKey === weeks[weeks.length - 1]?.weekKey ? 'latest' : currentWeek.weekKey, project, dept,
        })} />
      )}

      {!weekly && <PeriodInfoLine period={period.selected} weeksCount={weeksCount} />}

      <CollapsibleCard title="Evolução semanal do engajamento" subtitle={`% da equipe engajada em cada semana e média acumulada · projetos com ${trendStatuses.join(' ou ')} na semana · clique numa barra para ver os detalhes`}
        actions={<span className="flex flex-wrap gap-2">
          <StatusPicker selected={trendStatuses} onChange={setTrendStatuses} />
          <MultiCheckSelect options={trendWeekOptions} selected={trendWeekKeys ?? trendWeekOptions.map((o) => o.value)}
            onChange={(v) => setTrendWeekKeys(v.length === trendWeekOptions.length ? null : v)} noun={['semana', 'semanas']} buttonClassName="h-8 min-w-[150px]" />
        </span>}>
        {trendTotal.rate !== null && (
          <p className="mb-2 text-xs text-muted-foreground">
            Acumulado de {trendSeries.length} {trendSeries.length === 1 ? 'semana' : 'semanas'}: <strong className="text-foreground">{trendTotal.rate}%</strong> ({trendTotal.engaged} de {trendTotal.total} pessoas-semana engajadas)
          </p>
        )}
        <WeeklyTrendChart
          data={trendSeries}
          barName="% engajada na semana"
          lineName="Média acumulada"
          percent
          selectedKey={trendKey}
          onBarClick={(p) => setTrendKey((k) => (k === p.key ? null : p.key ?? null))}
        />
        {trendDetail && (
          <WeekDetailsTable title={trendDetail.point.label} range={trendDetail.point.range} week={trendDetail.week} filter={trendFilter}
            onClose={() => setTrendKey(null)} onSelectPerson={(p) => { setFocusAbsence(false); setSelectedPerson(p); }} />
        )}
      </CollapsibleCard>

      <CollapsibleCard
        title={project === 'all' ? 'Status dos usuários · Projetos' : `Status dos usuários · ${readableProjectName(project)}`}
        subtitle={`${weekly ? 'Pessoas em equipe de projeto' : 'Situação na última semana do período'} · projetos com ${usersStatuses.join(' ou ')} · clique numa barra para ver as pessoas`}
        actions={<StatusPicker selected={usersStatuses} onChange={setUsersStatuses} />}
      >
        <StatusBarChart people={usersPeople} selected={userStatus} onSelect={(k) => setUserStatus((c) => (c === k ? null : k))} />
        {userStatus && (
          <StatusPeopleTable status={userStatus} people={usersPeople} onClose={() => setUserStatus(null)}
            onSelectPerson={(p) => { setFocusAbsence(false); setSelectedPerson(p); }} />
        )}
      </CollapsibleCard>



      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ClassificationCard weekly={weekly} counts={counts} selected={band} onSelect={setBand} />
        <ProjectBarsCard projects={segmented.projects} selected={project} onSelect={setProject} />
      </div>

      <ManagerEngagementChart
        data={apusData ?? null}
        scopeCode={project === 'all' ? null : projectCode(project) || null}
        selected={manager}
        onSelect={setManager}
        syncWeeks={weekNumbersOf(currentWeek, weeks)}
      />

      <PeopleScoreTable
        people={tablePeople}
        weekly={weekly}
        periodGroups={weekly ? null : period.groups}
        bandLabel={band ? BAND_LABELS[band] : null}
        onClearBand={() => setBand(null)}
        onSelectPerson={(p) => { setFocusAbsence(false); setSelectedPerson(p); }}
        onRegisterAbsence={canManage ? (p) => { setFocusAbsence(true); setSelectedPerson(p); } : undefined}
      />

      <AbsenceListCard weeks={weeks} absences={absences} canManage={canManage} onChanged={onAbsenceChanged}
        emails={scopeEmails} range={rangeOf(currentWeek)} scopeText={project === 'all' ? 'pessoas em equipe de projeto' : `equipe de ${readableProjectName(project)}`} />

      <PersonProfileDrawer
        person={selectedPerson}
        onClose={() => setSelectedPerson(null)}
        canEditAbsence={canManage}
        origem="geral"
        focusAbsenceForm={focusAbsence}
        absences={absences}
        onAbsenceChanged={onAbsenceChanged}
      />
    </div>
  );
}
