// Status e gerente de um projeto numa semana: registro da semana (gravado a cada atualização do painel)
// ou, sem registro, a última data de status até o fim da semana no Histórico de Projetos.
import type { ProjectStatusData } from '../../../server/projectHistory';
import type { ApusRow } from '../../../server/apus';
import { normText } from './weekdays';
import { saturdayIso } from './weekSeq';

export const EXEC_STATUS = 'Em execução';

export interface ProjectWeekInfo { status: string | null; exec: boolean | null; managers: string[]; source: 'quadro' | 'registro' | 'datas' | 'sem dados' }

const nameKey = (s: string) => normText(s).replace(/^\s*\d{4}\s*\/\s*\d{3}\s*\|?\s*/, '').replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * Status de cada projeto em cada semana (weekNumber = seq de lib/weekSeq). Ordem:
 * 1) linha da semana no quadro Relatórios dos projetos (Status Real e Status da Execução, fixos por semana);
 * 2) registro gravado na atualização do painel; 3) datas de status do Histórico de Projetos.
 * `name` permite achar projetos sem código AAAA/NNN pelo nome.
 */
export function projectWeekResolver(data: ProjectStatusData | null, apusRows: ApusRow[] = []) {
  const byCode = new Map((data?.projects ?? []).map((p) => [p.code, p]));
  const snaps = new Map((data?.snapshots ?? []).map((s) => [s.weekNumber, s]));
  const board = new Map<string, { status: string; exec: boolean | null }>();
  const putBoard = (k: string, v: { status: string; exec: boolean | null }) => {
    const cur = board.get(k);
    // Projeto com mais de uma equipe: vale a linha ativa
    if (!cur || (v.exec && !cur.exec) || (!cur.status && v.status)) board.set(k, v);
  };
  (data?.boardWeeks ?? []).forEach((b) => {
    const v = { status: b.status, exec: b.exec };
    if (b.code) putBoard(`c|${b.code}|${b.seq}`, v);
    if (b.project) putBoard(`n|${nameKey(b.project)}|${b.seq}`, v);
    if (b.team) putBoard(`n|${nameKey(b.team)}|${b.seq}`, v);
  });
  // Gerente Real do quadro Relatórios dos projetos, por código e semana
  const apusMgr = new Map<string, string[]>();
  apusRows.forEach((r) => { if (r.code && r.managers.length) apusMgr.set(`${r.code}|${r.weekNumber}`, r.managers); });
  return (code: string, weekNumber: number, weekEndIso: string, name?: string): ProjectWeekInfo => {
    const b = (code ? board.get(`c|${code}|${weekNumber}`) : undefined) ?? (name ? board.get(`n|${nameKey(name)}|${weekNumber}`) : undefined);
    const snap = code ? snaps.get(weekNumber)?.projects[code] : undefined;
    const mgrs = () => snap?.managers ?? apusMgr.get(`${code}|${weekNumber}`) ?? byCode.get(code)?.managers ?? [];
    if (b?.status) return { status: b.status, exec: b.exec ?? execFallback(b.status), managers: mgrs(), source: 'quadro' };
    if (snap) return { status: snap.status, exec: b?.exec ?? execFallback(snap.status), managers: snap.managers, source: 'registro' };
    const p = code ? byCode.get(code) : undefined;
    let status: string | null = null;
    if (p) {
      let best = '';
      Object.entries(p.statusDates).forEach(([s, d]) => { if (d <= weekEndIso && d >= best) { best = d; status = s; } });
    }
    const managers = apusMgr.get(`${code}|${weekNumber}`) ?? p?.managers ?? [];
    return { status, exec: b?.exec ?? execFallback(status), managers, source: status ? 'datas' : 'sem dados' };
  };
}

export const sameName = (a: string, b: string) => normText(a).replace(/\s+/g, ' ').trim() === normText(b).replace(/\s+/g, ' ').trim();

/** Mesmo gerente mesmo com nome abreviado num dos quadros ("Rafaela Rodrigues" e "Rafaela Caruline Rodrigues"). */
export const sameManager = (a: string, b: string) => {
  if (sameName(a, b)) return true;
  const ta = normText(a).split(/\s+/).filter(Boolean), tb = normText(b).split(/\s+/).filter(Boolean);
  const [short, long] = ta.length <= tb.length ? [ta, tb] : [tb, ta];
  return short.length >= 2 && short[0] === long[0] && short.every((t) => long.includes(t));
};

export const ACTIVE_STATUS_LIST = ['Em planejamento', 'Em execução', 'Em encerramento'];

/** Coluna Status da Execução do quadro Relatórios dos projetos, usada como filtro (padrão dos gráficos). */
export const EXEC_ACTIVE = 'Execução ativa';
export const STATUS_FILTER_OPTIONS = [EXEC_ACTIVE, ...ACTIVE_STATUS_LIST];
export const DEFAULT_STATUS_FILTER = [EXEC_ACTIVE];

/** Sem a coluna na semana: Em execução conta como execução ativa. */
export function execFallback(status: string | null | undefined): boolean | null {
  return status ? status === EXEC_STATUS : null;
}

/** O projeto-semana entra no filtro: Execução ativa marcada e execução ativa, ou o status está entre os marcados. */
export function passesStatus(selected: string[], status: string | null | undefined, exec: boolean | null | undefined): boolean {
  return (exec === true && selected.includes(EXEC_ACTIVE)) || (!!status && selected.includes(status));
}

/** Sábado da semana (seq; semana 0 = 15/02 a 21/02/2026). */
export function apusWeekEndIso(n: number): string {
  return saturdayIso(n);
}

/** Execução ativa da linha do APUS na semana dela (coluna da linha; sem ela, resolver ou status). */
export function apusRowExec(resolve: ReturnType<typeof projectWeekResolver>, r: ApusRow): boolean | null {
  if (r.weekExec !== null && r.weekExec !== undefined) return r.weekExec;
  const info = resolve(r.code, r.weekNumber, apusWeekEndIso(r.weekNumber), r.project);
  return info.exec ?? execFallback(apusRowStatus(resolve, r));
}

/** Linha do APUS passa no filtro de status. */
export function apusRowPasses(resolve: ReturnType<typeof projectWeekResolver>, r: ApusRow, selected: string[]): boolean {
  return passesStatus(selected, apusRowStatus(resolve, r), apusRowExec(resolve, r));
}

/** Status do projeto da linha do APUS na semana dela (Status Real da linha, registro, datas do Histórico ou, sem nada, o Status Real atual). */
export function apusRowStatus(resolve: ReturnType<typeof projectWeekResolver>, r: ApusRow): string {
  // Status Real gravado na linha da semana no quadro Relatórios dos projetos vale primeiro (é fixo por semana)
  if (r.weekStatus) return r.weekStatus;
  return resolve(r.code, r.weekNumber, apusWeekEndIso(r.weekNumber), r.project).status ?? r.status;
}
