// Status e gerente de um projeto numa semana: registro da semana (gravado a cada atualização do painel)
// ou, sem registro, a última data de status até o fim da semana no Histórico de Projetos.
import type { ProjectStatusData } from '../../../server/projectHistory';
import type { ApusRow } from '../../../server/apus';
import { normText } from './weekdays';

export const EXEC_STATUS = 'Em execução';

export interface ProjectWeekInfo { status: string | null; managers: string[]; source: 'registro' | 'datas' | 'sem dados' }

export function projectWeekResolver(data: ProjectStatusData | null, apusRows: ApusRow[] = []) {
  const byCode = new Map((data?.projects ?? []).map((p) => [p.code, p]));
  const snaps = new Map((data?.snapshots ?? []).map((s) => [s.weekNumber, s]));
  // Gerente Real do quadro Relatórios dos projetos, por código e semana
  const apusMgr = new Map<string, string[]>();
  apusRows.forEach((r) => { if (r.code && r.managers.length) apusMgr.set(`${r.code}|${r.weekNumber}`, r.managers); });
  return (code: string, weekNumber: number, weekEndIso: string): ProjectWeekInfo => {
    const snap = snaps.get(weekNumber)?.projects[code];
    if (snap) return { status: snap.status, managers: snap.managers, source: 'registro' };
    const p = byCode.get(code);
    let status: string | null = null;
    if (p) {
      let best = '';
      Object.entries(p.statusDates).forEach(([s, d]) => { if (d <= weekEndIso && d >= best) { best = d; status = s; } });
    }
    const managers = apusMgr.get(`${code}|${weekNumber}`) ?? p?.managers ?? [];
    return { status, managers, source: status ? 'datas' : 'sem dados' };
  };
}

export const sameName = (a: string, b: string) => normText(a).replace(/\s+/g, ' ').trim() === normText(b).replace(/\s+/g, ' ').trim();

export const ACTIVE_STATUS_LIST = ['Em planejamento', 'Em execução', 'Em encerramento'];

/** Sábado da "Semana N" do quadro Relatórios dos projetos (semana 0 = 15/02 a 21/02/2026). */
export function apusWeekEndIso(n: number): string {
  return new Date(Date.UTC(2026, 1, 21 + 7 * n)).toISOString().slice(0, 10);
}

/** Status do projeto da linha do APUS na semana dela (Status Real da linha, registro, datas do Histórico ou, sem nada, o Status Real atual). */
export function apusRowStatus(resolve: ReturnType<typeof projectWeekResolver>, r: ApusRow): string {
  // Status Real gravado na linha da semana no quadro Relatórios dos projetos vale primeiro (é fixo por semana)
  if (r.weekStatus) return r.weekStatus;
  return resolve(r.code, r.weekNumber, apusWeekEndIso(r.weekNumber)).status ?? r.status;
}
