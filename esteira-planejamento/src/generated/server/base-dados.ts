import { Board0201ProjetosEmPlanejamentoBoard } from '@api/BoardSDK';
import { GROUP_ESTEIRA, GROUP_HISTORICO } from '@generated/lib/grupos';
import getServerApiClient from '@api/api-client.server';
import { BOARD_ID } from '@generated/lib/links';
import { db } from '@vibe/db/server';
import { cacheValido } from '@generated/lib/janela';

/**
 * Cache persistido no banco do app (sobrevive a reinícios do servidor). Vale até a próxima atualização
 * programada (8h e 18h de Brasília); "Recarregar" força a leitura do monday.
 */
const CACHE = { name: 'app_cache' };
async function lerPersistido<T>(chave: string): Promise<{ at: number; dados: T } | null> {
  try {
    const d = await db.collection<{ at: number; dados: T }>(CACHE).doc(chave).get();
    return d?.data && typeof d.data.at === 'number' ? d.data : null;
  } catch (e) {
    console.error('Cache persistido indisponível', chave, e);
    return null;
  }
}
function persistir(chave: string, at: number, dados: unknown) {
  db.collection(CACHE).doc(chave).set({ at, dados }).catch((e: unknown) => console.error('Falha ao persistir o cache', chave, e));
}

/** Avanço do planejamento pelos subitens: Concluído ÷ (subitens − Despriorizado). */
export interface Avanco { concluidos: number; total: number; pct: number | null; pendentes: string[] }

type PaginaSub = { items: { id: string; subitems: { name: string; column_values: { text: string | null }[] }[] | null }[]; cursor: string | null };
const CAMPOS_SUB = 'cursor items { id subitems { name column_values(ids: ["status"]) { text } } }';

async function lerAvanco(): Promise<Map<string, Avanco>> {
  const { client } = await getServerApiClient();
  const mapa = new Map<string, Avanco>();
  const somar = (pg: PaginaSub | undefined) => {
    for (const it of pg?.items ?? []) {
      const subs = (it.subitems ?? []).map((s) => ({ nome: (s.name ?? '').trim(), st: (s.column_values[0]?.text ?? '').trim() }));
      const validos = subs.filter((x) => x.st !== 'Despriorizado');
      const concluidos = validos.filter((x) => x.st === 'Concluído').length;
      const pendentes = validos.filter((x) => x.st !== 'Concluído').map((x) => x.nome).filter(Boolean);
      mapa.set(String(it.id), { concluidos, total: validos.length, pct: validos.length ? Math.round((concluidos / validos.length) * 100) : null, pendentes });
    }
  };
  const r = await client.request<{ boards: { items_page: PaginaSub }[] }>(
    `query($b:[ID!]){ boards(ids:$b){ items_page(limit:100){ ${CAMPOS_SUB} } } }`, { b: [String(BOARD_ID)] });
  let pg: PaginaSub | undefined = r.boards?.[0]?.items_page;
  somar(pg);
  while (pg?.cursor) {
    const n = await client.request<{ next_items_page: PaginaSub }>(
      `query($c:String!){ next_items_page(limit:100, cursor:$c){ ${CAMPOS_SUB} } }`, { c: pg.cursor });
    pg = n.next_items_page;
    somar(pg);
  }
  return mapa;
}

/**
 * Server-side data module for board 02.01 — imported by server functions and used ONLY inside
 * their handlers (so the client build drops the import entirely).
 */
export const COLUMNS = [
  'gerente', 'gerente1', 'statusPlanejamento', 'statusSgi', 'status', 'pontoFocal', 'vignciaContratual',
  'eixo', 'tipoPlanejamento', 'prioridade', 'uf', 'cliente', 'cdigoProjeto',
  'quadroDoPlanejamento', 'painelSgi', 'planilhaPlanejamento',
  'incioPlanejamento', 'dataValidaoSgi', 'msRefernciaResultado',
  'calcPrazoDeConcluso', 'prazoDeConcluso', 'conclusoDoPlanejamento', 'resultadoConclusoPlanejamento', 'tempoDePlanejamento',
  'calcPrazoRegistroSgi', 'prazoRegistroSgi', 'conclusoRegistroSgi', 'resultadoSgi', 'tempoRegistroSgi',
  'prazoDimensionamento', 'conclusoDoDimensionamento', 'diasDimensionamento', 'io211NoPrazo', 'dimensionamentoConcludo',
  'valorDoContrato', 'equipeOr', 'equipePlan', 'oradoInsumos', 'planejadoInsumos', 'oradoTotal', 'planejadoTotal',
  'rSaldoEquipe', 'SaldoEquipe', 'rSaldoInsumos', 'SaldoInsumos', 'rSaldoTotal', 'SaldoTotal',
  'radarMonitoramento', 'alocaoDeEquipe', 'it11', 'it12', 'it13', 'it14',
  // Alocação de Gerentes
  'statusProspeco', 'dataDeAssinatura', 'faixaDeComplexidadeEspelho', 'ltimoProdutoPrevisto', 'alocaoGerente',
  'statusHistricoDeProjetos', 'prazoIncioExecuo', 'prazoTrminoExecuo',
] as const;

/** Every item of Esteira + Histórico with all columns the panel uses (paginated). */
async function buscarBase() {
  const board = new Board0201ProjetosEmPlanejamentoBoard();
  const first = await board
    .items()
    .withColumns([...COLUMNS])
    .where({ group: [GROUP_ESTEIRA, GROUP_HISTORICO] })
    .orderBy({ column: 'name', direction: 'asc' })
    .withPagination({ limit: 500 })
    .execute();
  const items = [...(first?.items ?? [])];
  let cursor = first?.cursor ?? null;
  while (cursor) {
    const next = await board.items().withColumns([...COLUMNS]).withPagination({ limit: 500, cursor }).execute();
    items.push(...(next?.items ?? []));
    cursor = next?.cursor ?? null;
  }
  return items;
}

/** Subitens são lentos de ler (~8 s por página de 100): cache próprio, na mesma janela de 8h/18h. */
let cacheAvanco: { at: number; dados: Record<string, Avanco> } | null = null;
let avancoEmVoo: Promise<Record<string, Avanco>> | null = null;

export async function obterAvanco(force: boolean): Promise<Record<string, Avanco>> {
  if (!force && !cacheAvanco) cacheAvanco = await lerPersistido<Record<string, Avanco>>('avanco');
  if (!force && cacheAvanco && cacheValido(cacheAvanco.at)) return cacheAvanco.dados;
  if (!avancoEmVoo) {
    avancoEmVoo = lerAvanco()
      .then((m) => {
        cacheAvanco = { at: Date.now(), dados: Object.fromEntries(m) };
        persistir('avanco', cacheAvanco.at, cacheAvanco.dados);
        return cacheAvanco.dados;
      })
      .finally(() => { avancoEmVoo = null; });
  }
  // Fora da janela: devolve o anterior na hora e atualiza em segundo plano (os subitens mudam devagar).
  if (cacheAvanco && !force) return cacheAvanco.dados;
  return avancoEmVoo;
}

export type BaseItem = Awaited<ReturnType<typeof buscarBase>>[number];

/** Cache em memória (e no banco do app), válido até a próxima atualização programada (8h / 18h). */
let cache: { at: number; items: BaseItem[] } | null = null;
/** In-flight read and the `versao` it started at (a read started before a write is never reused after it). */
let emVoo: { v: number; p: Promise<BaseItem[]> } | null = null;
/** Bumped after every write to 02.01; a read that started at an older version never fills the cache. */
let versao = 0;
/** True after a write: obterBase waits for a fresh read instead of serving the old cache. */
let sujo = false;
/** Items re-read after a write (fresh), re-applied over any full read that lands later. */
const frescos = new Map<string, { v: number; item: BaseItem }>();

/** Call after ANY write to 02.01 (updateProjeto / gravarAlocacao). */
export function invalidarBase() {
  versao++;
  sujo = true;
}

function recarregar(): Promise<BaseItem[]> {
  if (emVoo && emVoo.v === versao) return emVoo.p;
  const v0 = versao;
  const p = buscarBase()
    .then((items) => {
      // Race with a write: discard (don't cache) a read that started before it.
      if (versao !== v0) return items;
      // Fresh single-item re-reads newer than this read's start win over it.
      const merged = items.map((i) => {
        const f = frescos.get(i.id);
        return f && f.v > v0 ? f.item : i;
      });
      for (const [id, f] of frescos) if (f.v <= v0) frescos.delete(id);
      cache = { at: Date.now(), items: merged };
      sujo = false;
      persistir('base', cache.at, merged);
      return merged;
    })
    .finally(() => {
      if (emVoo?.p === p) emVoo = null;
    });
  emVoo = { v: v0, p };
  return p;
}

let tentouPersistido = false;

export async function obterBase(force: boolean): Promise<{ items: BaseItem[]; atualizadoEm: string }> {
  if (!cache && !tentouPersistido) {
    tentouPersistido = true;
    const p = await lerPersistido<BaseItem[]>('base');
    if (p && !cache) cache = { at: p.at, items: p.dados };
  }
  if (!force && !sujo && cache && cacheValido(cache.at)) {
    return { items: cache.items, atualizadoEm: new Date(cache.at).toISOString() };
  }
  const v = versao;
  let items = await recarregar();
  // A write landed during the read: read once more so the caller never gets pre-write data.
  if (versao !== v) items = await recarregar();
  return { items, atualizadoEm: new Date(cache?.at ?? Date.now()).toISOString() };
}

/** Re-reads one item (fresh formulas) and applies it to the cache; an older revalidation can't overwrite it. */
export async function relerItem(id: string) {
  const v = versao;
  const fresh = await new Board0201ProjetosEmPlanejamentoBoard().item(id).withColumns([...COLUMNS]).execute();
  if (fresh) {
    frescos.set(fresh.id, { v, item: fresh });
    if (cache) {
      const existe = cache.items.some((i) => i.id === fresh.id);
      cache = { ...cache, items: existe ? cache.items.map((i) => (i.id === fresh.id ? fresh : i)) : [...cache.items, fresh] };
      persistir('base', cache.at, cache.items);
    }
  }
  return fresh;
}

/** Atualização programada: às 8h e às 18h o servidor relê o monday sozinho, se estiver no ar. */
let agendado = false;
export function agendarAtualizacoes() {
  if (agendado) return;
  agendado = true;
  setInterval(() => {
    if (cache && !cacheValido(cache.at)) recarregar().catch((e: unknown) => console.error('Atualização programada da base falhou', e));
    if (cacheAvanco && !cacheValido(cacheAvanco.at)) obterAvanco(true).catch((e: unknown) => console.error('Atualização programada do avanço falhou', e));
  }, 60_000).unref?.();
}
