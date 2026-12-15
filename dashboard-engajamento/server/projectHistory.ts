// Status e gerente de cada projeto por semana, a partir do quadro Histórico de Projetos.
// - Leitura do quadro com cache de 30 min (coleção project_history_cache).
// - Registro por semana (coleção project_week_snapshots): gravado a cada atualização semanal do painel,
//   com o status e o gerente atual de cada projeto naquele momento.
// - Semanas sem registro: status pelas colunas de data de cada status do quadro (a última data até o fim da semana)
//   e gerente pela coluna Gerente Real do quadro Relatórios dos projetos naquela semana (feito no navegador).
import { gql } from './monday';
import { mongo } from './mongo';
import { apusData } from './apus';
import { seqFromName } from '../src/generated/lib/weekSeq';

export const HISTORY_BOARD_ID = (process.env.HISTORY_BOARD_ID || '18399249920').trim();
const CACHE_MIN = 30;

// Colunas de data de entrada em cada status (quadro Histórico de Projetos)
const STATUS_DATE_COLS: Record<string, string> = {
  date_mm83dga7: 'Aguardando planejamento',
  date_mm83spxk: 'Iniciação',
  date_mm83mnpj: 'Em planejamento',
  date_mm83gnw7: 'Plan: Aguardando Aprovação SGI',
  date_mm83b6tm: 'Em execução',
  date_mm83h9ar: 'Em encerramento',
  date_mm83gptr: 'Pagamento pendente',
  date_mm83a2wx: 'Finalizado',
  date_mm838t6m: 'Pausado',
};

export interface ProjectHistoryItem {
  code: string; // AAAA/NNN
  name: string;
  status: string; // status atual
  managers: string[]; // Gerente atual
  statusDates: Record<string, string>; // status -> AAAA-MM-DD em que entrou
}
export interface ProjectWeekSnapshot {
  weekNumber: number;
  group: string;
  capturedAt: string;
  projects: Record<string, { status: string; managers: string[] }>; // por código
}
/** Linha da semana no quadro Relatórios dos projetos (grupo Equipes - Por Semana): fixa por semana. */
export interface BoardWeekStatus {
  seq: number;
  code: string;
  project: string; // projeto conectado
  team: string; // nome do item (equipe)
  status: string; // Status Real da linha
  exec: boolean | null; // Status da Execução da linha (Execução ativa)
}
export interface ProjectStatusData {
  projects: ProjectHistoryItem[];
  snapshots: ProjectWeekSnapshot[];
  boardWeeks?: BoardWeekStatus[];
  readAt: string;
}

type Item = { name: string; column_values: { id: string; text: string | null }[] };

async function readBoard(): Promise<ProjectHistoryItem[]> {
  const cols = ['text_mm1ask76', 'status', 'dropdown_mm15b621', ...Object.keys(STATUS_DATE_COLS)];
  const fields = '{ name column_values(ids: $c) { id text } }';
  const out: Item[] = [];
  const first = await gql<{ boards: { items_page: { cursor: string | null; items: Item[] } }[] }>(
    `query ($b: [ID!], $c: [String!]) { boards(ids: $b) { items_page(limit: 500) { cursor items ${fields} } } }`,
    { b: [HISTORY_BOARD_ID], c: cols });
  let page = first.boards[0]?.items_page;
  while (page) {
    out.push(...page.items);
    if (!page.cursor) break;
    const r = await gql<{ next_items_page: { cursor: string | null; items: Item[] } }>(
      `query ($k: String!, $c: [String!]) { next_items_page(cursor: $k, limit: 500) { cursor items ${fields} } }`, { k: page.cursor, c: cols });
    page = r.next_items_page;
  }
  return out.map((it) => {
    const t = (id: string) => (it.column_values.find((c) => c.id === id)?.text ?? '').trim();
    const statusDates: Record<string, string> = {};
    Object.entries(STATUS_DATE_COLS).forEach(([id, label]) => { const v = t(id); if (/^\d{4}-\d{2}-\d{2}/.test(v)) statusDates[label] = v.slice(0, 10); });
    return {
      code: t('text_mm1ask76') || (it.name.match(/(\d{4}\/\d{3})/)?.[1] ?? ''),
      name: it.name.trim(),
      status: t('status'),
      managers: t('dropdown_mm15b621').split(',').map((s) => s.trim()).filter(Boolean),
      statusDates,
    };
  }).filter((p) => p.code);
}

async function projects(force = false): Promise<{ list: ProjectHistoryItem[]; readAt: string }> {
  const col = (await mongo()).collection<{ _id: string; list: ProjectHistoryItem[]; readAt: string }>('project_history_cache');
  if (!force) {
    const c = await col.findOne({ _id: 'v1' });
    if (c && Date.now() - new Date(c.readAt).getTime() < CACHE_MIN * 60000) return c;
  }
  const list = await readBoard();
  const readAt = new Date().toISOString();
  await col.replaceOne({ _id: 'v1' }, { list, readAt }, { upsert: true });
  return { list, readAt };
}

/** Grava (ou regrava) o status e o gerente de todos os projetos para a semana do grupo "Semana N". */
export async function captureProjectWeek(group: string, weekEndIso?: string | null): Promise<void> {
  const weekNumber = seqFromName(group, weekEndIso ?? null);
  if (!Number.isFinite(weekNumber)) return;
  const { list } = await projects(true);
  const snap: ProjectWeekSnapshot = {
    weekNumber, group, capturedAt: new Date().toISOString(),
    projects: Object.fromEntries(list.map((p) => [p.code, { status: p.status, managers: p.managers }])),
  };
  const col = (await mongo()).collection<ProjectWeekSnapshot & { _id: string }>('project_week_snapshots');
  await col.replaceOne({ _id: `w${weekNumber}` }, snap, { upsert: true });
}

export async function projectStatusData(): Promise<ProjectStatusData> {
  const { list, readAt } = await projects();
  const col = (await mongo()).collection<ProjectWeekSnapshot & { _id: string }>('project_week_snapshots');
  const snapshots = (await col.find({}).toArray()).map(({ _id, ...s }) => s);
  let boardWeeks: BoardWeekStatus[] = [];
  try {
    boardWeeks = (await apusData()).rows.map((r) => ({ seq: r.weekNumber, code: r.code, project: r.project, team: r.team, status: r.weekStatus, exec: r.weekExec }));
  } catch (e) { console.error('Status das semanas no quadro Relatórios dos projetos', e); }
  return { projects: list, snapshots, boardWeeks, readAt };
}
