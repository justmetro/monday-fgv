import { mondayClient } from '@/context/MondayContextProvider';
import { COL, COLS_COLABORADOR, categoriaDe } from './config';

const API_VERSION = '2026-10';
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function gql<T = any>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
  let wait = 1500;
  for (let tentativa = 1; ; tentativa++) {
    let r: any;
    try {
      r = await mondayClient.api(query, { variables, apiVersion: API_VERSION });
    } catch (e: any) {
      r = e?.data ?? { errors: [{ message: String(e?.message ?? e) }] };
    }
    const err = r?.errors?.[0];
    const msg = err?.message ?? r?.error_message ?? '';
    if (!msg && r?.data) return r.data as T;
    if (tentativa < 5 && /complexity|rate|limit|timeout|temporar/i.test(`${msg} ${err?.extensions?.code ?? ''}`)) {
      const s = err?.extensions?.retry_in_seconds;
      await espera(s ? s * 1000 + 300 : wait);
      wait = Math.min(wait * 2, 20000);
      continue;
    }
    throw new Error(msg || 'Resposta vazia da API do monday.');
  }
}

export type Coluna = { id: string; title: string; type: string; labels: string[] };
export type Usuario = { id: string; name: string; photo?: string };
export type Campo = { text: string; value: any; type: string };
export type ComentarioResumo = { id: string; created_at: string; text_body: string; autor: string };

export type Demanda = {
  id: string;
  nome: string;
  grupoId: string;
  grupo: string;
  historico: boolean;
  criadoEm: string;
  campos: Record<string, Campo>;
  categoria: string;
  area: string;
  tipo: string;
  status: string;
  prioridade: string;
  solicitante: string;
  projeto: string;
  colaborador: string;
  dataSolic: string;
  prazo: string;
  finalizacao: string;
  responsaveis: string[];
  atrasada: boolean;
  comentarios: ComentarioResumo[];
};

export type Meta = { conta: string; nome: string; colunas: Record<string, Coluna>; usuarios: Usuario[]; eu: Usuario | null };

const hoje = () => new Date().toISOString().slice(0, 10);

function labelsDe(type: string, settings: string): string[] {
  try {
    const s = JSON.parse(settings || '{}');
    if (type === 'status') {
      const l = s.labels ?? {};
      return (Object.values(l) as string[]).filter(Boolean);
    }
    if (type === 'dropdown') return (s.labels ?? []).map((x: any) => x.name).filter(Boolean);
  } catch { /* sem configurações */ }
  return [];
}

export async function carregarMeta(boardId: number): Promise<Meta> {
  const d = await gql(
    `query ($b: [ID!]) {
      boards(ids: $b) { name columns { id title type settings_str } }
      users(limit: 1000, kind: non_guests) { id name }
      me { id name account { slug } }
    }`,
    { b: [boardId] },
  );
  const b = d.boards?.[0];
  if (!b) throw new Error('Quadro não encontrado ou sem acesso.');
  const colunas: Record<string, Coluna> = {};
  for (const c of b.columns) colunas[c.id] = { id: c.id, title: c.title, type: c.type, labels: labelsDe(c.type, c.settings_str) };
  const usuarios = (d.users ?? []).map((u: any) => ({ id: String(u.id), name: u.name, photo: u.photo_thumb_small }));
  usuarios.sort((a: Usuario, x: Usuario) => a.name.localeCompare(x.name, 'pt-BR'));
  const eu = d.me ? { id: String(d.me.id), name: d.me.name, photo: d.me.photo_thumb_small } : null;
  return { conta: d.me?.account?.slug ?? 'fgvdgpe-projetos', nome: b.name, colunas, usuarios, eu };
}

const CAMPOS_ITEM = `
  id name created_at group { id title }
  column_values { id text type value ... on FormulaValue { display_value } }
  updates(limit: 50) { id created_at text_body creator { name } }
`;

function texto(c: Campo | undefined) {
  return (c?.text ?? '').trim();
}

export function pessoasDe(c: Campo | undefined): string[] {
  const v = c?.value;
  const lista = v?.personsAndTeams ?? [];
  return lista.filter((p: any) => p.kind === 'person').map((p: any) => String(p.id));
}

function montar(it: any): Demanda {
  const campos: Record<string, Campo> = {};
  for (const cv of it.column_values ?? []) {
    let value: any = null;
    try { value = cv.value ? JSON.parse(cv.value) : null; } catch { value = null; }
    const text = cv.type === 'formula' ? String(cv.display_value ?? cv.text ?? '') : String(cv.text ?? '');
    if (text.trim()) campos[cv.id] = { text, value, type: cv.type };
  }
  const area = texto(campos[COL.area]);
  const tipoP = texto(campos[COL.tipoProjetos]);
  const tipo = tipoP || texto(campos[COL.tipoCorp]) || texto(campos[COL.drhClt]) || texto(campos[COL.drhRpa]) || '';
  const status = texto(campos[COL.status]);
  const prazo = texto(campos[COL.prazo]);
  const fechada = status === 'Concluída' || status === 'Cancelada';
  const grupo = it.group?.title ?? '';
  return {
    id: String(it.id),
    nome: it.name,
    grupoId: it.group?.id ?? '',
    grupo,
    historico: /hist[oó]rico/i.test(grupo),
    criadoEm: it.created_at,
    campos,
    categoria: categoriaDe(area, tipoP),
    area,
    tipo: tipo.replace(/^Coord\. de (Planejamento|Monitoramento) - /, ''),
    status,
    prioridade: texto(campos[COL.prioridade]).replace(/\s*\(.*\)$/, ''),
    solicitante: texto(campos[COL.solicitante]),
    projeto: texto(campos[COL.projeto]) || texto(campos[COL.projetoOutro]) || texto(campos[COL.projetoHist]),
    colaborador: COLS_COLABORADOR.map((c) => texto(campos[c])).find(Boolean) ?? '',
    dataSolic: texto(campos[COL.dataSolic]) || String(it.created_at ?? '').slice(0, 10),
    prazo,
    finalizacao: texto(campos[COL.finalizacao]),
    responsaveis: pessoasDe(campos[COL.responsavel]),
    atrasada: !fechada && !!prazo && prazo < hoje(),
    comentarios: (it.updates ?? []).map((u: any) => ({ id: String(u.id), created_at: u.created_at, text_body: u.text_body ?? '', autor: u.creator?.name ?? '' })),
  };
}

export async function carregarDemandas(boardId: number, onProgresso?: (n: number) => void): Promise<Demanda[]> {
  const out: Demanda[] = [];
  let d = await gql(
    `query ($b: [ID!]) { boards(ids: $b) { items_page(limit: 50) { cursor items { ${CAMPOS_ITEM} } } } }`,
    { b: [boardId] },
  );
  let page = d.boards?.[0]?.items_page;
  for (;;) {
    for (const it of page?.items ?? []) out.push(montar(it));
    onProgresso?.(out.length);
    if (!page?.cursor) break;
    d = await gql(`query ($c: String!) { next_items_page(limit: 50, cursor: $c) { cursor items { ${CAMPOS_ITEM} } } }`, { c: page.cursor });
    page = d.next_items_page;
  }
  return out.filter((x) => !/pontos focais/i.test(x.grupo));
}

export type Resposta = { id: string; body: string; created_at: string; autor: string; foto?: string };
export type Comentario = Resposta & { respostas: Resposta[] };
export type Arquivo = { id: string; name: string; url: string };

export async function carregarDetalhe(itemId: string): Promise<{ comentarios: Comentario[]; arquivos: Arquivo[] }> {
  const d = await gql(
    `query ($i: [ID!]) { items(ids: $i) {
      assets { id name public_url }
      updates(limit: 100) { id body created_at creator { name }
        replies { id body created_at creator { name } } }
    } }`,
    { i: [itemId] },
  );
  const it = d.items?.[0];
  const conv = (u: any): Resposta => ({ id: String(u.id), body: u.body ?? '', created_at: u.created_at, autor: u.creator?.name ?? '—', foto: u.creator?.photo_thumb_small });
  return {
    comentarios: (it?.updates ?? []).map((u: any) => ({ ...conv(u), respostas: (u.replies ?? []).map(conv) })),
    arquivos: (it?.assets ?? []).map((a: any) => ({ id: String(a.id), name: a.name, url: a.public_url })),
  };
}

export async function comentar(itemId: string, body: string, parentId?: string, mencoes: string[] = []) {
  const d = await gql(
    `mutation ($i: ID!, $b: String!, $p: ID, $m: [UpdateMention]) { create_update(item_id: $i, body: $b, parent_id: $p, mentions_list: $m) { id } }`,
    { i: itemId, b: body, p: parentId ?? null, m: mencoes.map((id) => ({ id, type: 'User' })) },
  );
  return d.create_update?.id as string;
}

export async function mudarStatus(boardId: number, itemId: string, label: string) {
  await gql(
    `mutation ($b: ID!, $i: ID!, $c: String!, $v: String!) { change_simple_column_value(board_id: $b, item_id: $i, column_id: $c, value: $v) { id } }`,
    { b: boardId, i: itemId, c: COL.status, v: label },
  );
}

export async function mudarResponsaveis(boardId: number, itemId: string, ids: string[]) {
  const v = JSON.stringify({ personsAndTeams: ids.map((id) => ({ id: Number(id), kind: 'person' })) });
  await gql(
    `mutation ($b: ID!, $i: ID!, $c: String!, $v: JSON!) { change_column_value(board_id: $b, item_id: $i, column_id: $c, value: $v) { id } }`,
    { b: boardId, i: itemId, c: COL.responsavel, v },
  );
}
