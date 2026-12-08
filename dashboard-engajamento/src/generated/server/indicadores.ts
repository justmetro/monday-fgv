// Motor de Indicadores: leitura do catálogo (quadros Base de Indicadores e Regras), dos projetos do Histórico
// e dos indicadores atuais de cada quadro de projeto. O motor e o diagnóstico rodam no navegador (lib/motorIndicadores.ts);
// a criação dos itens no quadro do projeto é feita pelo navegador de quem usa a aba (login da pessoa).
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { currentCtx } from '../../../server/context';
import { gql as gqlBase } from '../../../server/monday';
import { tokenCobranca } from '../../../server/oauth';
import { mongo } from '../../../server/mongo';

export const BASE_INDICADORES = '18443226845';
export const REGRAS_INDICADORES = '18443226847';
const HISTORICO = '18399249920';
const H_LINK = 'link_mm1sc0k6';
const H_GERENTE = 'dropdown_mm15b621';
const H_EMAIL = 'email_mm90t3f1';
const H_CODIGO = 'text_mm1ask76';

// Os quadros de catálogo ficam num workspace fechado: a leitura usa a autorização da cobrança (admin) quando existir.
async function gql<T = any>(q: string, v: Record<string, unknown> = {}): Promise<T> {
  const tk = (await tokenCobranca().catch(() => null))?.token ?? undefined;
  return gqlBase<T>(q, v, tk);
}

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const json = (v: string | null | undefined) => { try { return v ? JSON.parse(v) : null; } catch { return null; } };

async function todosItens(board: string, cols: string[] | null, grupos?: string[]) {
  const campos = `cursor items { id name group { id title } column_values${cols ? '(ids: $c)' : ''} { id text value ... on BoardRelationValue { linked_item_ids } } }`;
  const out: any[] = [];
  const vars: Record<string, unknown> = { b: [board] };
  if (cols) vars.c = cols;
  const decl = `$b: [ID!]${cols ? ', $c: [String!]' : ''}`;
  const pagina = async (page: any) => {
    out.push(...(page?.items ?? []));
    while (page?.cursor) {
      const n = await gql<any>(`query ($k: String!${cols ? ', $c: [String!]' : ''}) { next_items_page(limit: 500, cursor: $k) { ${campos} } }`, cols ? { k: page.cursor, c: cols } : { k: page.cursor });
      page = n?.next_items_page;
      out.push(...(page?.items ?? []));
    }
  };
  if (grupos?.length) {
    const d = await gql<any>(`query (${decl}, $g: [String]) { boards(ids: $b) { groups(ids: $g) { items_page(limit: 500) { ${campos} } } } }`, { ...vars, g: grupos });
    for (const g of d?.boards?.[0]?.groups ?? []) await pagina(g.items_page);
  } else {
    const d = await gql<any>(`query (${decl}) { boards(ids: $b) { items_page(limit: 500) { ${campos} } } }`, vars);
    await pagina(d?.boards?.[0]?.items_page);
  }
  return out;
}
const valores = (it: any) => Object.fromEntries((it.column_values ?? []).map((c: any) => [c.id, c]));
const txt = (cv: any, id: string) => String(cv[id]?.text ?? '').trim();
const num = (cv: any, id: string) => { const t = txt(cv, id); if (!t) return null; const n = Number(t.replace(',', '.')); return Number.isFinite(n) ? n : null; };

// ---------- catálogo ----------
export interface IndicadorCat { id: string; codigo: string; nome: string; eixo: string; objetivo: string; bloco: 'KR' | 'KPI'; pai: string; meta: number | null; metaTexto: string; unidade: string; polaridade: string; modalidade: string; temporalidade: string; formula: string; orientacoes: string; situacao: string; ordem: number }
export interface ObjetivoCat { id: string; codigo: string; eixo: string; nome: string; texto: string; modelo: string; tipologia: string; ordem: number }
export interface EixoCat { codigo: string; nome: string; texto: string; ordem: number }
export interface Catalogo { eixos: EixoCat[]; objetivos: ObjetivoCat[]; indicadores: IndicadorCat[]; parametros: { maxObjetivos: number; maxKpis: number; minKpis: number }; quadros: { base: string; regras: string }; vazio: boolean; lidoEm: string }

let cache: { at: number; c: Catalogo } | null = null;

async function lerCatalogo(forcar = false): Promise<Catalogo> {
  if (!forcar && cache && Date.now() - cache.at < 60_000) return cache.c;
  const [base, regras] = await Promise.all([todosItens(BASE_INDICADORES, null), todosItens(REGRAS_INDICADORES, null)]);
  const indicadores: IndicadorCat[] = [];
  for (const it of base) {
    const cv = valores(it);
    if (txt(cv, 'ativo') === 'Não') continue;
    const bloco = txt(cv, 'bloco') === 'KR' ? 'KR' : 'KPI';
    indicadores.push({
      id: String(it.id), codigo: txt(cv, 'codigo') || `ID${it.id}`, nome: it.name, eixo: txt(cv, 'eixo'), objetivo: txt(cv, 'objetivo'), bloco,
      pai: bloco === 'KR' ? '' : txt(cv, 'kr_vinculado'), meta: num(cv, 'meta'), metaTexto: txt(cv, 'meta_texto'), unidade: txt(cv, 'unidade') || 'Porcentagem',
      polaridade: txt(cv, 'polaridade') || 'Quanto mais, melhor', modalidade: txt(cv, 'modalidade') || 'Ambos', temporalidade: txt(cv, 'temporalidade'),
      formula: txt(cv, 'formula'), orientacoes: txt(cv, 'orientacoes'), situacao: txt(cv, 'situacao'), ordem: num(cv, 'ordem') ?? 9999,
    });
  }
  indicadores.sort((a, b) => a.ordem - b.ordem);
  const objetivos: ObjetivoCat[] = [], eixos: EixoCat[] = [];
  const parametros = { maxObjetivos: 3, maxKpis: 3, minKpis: 1 };
  for (const it of regras) {
    const cv = valores(it);
    const g = norm(it.group?.title ?? '');
    if (txt(cv, 'ativo') === 'Não') continue;
    if (g.startsWith('objetivo')) objetivos.push({ id: String(it.id), codigo: txt(cv, 'codigo'), eixo: txt(cv, 'eixo'), nome: it.name, texto: txt(cv, 'texto'), modelo: txt(cv, 'modelo'), tipologia: txt(cv, 'tipologia'), ordem: num(cv, 'ordem') ?? 999 });
    else if (g.startsWith('eixo')) eixos.push({ codigo: txt(cv, 'codigo') || txt(cv, 'eixo'), nome: it.name, texto: txt(cv, 'texto'), ordem: num(cv, 'ordem') ?? 99 });
    else if (g.startsWith('parametro')) {
      const v = num(cv, 'valor'); const n = norm(it.name);
      if (v == null) continue;
      if (n.includes('objetivo')) parametros.maxObjetivos = v;
      else if (n.includes('maximo') && n.includes('kpi')) parametros.maxKpis = v;
      else if (n.includes('minimo') && n.includes('kpi')) parametros.minKpis = v;
    }
  }
  objetivos.sort((a, b) => a.ordem - b.ordem);
  eixos.sort((a, b) => a.ordem - b.ordem);
  const c: Catalogo = { eixos, objetivos, indicadores, parametros, quadros: { base: BASE_INDICADORES, regras: REGRAS_INDICADORES }, vazio: base.length === 0 && regras.length === 0, lidoEm: new Date().toISOString() };
  cache = { at: Date.now(), c };
  return c;
}

export const CatalogoIndicadores = createServerFn({ method: 'POST' })
  .validator((v: unknown) => z.object({ forcar: z.boolean().optional() }).parse(v ?? {}))
  .handler(async ({ data }: { data: { forcar?: boolean } }) => lerCatalogo(!!data.forcar));

// ---------- projetos ----------
export interface ProjetoLista { itemId: string; nome: string; codigo: string; status: string; quadroId: string; gerentes: string[]; meu: boolean }
let cacheProj: { at: number; l: Omit<ProjetoLista, 'meu'>[]; emails: Map<string, string> } | null = null;

export const ProjetosIndicadores = createServerFn({ method: 'POST' }).handler(async () => {
  const ctx = currentCtx();
  if (!cacheProj || Date.now() - cacheProj.at > 5 * 60_000) {
    const itens = await todosItens(HISTORICO, ['status', H_LINK, H_GERENTE, H_EMAIL, H_CODIGO]);
    const l: Omit<ProjetoLista, 'meu'>[] = [];
    const emails = new Map<string, string>();
    for (const it of itens) {
      const cv = valores(it);
      const link = String(json(cv[H_LINK]?.value)?.url ?? cv[H_LINK]?.text ?? '');
      const quadroId = link.match(/\/boards\/(\d+)/)?.[1] ?? '';
      if (!quadroId) continue;
      l.push({ itemId: String(it.id), nome: it.name, codigo: txt(cv, H_CODIGO) || (it.name.match(/\d{4}\/\d{3}/)?.[0] ?? ''), status: txt(cv, 'status'), quadroId, gerentes: txt(cv, H_GERENTE).split(',').map((s) => s.trim()).filter(Boolean) });
      emails.set(String(it.id), txt(cv, H_EMAIL).toLowerCase());
    }
    l.sort((a, b) => b.codigo.localeCompare(a.codigo));
    cacheProj = { at: Date.now(), l, emails };
  }
  let email = '', nome = '';
  if (ctx?.userId) {
    const d = await gql<any>('query ($i: [ID!]) { users(ids: $i) { name email } }', { i: [ctx.userId] }).catch(() => null);
    email = String(d?.users?.[0]?.email ?? '').toLowerCase(); nome = norm(String(d?.users?.[0]?.name ?? ''));
  }
  const primeiroUltimo = (s: string) => { const t = norm(s).split(/\s+/); return `${t[0]} ${t[t.length - 1]}`; };
  return cacheProj.l.map((p) => ({ ...p, meu: (!!email && cacheProj!.emails.get(p.itemId) === email) || (!!nome && p.gerentes.some((g) => primeiroUltimo(g) === primeiroUltimo(nome))) }));
});

// ---------- quadro do projeto ----------
const COLS = {
  tipo: 'Tipo de indicador', objetivo: 'Objetivo', unidade: 'Unidade', meta: 'Meta', temporalidade: 'Temporalidade', polaridade: 'Polaridade',
  kr: 'KR vinculado', formula: 'Fórmula de cálculo', descricao: 'Descrição do KR/KPI', coleta: 'Forma de Coleta',
} as const;
export type ChaveCol = keyof typeof COLS;
export interface Estrutura { quadroId: string; nome: string; url: string; grupoId: string | null; grupoNome: string; colunas: Partial<Record<ChaveCol, { id: string; tipo: string }>> }
export interface IndicadorAtual { id: string; nome: string; url: string; tipo: string; objetivo: string; unidade: string; meta: number | null; temporalidade: string; polaridade: string; krIds: string[]; formula: string; descricao: string }

export const ProjetoIndicadores = createServerFn({ method: 'POST' })
  .validator((v: unknown) => z.object({ itemId: z.string().regex(/^\d+$/), quadroId: z.string().regex(/^\d+$/) }).parse(v))
  .handler(async ({ data }: { data: { itemId: string; quadroId: string } }) => {
    const d = await gql<any>('query ($b: [ID!]) { boards(ids: $b) { id name url state columns { id title type } groups { id title } } }', { b: [data.quadroId] });
    const b = d?.boards?.[0];
    if (!b) throw new Error('Não consegui abrir o quadro do projeto (link do Histórico ou permissão).');
    const grupo = (b.groups ?? []).find((g: any) => /^indicador(es)?$/i.test(norm(g.title))) ?? (b.groups ?? []).find((g: any) => /indicador/.test(norm(g.title)) && !/medi/.test(norm(g.title)));
    const colunas: Estrutura['colunas'] = {};
    for (const [k, t] of Object.entries(COLS)) {
      const c = (b.columns ?? []).find((c: any) => norm(c.title) === norm(t));
      if (c) colunas[k as ChaveCol] = { id: c.id, tipo: c.type };
    }
    const est: Estrutura = { quadroId: String(b.id), nome: b.name, url: b.url, grupoId: grupo?.id ?? null, grupoNome: grupo?.title ?? '', colunas };
    let atuais: IndicadorAtual[] = [];
    if (grupo) {
      const ids = Object.values(colunas).map((c) => c!.id);
      const itens = await todosItens(est.quadroId, ids, [grupo.id]);
      const t = (cv: any, k: ChaveCol) => (colunas[k] ? txt(cv, colunas[k]!.id) : '');
      atuais = itens.map((it) => {
        const cv = valores(it);
        const m = t(cv, 'meta');
        return {
          id: String(it.id), nome: it.name, url: `${b.url}/pulses/${it.id}`, tipo: t(cv, 'tipo'), objetivo: t(cv, 'objetivo'), unidade: t(cv, 'unidade'),
          meta: m && Number.isFinite(Number(m)) ? Number(m) : null, temporalidade: t(cv, 'temporalidade'), polaridade: t(cv, 'polaridade'),
          krIds: colunas.kr ? (cv[colunas.kr.id]?.linked_item_ids ?? []).map(String) : [], formula: t(cv, 'formula'), descricao: t(cv, 'descricao'),
        };
      });
    }
    const rascunho = await (await mongo()).collection<{ _id: string; dados: unknown; por: string; em: string }>('ind_formularios').findOne({ _id: data.itemId });
    return { estrutura: est, atuais, rascunho: rascunho ? { dados: rascunho.dados, por: rascunho.por, em: rascunho.em } : null };
  });

export const SalvarFormularioIndicadores = createServerFn({ method: 'POST' })
  .validator((v: unknown) => z.object({ itemId: z.string().regex(/^\d+$/), dados: z.record(z.string(), z.unknown()) }).parse(v))
  .handler(async ({ data }: { data: { itemId: string; dados: Record<string, unknown> } }) => {
    const ctx = currentCtx();
    if (JSON.stringify(data.dados).length > 400_000) throw new Error('Formulário grande demais.');
    const em = new Date().toISOString();
    await (await mongo()).collection<any>('ind_formularios').updateOne({ _id: data.itemId }, { $set: { dados: data.dados, por: ctx?.userId ?? '', em } }, { upsert: true });
    return { em };
  });

export const RegistrarCriacaoIndicadores = createServerFn({ method: 'POST' })
  .validator((v: unknown) => z.object({ itemId: z.string(), quadroId: z.string(), criados: z.array(z.object({ codigo: z.string(), nome: z.string(), id: z.string() })).max(500), erros: z.array(z.string()).max(500) }).parse(v))
  .handler(async ({ data }: { data: { itemId: string; quadroId: string; criados: { codigo: string; nome: string; id: string }[]; erros: string[] } }) => {
    const ctx = currentCtx();
    await (await mongo()).collection<any>('ind_criacoes').insertOne({ ...data, por: ctx?.userId ?? '', em: new Date().toISOString() });
    return { ok: true };
  });

export const LimparCacheIndicadores = createServerFn({ method: 'POST' }).handler(async () => { cache = null; cacheProj = null; return { ok: true }; });
