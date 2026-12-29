// Atualizações por usuário por semana (APUS), lidas do quadro "Relatórios dos projetos - Monday"
// (grupo "Equipes - Por Semana"), o mesmo usado nos gráficos do quadro. Cada item é um projeto numa semana,
// com o total acumulado de atualizações e o número de usuários.
import { gql } from './monday';
import { mongo } from './mongo';
import { saturdayIso, seqFromBoardLabel } from '../src/generated/lib/weekSeq';

export const APUS_BOARD_ID = (process.env.APUS_BOARD_ID || '18420326098').trim();
const WEEKS_GROUP = 'group_mkzj2gt8'; // Equipes - Por Semana
const PROJECTS_GROUP = 'group_mm3a6mqg'; // Projetos
const CACHE_MIN = 30;

export interface ApusRow {
  team: string; // nome do item (equipe do projeto)
  project: string; // projeto conectado
  code: string; // AAAA/NNN do projeto conectado
  managers: string[]; // Gerente Real
  weekNumber: number; // seq contínuo da semana (lib/weekSeq: semana 0 = 15/02/2026; não reinicia em 2027)
  weekLabel: string; // "39 Sem 15/11 a 21/11"
  updates: number; // N° atualizações (acumulado)
  users: number; // Usuários totais
  weeksOnPlatform: number | null;
  apus: number | null; // (atualizações ÷ usuários) ÷ semanas na plataforma até o sábado da semana (fixo por semana)
  status: string; // Status Real do projeto conectado (hoje)
  weekStatus: string; // Status Real gravado na própria linha da semana (fixo por semana)
  weekExec: boolean | null; // Status da Execução da linha da semana: Execução ativa (true) ou inativa (false)
  startDate: string | null; // Início na plataforma (AAAA-MM-DD)
  pctEngaged: number | null; // % usuários engajados na semana (0 a 100)
  engaged: number | null; // # usuários engajados na semana
  minUpdates: number | null; // Mínimo esperado: usuários × semanas na plataforma até o sábado da semana
  gap: number | null; // GAP: mínimo esperado − atualizações acumuladas (0 quando passou do mínimo)
  weeksAtWeek: number | null; // semanas na plataforma no sábado da semana da linha
}

/** Só projetos nestes status entram no app. */
export const ACTIVE_STATUSES = ['Em planejamento', 'Em execução', 'Em encerramento'];

export interface ApusData {
  rows: ApusRow[];
  weeks: { weekNumber: number; weekLabel: string }[]; // mais recente primeiro
  boardId: string;
  readAt: string;
}

type Cv = { id: string; text: string | null; display_value?: string; linked_item_ids?: string[] };
type Item = { id: string; name: string; column_values: Cv[] };

async function readGroup(group: string, cols: string[]): Promise<Item[]> {
  const fields = '{ id name column_values(ids: $c) { id text ... on FormulaValue { display_value } ... on MirrorValue { display_value } ... on BoardRelationValue { linked_item_ids } } }';
  const out: Item[] = [];
  const first = await gql<{ boards: { groups: { items_page: { cursor: string | null; items: Item[] } }[] }[] }>(
    `query ($b: [ID!], $g: [String], $c: [String!]) { boards(ids: $b) { groups(ids: $g) { items_page(limit: 500) { cursor items ${fields} } } } }`,
    { b: [APUS_BOARD_ID], g: [group], c: cols });
  let page = first.boards[0]?.groups[0]?.items_page;
  while (page) {
    out.push(...page.items);
    if (!page.cursor) break;
    const r = await gql<{ next_items_page: { cursor: string | null; items: Item[] } }>(
      `query ($k: String!, $c: [String!]) { next_items_page(cursor: $k, limit: 500) { cursor items ${fields} } }`, { k: page.cursor, c: cols });
    page = r.next_items_page;
  }
  return out;
}

const n = (v: string | null | undefined) => {
  if (v === null || v === undefined || String(v).trim() === '' || v === 'null') return null;
  const x = Number(String(v ?? '').replace(',', '.'));
  return Number.isFinite(x) ? x : null;
};

async function readBoard(): Promise<ApusData> {
  const [projects, items] = await Promise.all([
    readGroup(PROJECTS_GROUP, ['text_mkyg1502', 'color_mm54274v', 'date_mm4xh2h8']),
    readGroup(WEEKS_GROUP, ['color_mm4wwfr5', 'numeric_mm4w7f8e', 'numeric_mm4wrmjz', 'lookup_mm4xdrwf', 'formula_mm4xx5rq', 'board_relation_mm4xzvhq', 'dropdown_mm6tr0v2', 'numeric_mm4w3a7f', 'numeric_mm4wqzj8', 'color_mm54274v', 'dropdown_mm9ke0jf', 'formula_mm8tfyvy', 'formula_mm8tbse3', 'color_mm9qx3ng']),
  ]);
  const pcv = (p: Item, id: string) => (p.column_values.find((c) => c.id === id)?.text ?? '').trim();
  const proj = new Map(projects.map((p) => [String(p.id), {
    name: p.name,
    code: pcv(p, 'text_mkyg1502') || (p.name.match(/(\d{4}\/\d{3})/)?.[1] ?? ''),
    status: pcv(p, 'color_mm54274v'),
    startDate: pcv(p, 'date_mm4xh2h8') || null,
  }]));
  const all: ApusRow[] = [];
  for (const it of items) {
    const cv = (id: string) => it.column_values.find((c) => c.id === id);
    // Semana de referência: coluna nova (lista suspensa) desde a semana 40; a antiga (status) fica como reserva
    const weekLabel = ((cv('dropdown_mm9ke0jf')?.text ?? '').trim() || (cv('color_mm4wwfr5')?.text ?? '').trim());
    const seq = seqFromBoardLabel(weekLabel);
    if (!Number.isFinite(seq)) continue;
    const linked = proj.get(String(cv('board_relation_mm4xzvhq')?.linked_item_ids?.[0] ?? ''));
    if (!linked) continue;
    // Todos os status: o recorte de ativos é feito no navegador pelo status de cada semana (histórico fica estático)
    const updates = n(cv('numeric_mm4w7f8e')?.text) ?? 0;
    const users = n(cv('numeric_mm4wrmjz')?.text) ?? 0;
    const fromBoard = n(cv('formula_mm4xx5rq')?.display_value);
    // Semanas na plataforma: do início até hoje, como a fórmula do quadro
    const weeksOnPlatform = linked.startDate ? Math.max(1, Math.round((Date.now() - new Date(`${linked.startDate}T12:00:00Z`).getTime()) / (7 * 86400000))) : n(cv('lookup_mm4xdrwf')?.display_value);
    // GAP fixo por semana: semanas na plataforma contadas até o sábado da semana da linha (não até hoje)
    const weeksAtWeek = linked.startDate
      ? Math.max(1, Math.round((new Date(`${saturdayIso(seq)}T12:00:00Z`).getTime() - new Date(`${linked.startDate}T12:00:00Z`).getTime()) / (7 * 86400000)))
      : null;
    // APUS fixo por semana: a fórmula do quadro divide pelas semanas até hoje e muda a cada semana que passa
    const apus = users && weeksAtWeek ? updates / users / weeksAtWeek : fromBoard;
    const minUpdates = users > 0 && weeksAtWeek !== null ? users * weeksAtWeek : n(cv('formula_mm8tfyvy')?.display_value);
    const gap = minUpdates === null ? n(cv('formula_mm8tbse3')?.display_value) : Math.max(0, minUpdates - updates);
    const execText = (cv('color_mm9qx3ng')?.text ?? '').trim().toLowerCase();
    all.push({
      team: it.name.trim(), project: linked.name, code: linked.code, status: linked.status, weekStatus: (cv('color_mm54274v')?.text ?? '').trim(), startDate: linked.startDate,
      pctEngaged: n(cv('numeric_mm4w3a7f')?.text),
      engaged: n(cv('numeric_mm4wqzj8')?.text),
      minUpdates, gap, weeksAtWeek,
      weekExec: execText.includes('ativa') ? !execText.includes('inativa') : null,
      managers: (cv('dropdown_mm6tr0v2')?.text ?? '').split(',').map((s) => s.trim()).filter(Boolean),
      weekNumber: seq, weekLabel: weekLabel.replace(/\s+/g, ' '), updates, users, weeksOnPlatform,
      apus: apus === null ? null : Math.round(apus * 100) / 100,
    });
  }
  // Todas as semanas (o engajamento por gerente usa o histórico inteiro)
  const rows = all;
  const weeks = [...new Map(rows.map((r) => [r.weekNumber, r.weekLabel])).entries()]
    .sort((a, b) => b[0] - a[0]).map(([weekNumber, weekLabel]) => ({ weekNumber, weekLabel }));
  return { rows, weeks, boardId: APUS_BOARD_ID, readAt: new Date().toISOString() };
}

/** Última cópia guardada, de qualquer idade (sem cópia, lê o quadro). */
export async function apusCached(): Promise<ApusData> {
  const c = await (await mongo()).collection<{ _id: string; data: ApusData }>('apus_cache').findOne({ _id: 'v8' });
  return c?.data ?? apusData();
}

/** Lê o quadro no máximo a cada 30 minutos (ou na hora, com force). */
export async function apusData(force = false): Promise<ApusData> {
  const col = (await mongo()).collection<{ _id: string; data: ApusData }>('apus_cache');
  if (!force) {
    const c = await col.findOne({ _id: 'v8' });
    if (c && Date.now() - new Date(c.data.readAt).getTime() < CACHE_MIN * 60000) return c.data;
  }
  const data = await readBoard();
  await col.replaceOne({ _id: 'v8' }, { data }, { upsert: true });
  return data;
}
