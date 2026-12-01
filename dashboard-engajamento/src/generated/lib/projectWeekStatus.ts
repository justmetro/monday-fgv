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
