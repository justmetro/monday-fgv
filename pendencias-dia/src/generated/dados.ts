import { mondayClient } from '@/context/MondayContextProvider';

export type QuadroCfg = { id: string; data: string; pessoa?: string; status?: string };

// Quadros e colunas usados por padrão (os mesmos do doc "Pendências do dia").
export const PADRAO: QuadroCfg[] = [
  { id: '18437359258', data: 'date_mm8h6vch', pessoa: 'multiple_person_mm8hsz6m', status: 'color_mm8hm36j' },
  { id: '18424145051', data: 'date_mm5pgswh', pessoa: 'multiple_person_mm5pmqsm', status: 'color_mm5p5n76' },
  { id: '18410192981', data: 'timerange_mkx683na', pessoa: 'person', status: 'status' },
  { id: '18398687489', data: 'date_mm33zxd3', status: 'status' },
];

export interface Item {
  id: string;
  nome: string;
  quadroId: string;
  quadro: string;
  prazo: string | null;
  status: string;
  responsaveis: string;
  meu: boolean;
}

export interface Mencao {
  id: string;
  itemId: string | null;
  quadroId: string | null;
  item: string;
  autor: string;
  quando: string;
  trecho: string;
  lida: boolean;
  respondida: boolean | null;
  cancelado: boolean;
}

export interface Outras {
  total: number;
  porAutor: { nome: string; n: number }[];
  itens: { id: string; nome: string; quadroId: string; quadro: string }[];
  sistema: number;
}

export interface Resumo {
  data: string;
  geradoEm: string;
  usuario: { id: string; nome: string };
  /** Período consultado (inclusive). Hoje: de = ate = data. */
  de: string;
  ate: string;
  prazosHoje: Item[];
  minhasHoje: Item[];
  atrasadas: Item[];
  proximas: Item[];
  mencoes: Mencao[];
  respondidas: number;
  outras: Outras;
  avisos: string[];
  /** false quando um admin está vendo as pendências de outra pessoa. */
  proprio: boolean;
  /** Quando as menções e notificações exibidas foram lidas (no caso de outra pessoa, da última vez que ela abriu o app). */
  notifEm: string | null;
}

export interface Pessoa { id: string; nome: string }

export async function quemSouEu(): Promise<Pessoa & { admin: boolean }> {
  const me = (await api(`{ me { id name kind } }`)).me;
  return { id: String(me.id), nome: me.name, admin: me.kind === 'admin' };
}

export async function listarMembros(): Promise<Pessoa[]> {
  const todos: any[] = [];
  for (let page = 1; page <= 10; page++) {
    const d = await api(`query ($p: Int!) { users(kind: non_guests, limit: 500, page: $p) { id name } }`, { p: page });
    const lote: any[] = d.users ?? [];
    todos.push(...lote);
    if (lote.length < 500) break;
  }
  return todos
    .map((u: any) => ({ id: String(u.id), nome: u.name }))
    .sort((a: Pessoa, b: Pessoa) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

const API_VERSION = '2026-10';

async function api<T = any>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
  let espera = 1500;
  for (let t = 1; ; t++) {
    let r: any;
    try {
      r = await mondayClient.api(query, { variables, apiVersion: API_VERSION });
    } catch (e: any) {
      r = e?.data ?? { errors: [{ message: String(e?.message ?? e) }] };
    }
    const err = r?.errors?.[0] ?? (r?.error_message ? { message: r.error_message } : null);
    if (!err && r?.data) return r.data as T;
    const msg = String(err?.message ?? 'Resposta vazia da API');
    if (t < 4 && /complexity|rate|limit|timeout|temporar/i.test(`${msg} ${err?.extensions?.code ?? ''}`)) {
      const s = err?.extensions?.retry_in_seconds;
      await new Promise((ok) => setTimeout(ok, s ? s * 1000 + 300 : espera));
      espera *= 2;
      continue;
    }
    throw new Error(msg);
  }
}

export function isoLocal(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export const hojeISO = () => isoLocal(new Date());
export function somaDias(iso: string, n: number): string {
  const [a, m, d] = iso.split('-').map(Number);
  return isoLocal(new Date(a, m - 1, d + n));
}

const FEITO = /conclu|finaliz|cancel|entregue|feito|done|atendid|encerrad|faturad|pago\b|arquivad/i;
export const estaConcluido = (status: string) => FEITO.test(status);

const CAMPOS = `id name board { id name }
  column_values(ids: $cols) { id text type
    ... on DateValue { date }
    ... on TimelineValue { to }
    ... on PeopleValue { persons_and_teams { id kind } } }`;

const Q_PAGINA = `query ($b: [ID!], $cols: [String!], $q: ItemsQuery, $lim: Int!) {
  boards(ids: $b) { items_page(limit: $lim, query_params: $q) { cursor items { ${CAMPOS} } } } }`;
const Q_PROX = `query ($c: String!, $cols: [String!], $lim: Int!) {
  next_items_page(cursor: $c, limit: $lim) { cursor items { ${CAMPOS} } } }`;

function normaliza(raw: any, cfg: QuadroCfg, meuId: string): Item {
  const cv = (id?: string) => (id ? raw.column_values.find((c: any) => c.id === id) : null);
  const d = cv(cfg.data);
  const prazo = d ? (d.date ?? d.to ?? (d.text ? String(d.text).slice(-10) : null)) || null : null;
  const pes = cv(cfg.pessoa);
  const meu = !!pes?.persons_and_teams?.some((p: any) => p.kind !== 'team' && String(p.id) === meuId);
  return {
    id: String(raw.id),
    nome: raw.name,
    quadroId: String(raw.board?.id ?? cfg.id),
    quadro: raw.board?.name ?? '',
    prazo: prazo && /^\d{4}-\d{2}-\d{2}$/.test(prazo) ? prazo : null,
    status: cv(cfg.status)?.text ?? '',
    responsaveis: pes?.text ?? '',
    meu,
  };
}

async function buscaItens(cfg: QuadroCfg, regra: unknown, meuId: string, maxPaginas: number): Promise<Item[]> {
  const cols = [cfg.data, cfg.pessoa, cfg.status].filter(Boolean) as string[];
  const out: Item[] = [];
  const d = await api(Q_PAGINA, { b: [cfg.id], cols, q: { rules: [regra] }, lim: 200 });
  let pag = d.boards?.[0]?.items_page;
  if (!pag) return out;
  out.push(...pag.items.map((i: any) => normaliza(i, cfg, meuId)));
  for (let n = 1; pag.cursor && n < maxPaginas; n++) {
    const p = await api(Q_PROX, { c: pag.cursor, cols, lim: 200 });
    pag = p.next_items_page;
    out.push(...pag.items.map((i: any) => normaliza(i, cfg, meuId)));
  }
  return out;
}

export async function colunasDoQuadro(id: string): Promise<{ nome: string; colunas: { id: string; title: string; type: string }[] } | null> {
  const d = await api(`query ($b: [ID!]) { boards(ids: $b) { name columns { id title type } } }`, { b: [id] });
  const b = d.boards?.[0];
  return b ? { nome: b.name, colunas: b.columns } : null;
}

async function tiposDasColunas(cfgs: QuadroCfg[]): Promise<Map<string, string>> {
  const d = await api(`query ($b: [ID!]) { boards(ids: $b) { id columns(types: [date, timeline]) { id type } } }`, { b: cfgs.map((c) => c.id) });
  const m = new Map<string, string>();
  for (const b of d.boards ?? []) for (const c of b.columns) m.set(`${b.id}:${c.id}`, c.type);
  return m;
}

const SISTEMA = /admin_logged|automation|request_to_invite|system|billing|account/i;

async function notificacoes(meuId: string, hoje: string): Promise<{ mencoes: Mencao[]; respondidas: number; outras: Outras }> {
  const since = `${somaDias(hoje, -14)}T03:00:00Z`;
  const Q = `query ($s: ISO8601DateTime, $c: ID) { notifications(limit: 100, since: $s, cursor: $c) {
      id read kind_name title text created_at
      creators { id name }
      item { id name state board { id name } column_values(types: [status]) { text } updates(limit: 10) { creator_id created_at } }
      update { id text_body created_at creator_id replies { creator_id created_at } } } }`;
  const lista: any[] = [];
  let cursor: string | null = null;
  for (let p = 0; p < 4; p++) {
    const d = await api(Q, { s: since, c: cursor });
    const pag: any[] = d.notifications ?? [];
    const novos = pag.filter((x) => !lista.some((y) => y.id === x.id));
    lista.push(...novos);
    if (!novos.length) break;
    if (pag.length < 100) break;
    cursor = String(pag[pag.length - 1].id);
  }
  const mencoes: Mencao[] = [];
  let respondidas = 0;
  const outrasLista: any[] = [];
  let sistema = 0;
  for (const n of lista) {
    const ehMencao = /mention/i.test(n.kind_name ?? '') || /mencionou|mentioned/i.test(n.title ?? '');
    if (ehMencao) {
      const quando = n.update?.created_at ?? n.created_at;
      const t0 = Date.parse(quando);
      let respondida: boolean | null = null;
      if (n.update || n.item) {
        const resp = (n.update?.replies ?? []).some((r: any) => String(r.creator_id) === meuId && Date.parse(r.created_at) > t0);
        const novoUpdate = (n.item?.updates ?? []).some((u: any) => String(u.creator_id) === meuId && Date.parse(u.created_at) > t0);
        respondida = resp || novoUpdate;
      }
      if (respondida) { respondidas++; continue; }
      const cancelado = (n.item?.column_values ?? []).some((c: any) => /cancel/i.test(c.text ?? '')) || n.item?.state === 'deleted';
      const trecho = String(n.update?.text_body ?? n.text ?? '').replace(/\s+/g, ' ').trim();
      mencoes.push({
        id: String(n.id),
        itemId: n.item?.id ? String(n.item.id) : null,
        quadroId: n.item?.board?.id ? String(n.item.board.id) : null,
        item: n.item?.name ?? n.title ?? 'Menção',
        autor: n.creators?.[0]?.name ?? '',
        quando,
        trecho: trecho.length > 140 ? `${trecho.slice(0, 140)}…` : trecho,
        lida: !!n.read,
        respondida,
        cancelado,
      });
      continue;
    }
    if (n.read) continue;
    if (SISTEMA.test(n.kind_name ?? '') || (!n.item && !n.update)) { sistema++; continue; }
    outrasLista.push(n);
  }
  const autores = new Map<string, number>();
  const itens = new Map<string, Outras['itens'][number]>();
  for (const n of outrasLista) {
    const a = n.creators?.[0]?.name ?? 'Sistema';
    autores.set(a, (autores.get(a) ?? 0) + 1);
    if (n.item?.board && n.item.state !== 'deleted') itens.set(String(n.item.id), { id: String(n.item.id), nome: n.item.name, quadroId: String(n.item.board.id), quadro: n.item.board.name });
  }
  return {
    mencoes: mencoes.sort((a, b) => Number(a.lida) - Number(b.lida) || Date.parse(b.quando) - Date.parse(a.quando)),
    respondidas,
    outras: {
      total: outrasLista.length,
      porAutor: [...autores].map(([nome, n]) => ({ nome, n })).sort((a, b) => b.n - a.n),
      itens: [...itens.values()].slice(0, 12),
      sistema,
    },
  };
}

export async function montarResumo(cfgs: QuadroCfg[], eu: Pessoa, alvo: Pessoa = eu, periodo?: { de: string; ate: string }): Promise<Resumo> {
  const hoje = hojeISO();
  const de = periodo?.de ?? hoje;
  const ate = periodo?.ate ?? hoje;
  const soHoje = de === hoje && ate === hoje;
  const noPeriodo = (p: string | null) => !!p && p >= de && p <= ate;
  const avisos: string[] = [];
  const proprio = alvo.id === eu.id;
  const meuId = alvo.id;
  const regraPessoa = proprio ? ['assigned_to_me'] : [`person-${alvo.id}`];
  const tipos = await tiposDasColunas(cfgs).catch(() => new Map<string, string>());

  const porQuadro = await Promise.all(cfgs.map(async (cfg) => {
    const tipo = tipos.get(`${cfg.id}:${cfg.data}`) ?? 'date';
    try {
      const [doDia, meus] = await Promise.all([
        tipo === 'date'
          ? buscaItens(cfg, de === ate
            ? { column_id: cfg.data, compare_value: ['EXACT', de], operator: 'any_of' }
            : { column_id: cfg.data, compare_value: [de, ate], operator: 'between' }, meuId, soHoje ? 3 : 5)
          : Promise.resolve([] as Item[]),
        cfg.pessoa
          ? buscaItens(cfg, { column_id: cfg.pessoa, compare_value: regraPessoa, operator: 'any_of' }, meuId, 5)
          : Promise.resolve([] as Item[]),
      ]);
      return { doDia, meus };
    } catch (e) {
      avisos.push(`Não consegui ler o quadro ${cfg.id}: ${(e as Error).message}`);
      return { doDia: [] as Item[], meus: [] as Item[] };
    }
  }));

  const prazos = new Map<string, Item>();
  const meus = new Map<string, Item>();
  for (const q of porQuadro) {
    for (const i of q.doDia) if (!estaConcluido(i.status) && noPeriodo(i.prazo)) prazos.set(i.id, i);
    for (const i of q.meus) {
      i.meu = true;
      if (estaConcluido(i.status)) continue;
      meus.set(i.id, i);
      if (noPeriodo(i.prazo)) prazos.set(i.id, i);
    }
  }
  for (const i of prazos.values()) if (meus.has(i.id)) i.meu = true;

  const minhas = [...meus.values()];
  const limiteProx = somaDias(hoje, 3);
  const limiteAtraso = somaDias(hoje, -60);
  const porPrazo = (a: Item, b: Item) => (a.prazo ?? '').localeCompare(b.prazo ?? '') || a.nome.localeCompare(b.nome);

  let mencoes: Mencao[] = [];
  let respondidas = 0;
  let outras: Outras = { total: 0, porAutor: [], itens: [], sistema: 0 };
  let notifEm: string | null = null;
  if (proprio) {
    try {
      ({ mencoes, respondidas, outras } = await notificacoes(meuId, hoje));
      notifEm = new Date().toISOString();
    } catch (e) {
      avisos.push(`Não consegui ler as notificações: ${(e as Error).message}`);
    }
  } else {
    // A API só entrega as notificações de quem está logado: usa o último registro que a pessoa salvou ao abrir o app.
    const ult = (await store.historico(alvo.id))[0];
    const snap = ult ? await store.resumo(alvo.id, ult.data) : null;
    if (snap && snap.proprio !== false) {
      ({ mencoes, respondidas, outras } = snap);
      notifEm = snap.notifEm ?? snap.geradoEm;
    }
  }

  return {
    data: hoje,
    de,
    ate,
    geradoEm: new Date().toISOString(),
    usuario: { id: alvo.id, nome: alvo.nome },
    prazosHoje: [...prazos.values()].sort((a, b) => a.quadro.localeCompare(b.quadro) || (a.prazo ?? '').localeCompare(b.prazo ?? '') || Number(b.meu) - Number(a.meu)),
    // Atividades no período; atrasadas são as anteriores a hoje e fora do período (sem repetir).
    minhasHoje: minhas.filter((i) => noPeriodo(i.prazo)).sort(porPrazo),
    atrasadas: minhas.filter((i) => i.prazo && i.prazo < hoje && i.prazo < de && i.prazo >= limiteAtraso).sort(porPrazo),
    proximas: soHoje ? minhas.filter((i) => i.prazo && i.prazo > hoje && i.prazo <= limiteProx).sort(porPrazo) : [],
    mencoes,
    respondidas,
    outras,
    avisos,
    proprio,
    notifEm,
  };
}

// Armazenamento do app (storage da instância da aba), por pessoa.
async function ler<T>(k: string): Promise<T | null> {
  try {
    const r = await mondayClient.storage.instance.getItem(k);
    const v = r?.data?.value;
    return v ? (JSON.parse(v) as T) : null;
  } catch {
    return null;
  }
}
async function gravar(k: string, v: unknown): Promise<boolean> {
  try {
    const r = await mondayClient.storage.instance.setItem(k, JSON.stringify(v));
    return r?.data?.success !== false;
  } catch {
    return false;
  }
}

export interface Historico { data: string; prazos: number; minhas: number; atrasadas: number; mencoes: number }

export const store = {
  config: () => ler<QuadroCfg[]>('config').then((c) => (Array.isArray(c) ? c.filter((q) => q?.id && q?.data) : null)),
  salvarConfig: (c: QuadroCfg[]) => gravar('config', c),
  historico: (uid: string) => ler<Historico[]>(`hist:${uid}`).then((h) => h ?? []),
  resumo: (uid: string, data: string) => ler<Resumo>(`snap:${uid}:${data}`),
  feitos: (uid: string, data: string) => ler<string[]>(`feito:${uid}:${data}`).then((f) => f ?? []),
  salvarFeitos: (uid: string, data: string, ids: string[]) => gravar(`feito:${uid}:${data}`, ids),
  async guardar(r: Resumo) {
    await gravar(`snap:${r.usuario.id}:${r.data}`, r);
    const h = (await this.historico(r.usuario.id)).filter((x) => x.data !== r.data);
    h.unshift({ data: r.data, prazos: r.prazosHoje.length, minhas: r.minhasHoje.length, atrasadas: r.atrasadas.length, mencoes: r.mencoes.length });
    await gravar(`hist:${r.usuario.id}`, h.sort((a, b) => b.data.localeCompare(a.data)).slice(0, 90));
  },
};

export function abrirItem(itemId: string, atualizacoes = false) {
  mondayClient.execute('openItemCard', { itemId: Number(itemId), kind: atualizacoes ? 'updates' : 'columns' }).catch(() => {
    window.open(`https://fgvdgpe-projetos.monday.com/pulses/${itemId}`, '_blank');
  });
}
