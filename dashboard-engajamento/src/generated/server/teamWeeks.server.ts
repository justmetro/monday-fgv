// Projeto de cada equipe em cada semana pelo quadro Relatórios dos projetos (grupo Equipes - Por Semana):
// o nome do item é o nome da equipe e a coluna conectada é o projeto. Vale antes do de-para.
import { apusCached } from '../../../server/apus';
import type { StoredProjectItem } from '@generated/models';
import { normalizeName, type TeamWeeks } from '@generated/lib/projectMatcher';

const codeOf = (s: string) => s.match(/(\d{4})\s*\/\s*(\d{3})/)?.slice(1).join('/') ?? '';

export async function loadTeamWeeks(projects: StoredProjectItem[]): Promise<TeamWeeks> {
  const out: TeamWeeks = {};
  try {
    const byCode = new Map<string, string>();
    projects.forEach((p) => { const c = codeOf(p.name) || codeOf(p.sgi ?? ''); if (c && !byCode.has(c)) byCode.set(c, p.name); });
    (await apusCached()).rows.forEach((r) => {
      const name = byCode.get(codeOf(r.code) || codeOf(r.project));
      const team = normalizeName(r.team);
      if (name && team) (out[team] ??= []).push([r.weekNumber, name]);
    });
    Object.values(out).forEach((l) => l.sort((a, b) => b[0] - a[0]));
  } catch (e) {
    console.error('Equipes por semana do quadro Relatórios dos projetos', (e as Error)?.message);
  }
  return out;
}
