// Motor de Indicadores: leitura do catálogo (quadros Base de Indicadores e Regras), dos projetos do Histórico
// e dos indicadores atuais de cada quadro de projeto. O motor e o diagnóstico rodam no navegador (lib/motorIndicadores.ts);
// a criação dos itens no quadro do projeto é feita pelo navegador de quem usa a aba (login da pessoa).
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { currentCtx } from '../../../server/context';
import { gql as gqlBase } from '../../../server/monday';
import { tokenCobranca } from '../../../server/oauth';
import { mongo } from '../../../server/mongo';
import { formulaPadrao, coletaPadrao } from '../lib/padroesIndicadores';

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
/** Grava na Base a fórmula e a forma de coleta padrão dos indicadores que estão com o campo em branco. */
async function completarPadroes(lista: { id: string; nome: string; formula: string; coleta: string }[]) {
  const faltam = lista.map((i) => {
    const v: Record<string, unknown> = {};
    if (!i.formula) { const f = formulaPadrao(i.nome); if (f) { v.formula = { text: f }; i.formula = f; } }
    if (!i.coleta) { i.coleta = coletaPadrao(i.nome); v.coleta = { label: i.coleta }; }
    return { id: i.id, v };
  }).filter((x) => Object.keys(x.v).length);
  for (let k = 0; k < faltam.length; k += 25) {
    const lote = faltam.slice(k, k + 25);
    const defs = lote.map((_, j) => `$i${j}: ID!, $v${j}: JSON!`).join(', ');
    const corpo = lote.map((_, j) => `m${j}: change_multiple_column_values(board_id: ${BASE_INDICADORES}, item_id: $i${j}, column_values: $v${j}) { id }`).join('\n');
    const vars: Record<string, unknown> = {};
    lote.forEach((x, j) => { vars[`i${j}`] = x.id; vars[`v${j}`] = JSON.stringify(x.v); });
    await gql(`mutation (${defs}) {\n${corpo}\n}`, vars).catch((e) => console.error('[indicadores] padrões na Base', (e as Error).message));
  }
}

export interface IndicadorCat { id: string; codigo: string; nome: string; eixo: string; objetivo: string; bloco: 'KR' | 'KPI'; pai: string; meta: number | null; metaTexto: string; unidade: string; polaridade: string; modalidade: string; temporalidade: string; formula: string; descricao: string; coleta: string; orientacoes: string; situacao: string; ordem: number }
export interface ObjetivoCat { id: string; codigo: string; eixo: string; nome: string; texto: string; modelo: string; tipologia: string; ordem: number }
export interface EixoCat { codigo: string; nome: string; texto: string; ordem: number }
export interface Catalogo { eixos: EixoCat[]; objetivos: ObjetivoCat[]; indicadores: IndicadorCat[]; parametros: { maxObjetivos: number; maxKpis: number; minKpis: number }; quadros: { base: string; regras: string }; vazio: boolean; lidoEm: string }

async function lerCatalogoAoVivo(): Promise<Catalogo> {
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
      formula: txt(cv, 'formula'), descricao: txt(cv, 'descricao'), coleta: txt(cv, 'coleta'), orientacoes: txt(cv, 'orientacoes'), situacao: txt(cv, 'situacao'), ordem: num(cv, 'ordem') ?? 9999,
    });
  }
  indicadores.sort((a, b) => a.ordem - b.ordem);
  await completarPadroes(indicadores);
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
  return c;
}

// ---------- cópia guardada (catálogo e lista de projetos) ----------
// A tela recebe na hora a última cópia guardada no banco. Se ela tiver mais de 24 h, uma atualização começa em
// segundo plano; o botão de recarregar e o agendamento diário (job indicadores-cache) fazem o mesmo.
type ProjBruto = Omit<ProjetoLista, 'meu'> & { email: string };
interface Copia<T> { _id: string; dados: T; em: string }
const colCopia = async () => (await mongo()).collection<Copia<any>>('ind_cache');
const DIA = 24 * 60 * 60_000;
let memoria: { catalogo?: Copia<Catalogo>; projetos?: Copia<ProjBruto[]> } = {};
let atualizando: Promise<void> | null = null;
let ultimoErro: { em: string; msg: string } | null = null;

async function lerProjetosAoVivo(): Promise<ProjBruto[]> {
  const itens = await todosItens(HISTORICO, ['status', H_LINK, H_GERENTE, H_EMAIL, H_CODIGO]);
  const l: ProjBruto[] = [];
  for (const it of itens) {
    const cv = valores(it);
    const link = String(json(cv[H_LINK]?.value)?.url ?? cv[H_LINK]?.text ?? '');
    const quadroId = link.match(/\/boards\/(\d+)/)?.[1] ?? '';
    if (!quadroId) continue;
    l.push({ itemId: String(it.id), nome: it.name, codigo: txt(cv, H_CODIGO) || (it.name.match(/\d{4}\/\d{3}/)?.[0] ?? ''), status: txt(cv, 'status'), quadroId, gerentes: txt(cv, H_GERENTE).split(',').map((x) => x.trim()).filter(Boolean), email: txt(cv, H_EMAIL).toLowerCase() });
  }
  return l.sort((a, b) => b.codigo.localeCompare(a.codigo));
}

/** Lê o catálogo e os projetos ao vivo e guarda a cópia. Uma atualização por vez. */
export function atualizarCopia(): Promise<void> {
  if (atualizando) return atualizando;
  atualizando = (async () => {
    try {
      const [catalogo, projetos] = await Promise.all([lerCatalogoAoVivo(), lerProjetosAoVivo()]);
      const em = new Date().toISOString();
      const c = await colCopia();
      await c.replaceOne({ _id: 'catalogo' }, { dados: catalogo, em } as any, { upsert: true });
      await c.replaceOne({ _id: 'projetos' }, { dados: projetos, em } as any, { upsert: true });
      memoria = { catalogo: { _id: 'catalogo', dados: catalogo, em }, projetos: { _id: 'projetos', dados: projetos, em } };
      ultimoErro = null;
    } catch (e) {
      ultimoErro = { em: new Date().toISOString(), msg: (e as Error).message };
      console.error('[indicadores] atualização da cópia', ultimoErro.msg);
    } finally { atualizando = null; }
  })();
  return atualizando;
}

async function copia<K extends 'catalogo' | 'projetos'>(k: K) {
  if (!memoria[k]) memoria[k] = ((await (await colCopia()).findOne({ _id: k })) ?? undefined) as any;
  if (!memoria[k]) { await atualizarCopia(); if (!memoria[k]) throw new Error(ultimoErro?.msg ?? 'Não consegui ler o catálogo.'); }
  if (Date.now() - Date.parse(memoria[k]!.em) > DIA) void atualizarCopia();
  return memoria[k]!;
}

export const CatalogoIndicadores = createServerFn({ method: 'POST' }).handler(async () => (await copia('catalogo')).dados as Catalogo);

export const EstadoCopiaIndicadores = createServerFn({ method: 'POST' }).handler(async () => {
  const c = await colCopia();
  const [a, b] = await Promise.all([c.findOne({ _id: 'catalogo' }, { projection: { em: 1 } }), c.findOne({ _id: 'projetos' }, { projection: { em: 1 } })]);
  return { catalogoEm: a?.em ?? null, projetosEm: b?.em ?? null, atualizando: !!atualizando, erro: ultimoErro };
});

/** Botão de recarregar: começa a atualização em segundo plano e responde na hora. */
export const AtualizarCopiaIndicadores = createServerFn({ method: 'POST' }).handler(async () => { void atualizarCopia(); return { atualizando: true }; });

// ---------- projetos ----------
export interface ProjetoLista { itemId: string; nome: string; codigo: string; status: string; quadroId: string; gerentes: string[]; meu: boolean; avulso?: boolean }

export const ProjetosIndicadores = createServerFn({ method: 'POST' }).handler(async () => {
  const ctx = currentCtx();
  const lista = (await copia('projetos')).dados as ProjBruto[];
  let email = '', nome = '';
  if (ctx?.userId) {
    const d = await gql<any>('query ($i: [ID!]) { users(ids: $i) { name email } }', { i: [ctx.userId] }).catch(() => null);
    email = String(d?.users?.[0]?.email ?? '').toLowerCase(); nome = String(d?.users?.[0]?.name ?? '');
  }
  const pu = (x: string) => { const t = norm(x).split(/\s+/); return `${t[0]} ${t[t.length - 1]}`; };
  return lista.map(({ email: e, ...p }) => ({ ...p, meu: (!!email && e === email) || (!!nome && p.gerentes.some((g) => pu(g) === pu(nome))) }));
});

/** Quadro fora do Histórico (ex.: duplicata para teste), pelo link ou ID. */
export const QuadroAvulsoIndicadores = createServerFn({ method: 'POST' })
  .validator((v: unknown) => z.object({ link: z.string().min(3).max(500) }).parse(v))
  .handler(async ({ data }: { data: { link: string } }) => {
    const id = data.link.match(/boards\/(\d+)/)?.[1] ?? data.link.match(/^\s*(\d{6,})\s*$/)?.[1];
    if (!id) throw new Error('Cole o link do quadro (…/boards/NNN) ou o número dele.');
    const d = await gql<any>('query ($b: [ID!]) { boards(ids: $b) { id name } }', { b: [id] });
    const b = d?.boards?.[0];
    if (!b) throw new Error('Quadro não encontrado ou sem acesso.');
    const p: ProjetoLista = { itemId: `q${b.id}`, nome: b.name, codigo: '', status: 'Quadro avulso', quadroId: String(b.id), gerentes: [], meu: false, avulso: true };
    return p;
  });

// ---------- quadro do projeto ----------
const COLS = {
  tipo: 'Tipo de indicador', objetivo: 'Objetivo', unidade: 'Unidade', meta: 'Meta', temporalidade: 'Temporalidade', polaridade: 'Polaridade',
  kr: 'KR vinculado', formula: 'Fórmula de cálculo', descricao: 'Descrição do KR/KPI', coleta: 'Forma de Coleta', qtd: 'Quantidade de Medições',
} as const;
export type ChaveCol = keyof typeof COLS;
const COLS_MED = { prazo: 'Prazo de Medição', periodo: 'Período de Medição', status: 'Status Medição', vinculado: 'Indicador Vinculado', meta: 'Meta' } as const;
export type ChaveMed = keyof typeof COLS_MED;
export interface Estrutura { quadroId: string; nome: string; url: string; grupoId: string | null; grupoNome: string; colunas: Partial<Record<ChaveCol, { id: string; tipo: string }>>; medicao: { grupoId: string | null; grupoNome: string; colunas: Partial<Record<ChaveMed, { id: string; tipo: string }>> } }
export interface QuadroOpcao { id: string; nome: string; pasta: string; url: string }
export interface AreaTrabalho { id: string; nome: string; url: string }
export interface IndicadorAtual { id: string; nome: string; url: string; tipo: string; objetivo: string; unidade: string; meta: number | null; temporalidade: string; polaridade: string; krIds: string[]; formula: string; descricao: string }

export const ProjetoIndicadores = createServerFn({ method: 'POST' })
  .validator((v: unknown) => z.object({ itemId: z.string().regex(/^q?\d+(b\d+)?$/), quadroId: z.string().regex(/^\d+$/), codigo: z.string().max(40).optional() }).parse(v))
  .handler(async ({ data }: { data: { itemId: string; quadroId: string; codigo?: string } }) => {
    const d = await gql<any>('query ($b: [ID!]) { boards(ids: $b) { id name url state workspace_id workspace { id name } columns { id title type } groups { id title } } }', { b: [data.quadroId] });
    const b = d?.boards?.[0];
    if (!b) throw new Error('Não consegui abrir o quadro do projeto (link do Histórico ou permissão).');
    const grupo = (b.groups ?? []).find((g: any) => /^indicador(es)?$/i.test(norm(g.title))) ?? (b.groups ?? []).find((g: any) => /indicador/.test(norm(g.title)) && !/medi/.test(norm(g.title)));
    const colunas: Estrutura['colunas'] = {};
    for (const [k, t] of Object.entries(COLS)) {
      const c = (b.columns ?? []).find((c: any) => norm(c.title) === norm(t));
      if (c) colunas[k as ChaveCol] = { id: c.id, tipo: c.type };
    }
    const gMed = (b.groups ?? []).find((g: any) => /medi/.test(norm(g.title)) && /indicador/.test(norm(g.title))) ?? (b.groups ?? []).find((g: any) => /^medi/.test(norm(g.title)));
    const colMed: Estrutura['medicao']['colunas'] = {};
    for (const [k, t] of Object.entries(COLS_MED)) {
      const c = (b.columns ?? []).find((c: any) => norm(c.title) === norm(t));
      if (c) colMed[k as ChaveMed] = { id: c.id, tipo: c.type };
    }
    const est: Estrutura = { quadroId: String(b.id), nome: b.name, url: b.url, grupoId: grupo?.id ?? null, grupoNome: grupo?.title ?? '', colunas, medicao: { grupoId: gMed?.id ?? null, grupoNome: gMed?.title ?? '', colunas: colMed } };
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
    // Medições já cadastradas por indicador (coluna Indicador Vinculado no grupo de medição).
    let medicoes: Record<string, number> | null = null;
    if (gMed && colMed.vinculado) {
      medicoes = {};
      for (const it of await todosItens(est.quadroId, [colMed.vinculado.id], [gMed.id])) for (const id of valores(it)[colMed.vinculado.id]?.linked_item_ids ?? []) medicoes[String(id)] = (medicoes[String(id)] ?? 0) + 1;
    }
    // Área de trabalho do projeto e os quadros dela com o mesmo código (um por ano, ex.: Ano 1 e Ano 2).
    const dominio = String(b.url ?? '').match(/^https:\/\/[^/]+/)?.[0] ?? 'https://fgvdgpe-projetos.monday.com';
    let area: AreaTrabalho | null = null;
    let quadros: QuadroOpcao[] = [{ id: String(b.id), nome: b.name, pasta: '', url: b.url }];
    const wid = b.workspace_id ?? b.workspace?.id;
    if (wid) {
      area = { id: String(wid), nome: String(b.workspace?.name ?? 'Área de trabalho'), url: `${dominio}/workspaces/${wid}` };
      try {
        const w = await gql<any>('query ($w: [ID!]) { boards(workspace_ids: $w, limit: 500, state: active) { id name type url board_folder_id } folders(workspace_ids: $w, limit: 100) { id name } }', { w: [String(wid)] });
        const pastas = new Map<string, string>((w?.folders ?? []).map((f: any) => [String(f.id), String(f.name)]));
        const cod = (data.codigo || b.name.match(/\d{4}\/\d{3}/)?.[0] || '').trim();
        const todos = (w?.boards ?? []).filter((x: any) => x.type === 'board');
        const mesmos = cod ? todos.filter((x: any) => String(x.name).includes(cod)) : [];
        const l = (mesmos.length ? mesmos : todos).map((x: any) => ({ id: String(x.id), nome: String(x.name), pasta: pastas.get(String(x.board_folder_id)) ?? '', url: x.url ?? `${dominio}/boards/${x.id}` }));
        if (!l.some((x: QuadroOpcao) => x.id === String(b.id))) l.push(quadros[0]);
        quadros = l.sort((a: QuadroOpcao, c: QuadroOpcao) => `${a.pasta} ${a.nome}`.localeCompare(`${c.pasta} ${c.nome}`, 'pt-BR', { numeric: true }));
      } catch { /* fica só o quadro do link */ }
    }
    const rascunho = await (await mongo()).collection<{ _id: string; dados: unknown; por: string; em: string }>('ind_formularios').findOne({ _id: data.itemId });
    return { estrutura: est, area, quadros, atuais, medicoes, rascunho: rascunho ? { dados: rascunho.dados, por: rascunho.por, em: rascunho.em } : null };
  });

export const SalvarFormularioIndicadores = createServerFn({ method: 'POST' })
  .validator((v: unknown) => z.object({ itemId: z.string().regex(/^q?\d+(b\d+)?$/), dados: z.record(z.string(), z.unknown()) }).parse(v))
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


/** Catálogo completo, com inativos e IDs, lido ao vivo (para comparar com uma planilha nova). */
export const CatalogoCompletoIndicadores = createServerFn({ method: 'POST' }).handler(async () => {
  const [base, regras] = await Promise.all([todosItens(BASE_INDICADORES, null), todosItens(REGRAS_INDICADORES, null)]);
  const pl = (it: any) => ({ id: String(it.id), nome: String(it.name), grupo: String(it.group?.title ?? ''), grupoId: String(it.group?.id ?? ''), v: Object.fromEntries((it.column_values ?? []).map((c: any) => [c.id, String(c.text ?? '')])) });
  return { base: base.map(pl), regras: regras.map(pl), quadros: { base: BASE_INDICADORES, regras: REGRAS_INDICADORES } };
});

export async function catalogoAtual(): Promise<Catalogo> { return (await copia('catalogo')).dados as Catalogo; }
