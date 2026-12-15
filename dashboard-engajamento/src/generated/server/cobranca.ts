// Cobrança automática das medições de indicadores nos quadros de projeto.
// Lê os projetos ativos no Histórico de Projetos, segue o link do quadro principal, verifica o grupo de medição
// e comenta no item (véspera do prazo, dia do prazo, cada dia útil de atraso e prazo em branco a cada 14 dias).
import { gql as gqlBase } from '../../../server/monday';
import { tokenCobranca, tokenGestor, gestoresAutorizados } from '../../../server/oauth';

// Todas as chamadas da cobrança usam a autorização própria dela (ou a do app, se ainda não houver).
let TK: string | undefined;
const gql = <T = any>(q: string, v: Record<string, unknown> = {}) => gqlBase<T>(q, v, TK);
import { mongo } from '../../../server/mongo';

export const HISTORICO = 18399249920;
const H_STATUS = 'status';
const H_LINK = 'link_mm1sc0k6';
const H_GERENTE = 'dropdown_mm15b621';
const H_EMAIL = 'email_mm90t3f1';
const H_CODIGO = 'text_mm1ask76';
const codigoDe = (s: string) => s.match(/\b(\d{4}\/\d{3})\b/)?.[1] ?? '';
const STATUS_ATIVOS = ['Em execução', 'Em encerramento', 'Pagamento pendente'];
const CONTA = 'https://fgvdgpe-projetos.monday.com';

export type Tipo = 'vespera' | 'dia' | 'atraso' | 'branco' | 'valor';
export type Modo = 'teste' | 'ativo';

export interface Aviso {
  chave: string; tipo: Tipo; etapa?: 'primeiro' | 'reforco'; status?: string; projeto: string; quadroId: string; itemId: string; item: string; url: string;
  indicador: string; prazo: string | null; diasAtraso: number; pessoas: string[]; texto: string;
  situacao: 'previa' | 'enviado' | 'erro' | 'ja_enviado' | 'resolvido'; erro?: string;
  html: string; mencoes: { id: string; type: 'User' | 'Team' }[]; statusCol: string; hoje: string;
  autor?: { id: string; nome: string; proprio: boolean }; // quem posta quando o postador é o gestor
  gestor?: { id: string; nome: string }; // Gestor (Manual) do Quadro de Encaminhamentos, mostrado ao lado do projeto
}
export interface Problema { projeto: string; motivo: string; url?: string }
export interface Execucao {
  _id: string; em: string; hoje: string; origem: string; modo: Modo; pulado?: string;
  resumo: { projetos: number; quadros: number; medicoes: number; avisos: Record<Tipo, number>; enviados: number; erros: number; pausados?: number };
  avisos: Aviso[]; problemas: Problema[];
  quadrosLista?: { id: string; nome: string; situacao: 'analisado' | 'desativado' | 'fora' }[]; // 'fora': nome com Desativado/Teste/Old
  suspensas?: { projeto: string; quadroId: string; item: string; url: string; indicador: string; status: string; prazo: string | null }[]; // Status Parado/Despriorizado: sem cobrança
}

const SUSPENSA = /^(parad|desprioriz)/;
/** Pessoas que não são mais gestoras de projeto (projetos delas saem pelo Admin). 80322999 = Tullio Monteiro Prota (15/12/2026). */
const GESTORES_FORA = ['80322999'];
/** Quadro fica fora se o nome tiver uma das palavras-chave (sem acento, sem diferenciar maiúsculas; vale o começo da palavra: "desativ" pega desativado/desativada). */
export const PALAVRAS_PADRAO = ['desativado', 'teste', 'old'];
const semAcento = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export function temPalavraFora(nome: string, palavras: string[]): boolean {
  const n = semAcento(nome);
  return palavras.some((p) => { const k = semAcento(p).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); return !!k && new RegExp(`(^|[^a-z0-9])${k}`).test(n); });
}

// ---------- justificativa ----------
const ACK = /^(ok(ay|ey)?|okk+|blz|beleza|certo|ciente|entendido|combinado|perfeito|obrigad[oa]s?|obg|valeu|vlw|sim|claro|de acordo|pode deixar|tudo bem|tranquilo|show|feito|anotado|recebido|ja vou|vou (ver|verificar|preencher|atualizar|providenciar|olhar)|vamos (ver|verificar|preencher|atualizar|providenciar)|estou vendo|to vendo|ja (preenchi|atualizei|vi)|bom dia|boa tarde|boa noite|oi|ola|\s)+$/;
const MOTIVO = /(nao (vai|vamos|vou|conseg|sera|ser[aá] possivel|deu|da)|atras|adiad|prorrog|nova data|novo prazo|remarc|reprogram|previsao|depende|dependemos|aguard|porque|pois|devido|em funcao|por conta|motivo|justific|impossib|impediment|problema|pendente d|ainda nao (recebemos|temos|foi|saiu)|so (sai|saem|sair|chega|vem|teremos|vamos ter|depois|apos|em|no|na)|proxima semana|semana que vem|mes que vem|ate o dia|fim do mes|final do mes)/;
/** Resposta que explica o atraso ou o não cumprimento do prazo. Sem IA: confirmação curta ("ok", "ciente", "vou preencher") não conta. */
export function ehJustificativa(texto: string): boolean {
  const t = norm(texto.replace(/@\S+(\s[A-ZÀ-Ý]\S*)?/g, ' '));
  if (!t || ACK.test(t)) return false;
  if (MOTIVO.test(t)) return true;
  return t.split(' ').length >= 12;
}

// ---------- calendário ----------
const iso = (d: Date) => d.toISOString().slice(0, 10);
const dia = (a: number, m: number, d: number) => new Date(Date.UTC(a, m, d));
const somar = (d: string, n: number) => iso(new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000));
const diff = (a: string, b: string) => Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86400000);

function pascoa(a: number): Date {
  const b = a % 19, c = Math.floor(a / 100), d = a % 100, e = Math.floor(c / 4), f = c % 4;
  const g = Math.floor((c + 8) / 25), h = Math.floor((c - g + 1) / 3);
  const i = (19 * b + c - e - h + 15) % 30, k = Math.floor(d / 4), l = d % 4;
  const m = (32 + 2 * f + 2 * k - i - l) % 7, n = Math.floor((b + 11 * i + 22 * m) / 451);
  const mes = Math.floor((i + m - 7 * n + 114) / 31), d2 = ((i + m - 7 * n + 114) % 31) + 1;
  return dia(a, mes - 1, d2);
}
function feriados(a: number): Set<string> {
  const s = new Set(['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25'].map((x) => `${a}-${x}`));
  const p = pascoa(a).getTime();
  for (const off of [-48, -47, -2, 60]) s.add(iso(new Date(p + off * 86400000)));
  return s;
}
export function ehDiaUtil(d: string): boolean {
  const w = new Date(`${d}T00:00:00Z`).getUTCDay();
  return w !== 0 && w !== 6 && !feriados(Number(d.slice(0, 4))).has(d);
}
/** Último dia útil antes da data (é quando sai o aviso de véspera). */
/** Dias úteis depois de `de` até `ate` (inclusive). */
function diasUteisEntre(de: string, ate: string): number {
  let n = 0;
  for (let x = somar(de, 1); x <= ate; x = somar(x, 1)) if (ehDiaUtil(x)) n++;
  return n;
}
function diaUtilAnterior(d: string): string {
  let x = somar(d, -1);
  while (!ehDiaUtil(x)) x = somar(x, -1);
  return x;
}
export function hojeBrasilia(): string {
  return new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10);
}
const br = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const SEMANA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];

// ---------- nomes ----------
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
function dist1(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1 || Math.min(a.length, b.length) < 4) return false;
  let i = 0, j = 0, erros = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++erros > 1) return false;
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
  }
  return erros + (a.length - i) + (b.length - j) <= 1;
}
const PART = new Set(['da', 'de', 'do', 'dos', 'das', 'e']);
const tokens = (s: string) => norm(s).split(' ').filter((x) => x && !PART.has(x));
interface Usuario { id: string; name: string; email: string; n: string[] }
function acharUsuario(nome: string, users: Usuario[]): Usuario | null | 'ambiguo' {
  const t = tokens(nome);
  if (!t.length) return null;
  if (t.length === 1) {
    const c = users.filter((u) => u.n[0] === t[0]);
    return c.length === 1 ? c[0] : c.length > 1 ? 'ambiguo' : null;
  }
  const exatos = users.filter((u) => u.n.join(' ') === t.join(' '));
  if (exatos.length === 1) return exatos[0];
  const cands = users.filter((u) => t.every((x) => u.n.some((y) => dist1(x, y))));
  if (cands.length === 1) return cands[0];
  if (cands.length > 1) return 'ambiguo';
  // Nome no Histórico mais completo que o do usuário (ex.: "Mariana Holanda Fireman" x "Mariana Fireman").
  const pl = users.filter((u) => u.n.length >= 2 && dist1(u.n[0], t[0]) && dist1(u.n[u.n.length - 1], t[t.length - 1]) && u.n.every((y) => t.some((x) => dist1(x, y))));
  return pl.length === 1 ? pl[0] : pl.length > 1 ? 'ambiguo' : null;
}

// ---------- leitura ----------
const json = (v: string | null | undefined) => { try { return v ? JSON.parse(v) : null; } catch { return null; } };
interface Projeto { nome: string; quadroId: string; gerentes: string[]; email: string; status?: string }

async function lerHistorico(): Promise<{ projetos: Projeto[]; problemas: Problema[]; porCodigo: Map<string, Projeto> }> {
  const itens: any[] = [];
  let d = await gql<any>(
    `query ($b: [ID!], $c: [String!]) { boards(ids: $b) { items_page(limit: 500) { cursor items { id name url column_values(ids: $c) { id text value } } } } }`,
    { b: [HISTORICO], c: [H_STATUS, H_LINK, H_GERENTE, H_EMAIL, H_CODIGO] },
  );
  let page = d?.boards?.[0]?.items_page;
  itens.push(...(page?.items ?? []));
  while (page?.cursor) {
    d = await gql<any>(`query ($k: String!, $c: [String!]) { next_items_page(limit: 500, cursor: $k) { cursor items { id name url column_values(ids: $c) { id text value } } } }`, { k: page.cursor, c: [H_STATUS, H_LINK, H_GERENTE, H_EMAIL, H_CODIGO] });
    page = d?.next_items_page;
    itens.push(...(page?.items ?? []));
  }
  const projetos: Projeto[] = [], problemas: Problema[] = [];
  const porCodigo = new Map<string, Projeto>();
  for (const it of itens) {
    const cv = Object.fromEntries((it.column_values ?? []).map((c: any) => [c.id, c]));
    const cod = String(cv[H_CODIGO]?.text ?? '').trim() || codigoDe(it.name);
    if (cod) porCodigo.set(cod, { nome: it.name, quadroId: '', gerentes: String(cv[H_GERENTE]?.text ?? '').split(',').map((x) => x.trim()).filter(Boolean), email: String(cv[H_EMAIL]?.text ?? '').trim().toLowerCase(), status: String(cv[H_STATUS]?.text ?? '') });
    if (!STATUS_ATIVOS.includes(String(cv[H_STATUS]?.text ?? ''))) continue;
    const link = String(json(cv[H_LINK]?.value)?.url ?? cv[H_LINK]?.text ?? '');
    const quadroId = link.match(/\/boards\/(\d+)/)?.[1];
    const gerentes = String(cv[H_GERENTE]?.text ?? '').split(',').map((s) => s.trim()).filter(Boolean);
    if (!quadroId) { problemas.push({ projeto: it.name, motivo: 'Sem link em "Quadro do projeto" no Histórico de Projetos', url: it.url }); continue; }
    if (!gerentes.length) problemas.push({ projeto: it.name, motivo: 'Sem "Gerente atual" no Histórico de Projetos (marca só o responsável)', url: it.url });
    projetos.push({ nome: it.name, quadroId, gerentes, email: String(cv[H_EMAIL]?.text ?? '').trim().toLowerCase() });
  }
  return { projetos, problemas, porCodigo };
}

/** Quadros de projeto achados pelo código (AAAA/NNN): área de trabalho com o código no nome e quadro com o mesmo código e grupo de Medição. */
async function descobrirQuadros(): Promise<{ id: string; nome: string; codigo: string }[]> {
  const ws = ((await gql<any>(`query { workspaces(limit: 1000) { id name } }`))?.workspaces ?? [])
    .map((w: any) => ({ id: String(w.id), cod: codigoDe(String(w.name)) })).filter((w: any) => w.cod);
  const codWs = new Map<string, string>(ws.map((w: any) => [w.id, w.cod]));
  const out: { id: string; nome: string; codigo: string }[] = [];
  for (let i = 0; i < ws.length; i += 25) {
    const ids = ws.slice(i, i + 25).map((w: any) => w.id);
    for (let page = 1; page < 10; page++) {
      const l = (await gql<any>(`query ($w: [ID], $p: Int!) { boards(workspace_ids: $w, state: active, limit: 500, page: $p) { id name type workspace_id groups { title } } }`, { w: ids, p: page }))?.boards ?? [];
      for (const b of l) {
        const cod = codWs.get(String(b.workspace_id));
        const nome = String(b.name);
        if (b.type !== 'board' || !cod || codigoDe(nome) !== cod) continue;
        if (/\[plan\]|modelo|^subelementos/i.test(nome)) continue;
        if (!(b.groups ?? []).some((g: any) => /medi[cç][aã]o/i.test(String(g.title)))) continue;
        out.push({ id: String(b.id), nome, codigo: cod });
      }
      if (l.length < 500) break;
    }
  }
  return out;
}

async function lerUsuarios(): Promise<Usuario[]> {
  const out: Usuario[] = [];
  for (let page = 1; page < 20; page++) {
    const d = await gql<any>(`query ($p: Int!) { users(limit: 500, page: $p, kind: non_guests) { id name email } }`, { p: page });
    const l = d?.users ?? [];
    out.push(...l.map((u: any) => ({ id: String(u.id), name: String(u.name), email: String(u.email ?? '').toLowerCase(), n: tokens(String(u.name)) })));
    if (l.length < 500) break;
  }
  return out;
}

interface Estrutura { id: string; nome: string; grupos: string[]; prazo?: string; status?: string; resp?: string; indicador?: string; valor?: string }
const titulo = (cols: any[], t: string) => cols.find((c) => norm(c.title) === norm(t))?.id as string | undefined;

async function lerEstruturas(ids: string[]): Promise<Map<string, Estrutura>> {
  const m = new Map<string, Estrutura>();
  for (let i = 0; i < ids.length; i += 25) {
    const d = await gql<any>(`query ($b: [ID!]) { boards(ids: $b, limit: 25) { id name state columns { id title type } groups { id title } } }`, { b: ids.slice(i, i + 25) });
    for (const b of d?.boards ?? []) {
      if (b.state && b.state !== 'active') continue;
      const cols = b.columns ?? [];
      m.set(String(b.id), {
        id: String(b.id), nome: b.name,
        grupos: (b.groups ?? []).filter((g: any) => /medi[cç][aã]o/i.test(g.title)).map((g: any) => g.id),
        prazo: titulo(cols, 'Prazo de Medição'), status: titulo(cols, 'Status Medição'),
        resp: titulo(cols, 'Responsável'), indicador: titulo(cols, 'Indicador Vinculado'), valor: titulo(cols, 'Valor Apurado'),
      });
    }
  }
  return m;
}

interface Medicao { id: string; name: string; url: string; prazo: string | null; status: string; pessoas: { id: string; tipo: 'User' | 'Team' }[]; indicador: string; valor: string }

async function lerMedicoes(e: Estrutura): Promise<Medicao[]> {
  const cols = [e.prazo!, e.status!, e.resp, e.indicador, e.valor].filter(Boolean) as string[];
  const campos = `cursor items { id name url column_values(ids: $c) { id text value ... on BoardRelationValue { display_value } } }`;
  const brutos: any[] = [];
  const d = await gql<any>(`query ($b: [ID!], $g: [String], $c: [String!]) { boards(ids: $b) { groups(ids: $g) { items_page(limit: 500) { ${campos} } } } }`, { b: [e.id], g: e.grupos, c: cols });
  for (const g of d?.boards?.[0]?.groups ?? []) {
    let page = g.items_page;
    brutos.push(...(page?.items ?? []));
    while (page?.cursor) {
      const n = await gql<any>(`query ($k: String!, $c: [String!]) { next_items_page(limit: 500, cursor: $k) { ${campos} } }`, { k: page.cursor, c: cols });
      page = n?.next_items_page;
      brutos.push(...(page?.items ?? []));
    }
  }
  return brutos.map((it) => {
    const cv = Object.fromEntries((it.column_values ?? []).map((c: any) => [c.id, c]));
    const pv = json(cv[e.prazo!]?.value);
    const rv = e.resp ? json(cv[e.resp]?.value) : null;
    return {
      id: String(it.id), name: it.name, url: it.url,
      prazo: typeof pv?.date === 'string' && pv.date ? pv.date : null,
      status: String(cv[e.status!]?.text ?? ''),
      pessoas: (rv?.personsAndTeams ?? []).map((p: any) => ({ id: String(p.id), tipo: p.kind === 'team' ? 'Team' : 'User' })),
      valor: e.valor ? String(cv[e.valor]?.text ?? '').trim() : '',
      indicador: e.indicador ? String(cv[e.indicador]?.display_value || cv[e.indicador]?.text || '').trim() : '',
    };
  });
}

// ---------- textos ----------
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function mencao(p: { id: string; tipo: 'User' | 'Team'; nome: string }) {
  const href = p.tipo === 'Team' ? `${CONTA}/teams/${p.id}` : `${CONTA}/users/${p.id}`;
  return `<a class="user_mention_editor router" href="${href}" data-mention-type="${p.tipo}" data-mention-id="${p.id}" target="_blank" rel="noopener noreferrer">@${esc(p.nome)}</a>`;
}
function juntar(l: string[]) { return l.length <= 1 ? l.join('') : `${l.slice(0, -1).join(', ')} e ${l[l.length - 1]}`; }

function corpo(tipo: Tipo, indicador: string, prazo: string | null, hoje: string, pessoas: { id: string; tipo: 'User' | 'Team'; nome: string }[]) {
  const saud = pessoas.length ? `Olá, ${juntar(pessoas.map(mencao))}!` : 'Olá!';
  const ind = indicador ? `do indicador ${esc(indicador)}` : 'deste item';
  let frase = '';
  if (tipo === 'vespera') {
    const quando = diff(prazo!, hoje) === 1 ? `amanhã (${br(prazo!)})` : `na ${SEMANA[new Date(`${prazo}T00:00:00Z`).getUTCDay()]}, ${br(prazo!)}`;
    frase = `Lembramos que o prazo da medição ${ind} vence ${quando}. Se houver algum impedimento, por favor nos avise.`;
  } else if (tipo === 'dia') {
    frase = `O prazo da medição ${ind} vence hoje e o valor apurado ainda não foi preenchido. Poderia nos retornar sobre a apuração e o preenchimento dos dados na plataforma?`;
  } else if (tipo === 'atraso') {
    frase = `O prazo da medição ${ind} venceu em ${br(prazo!)} e o valor apurado ainda não foi preenchido. Poderia nos atualizar sobre o preenchimento?`;
  } else if (tipo === 'valor') {
    frase = `Verificamos que o Valor Apurado da medição ${ind} foi preenchido, mas o status ainda não está como concluído. Poderia analisar se é preciso só atualizar o status da medição ou ajustar o valor apurado?`;
  } else {
    frase = `A medição ${ind} está sem prazo definido. Poderia preencher a coluna Prazo de Medição?`;
  }
  return `<p>${saud}</p><p>${frase}</p><p>Atenciosamente,<br>Coordenação de Monitoramento</p>`;
}
/** Assinatura só vale quando o comentário sai pelo Admin; no nome do gestor ela sai. */
export const semAssinatura = (html: string) => html.replace(/<p>Atenciosamente,<br>Coordenação de Monitoramento<\/p>/g, '');
const textoPlano = (html: string) => html.replace(/<br>/g, '\n').replace(/<\/p><p>/g, '\n\n').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

// ---------- configuração e histórico ----------
export type Postador = 'admin' | 'gestor';
export interface Config { modo: Modo; hora: number; reforcoDias: number; brancoDias: number; quadros: string[]; postador: Postador; desativados: string[]; palavrasFora: string[]; por?: string; em?: string }
const PADRAO: Config = { modo: 'teste', hora: 17, reforcoDias: 5, brancoDias: 14, quadros: [], postador: 'admin', desativados: [], palavrasFora: PALAVRAS_PADRAO };
const cfgCol = async () => (await mongo()).collection<{ _id: string } & Partial<Config>>('cob_config');
export async function lerConfig(): Promise<Config> {
  const c = await (await cfgCol()).findOne({ _id: 'geral' });
  return {
    modo: c?.modo === 'ativo' ? 'ativo' : 'teste',
    hora: Number.isInteger(c?.hora) ? c!.hora! : PADRAO.hora,
    reforcoDias: Number.isInteger(c?.reforcoDias) ? c!.reforcoDias! : PADRAO.reforcoDias,
    brancoDias: Number.isInteger(c?.brancoDias) ? c!.brancoDias! : PADRAO.brancoDias,
    quadros: Array.isArray(c?.quadros) ? c!.quadros!.map(String) : [],
    postador: c?.postador === 'gestor' ? 'gestor' : 'admin',
    desativados: Array.isArray(c?.desativados) ? c!.desativados!.map(String) : [],
    palavrasFora: Array.isArray(c?.palavrasFora) ? c!.palavrasFora!.map(String) : PALAVRAS_PADRAO,
    por: c?.por, em: c?.em,
  };
}
/** Para o agendador de hora em hora: só vale a pena iniciar o job na hora configurada, uma vez por dia útil. */
export async function deveRodarAgora(): Promise<boolean> {
  const hoje = hojeBrasilia();
  const hora = new Date(Date.now() - 3 * 3600000).getUTCHours();
  const cfg = await lerConfig();
  if (!ehDiaUtil(hoje) || hora !== cfg.hora) return false;
  if (await (await execCol()).findOne({ hoje, origem: 'agendamento' })) return false;
  // Envio manual: o agendador só gera a prévia (sem postar) se ninguém gerou uma nos últimos 7 dias.
  return cfg.modo === 'ativo' || !(await previaRecente());
}
async function previaRecente(): Promise<boolean> {
  const corte = new Date(Date.now() - 7 * 86400000 + 3600000).toISOString();
  return !!(await (await execCol()).findOne({ em: { $gte: corte }, pulado: { $exists: false } }));
}
export async function lerModo(): Promise<Modo> { return (await lerConfig()).modo; }
/** Quadros tirados da análise pela tela (voltam quando reativados). */
export async function gravarDesativados(ids: string[], por: string) {
  await (await cfgCol()).updateOne({ _id: 'geral' }, { $set: { desativados: [...new Set(ids)], por, em: new Date().toISOString() } }, { upsert: true });
}
export async function gravarPalavrasFora(palavras: string[], por: string) {
  const l = [...new Set(palavras.map((x) => x.trim()).filter(Boolean))];
  await (await cfgCol()).updateOne({ _id: 'geral' }, { $set: { palavrasFora: l, por, em: new Date().toISOString() } }, { upsert: true });
}
export async function gravarConfig(cfg: Omit<Config, 'por' | 'em' | 'desativados' | 'palavrasFora'>, por: string) {
  await (await cfgCol()).updateOne({ _id: 'geral' }, { $set: { ...cfg, por, em: new Date().toISOString() } }, { upsert: true });
}
const enviadosCol = async () => (await mongo()).collection<{ _id: string; itemId: string; tipo: Tipo; data: string; em: string; updateId?: string; prazo?: string | null; status?: string; mudouEm?: string }>('cob_avisos_enviados');
const execCol = async () => (await mongo()).collection<Execucao>('cob_execucoes');

/** Comentários já postados nos últimos `dias`, tirados das execuções (prévias e envios automáticos). */
export async function listarEnviados(dias: number) {
  const corte = new Date(Date.now() - dias * 86400000).toISOString();
  const execs = await (await execCol()).find({ em: { $gte: corte } }, { projection: { em: 1, origem: 1, avisos: 1 } }).sort({ em: 1 }).toArray();
  const porChave = new Map<string, any>();
  for (const e of execs) for (const a of e.avisos ?? []) {
    if (a.situacao !== 'enviado' || porChave.has(a.chave)) continue;
    const { html, mencoes, statusCol, ...resto } = a as any;
    porChave.set(a.chave, { ...resto, origem: e.origem });
  }
  const chaves = [...porChave.keys()];
  const env = chaves.length ? await (await enviadosCol()).find({ _id: { $in: chaves } }, { projection: { em: 1 } }).toArray() : [];
  const em = new Map(env.map((x) => [x._id, x.em]));
  // Situação atual de cada item (status e prazo), para saber o que continua pendente depois do comentário.
  const hoje = hojeBrasilia();
  const atual = new Map<string, { status: string; prazo: string | null }>();
  const ids = [...new Set([...porChave.values()].map((a) => String(a.itemId)))];
  for (let i = 0; i < ids.length; i += 100) {
    const d = await gql<any>(`query ($i: [ID!]) { items(ids: $i, limit: 100) { id state column_values(types: [status, date]) { id text value column { title } } } }`, { i: ids.slice(i, i + 100) }).catch(() => null);
    for (const it of d?.items ?? []) {
      const cv = it.column_values ?? [];
      const st = cv.find((c: any) => norm(c.column?.title ?? '') === 'status medicao');
      const pz = cv.find((c: any) => norm(c.column?.title ?? '') === 'prazo de medicao');
      const pv = json(pz?.value);
      atual.set(String(it.id), { status: it.state && it.state !== 'active' ? 'Item arquivado' : String(st?.text ?? ''), prazo: typeof pv?.date === 'string' && pv.date ? pv.date : null });
    }
  }
  const fechado = (x: string) => /^(conclu|cancel|parad|desprioriz|item arquivado)/.test(norm(x));
  return [...porChave.values()].map((a) => {
    const at = atual.get(String(a.itemId));
    const pendente = at ? !fechado(at.status) : null;
    return { ...a, enviadoEm: em.get(a.chave) ?? null, atual: at ? { ...at, pendente, emAtraso: !!(pendente && at.prazo && at.prazo < hoje), diasAtraso: pendente && at.prazo && at.prazo < hoje ? diff(hoje, at.prazo) : 0 } : null };
  })
    .sort((a, b) => String(b.enviadoEm ?? '').localeCompare(String(a.enviadoEm ?? ''))).slice(0, 3000);
}

export async function ultimaExecucao(): Promise<Execucao | null> {
  return (await execCol()).find({}).sort({ em: -1 }).limit(1).next();
}
export async function historico() {
  const l = await (await execCol()).find({}, { projection: { avisos: 0, problemas: 0 } }).sort({ em: -1 }).limit(15).toArray();
  return l;
}

// ---------- gestores (Quadro de Encaminhamentos) ----------
export const ENCAMINHAMENTOS = 18437359258;
const E_GESTOR = 'multiple_person_mm7m55q5';
const E_PROJETO = 'board_relation_mm02w23';
export interface Gestor { id: string; nome: string }
/** Código do projeto (e item do Histórico) -> gestor, pela coluna Gestor (Manual) do Quadro de Encaminhamentos. */
export async function lerGestores(tk?: string): Promise<{ porCodigo: Map<string, Gestor>; porHistorico: Map<string, Gestor>; lista: Gestor[] }> {
  const porCodigo = new Map<string, Gestor>(), porHistorico = new Map<string, Gestor>(), lista = new Map<string, Gestor>();
  const campos = `cursor items { name column_values(ids: ["${E_GESTOR}", "${E_PROJETO}"]) { id text ... on PeopleValue { persons_and_teams { id kind } } ... on BoardRelationValue { linked_item_ids } } }`;
  const q = <T = any>(x: string, v: Record<string, unknown> = {}) => gqlBase<T>(x, v, tk ?? TK);
  let page = (await q<any>(`query { boards(ids: [${ENCAMINHAMENTOS}]) { items_page(limit: 500, query_params: { rules: [{ column_id: "${E_GESTOR}", compare_value: [], operator: is_not_empty }] }) { ${campos} } } }`))?.boards?.[0]?.items_page;
  const tratar = (it: any) => {
    const cv = Object.fromEntries((it.column_values ?? []).map((c: any) => [c.id, c]));
    const p = (cv[E_GESTOR]?.persons_and_teams ?? []).find((x: any) => x.kind === 'person' && !GESTORES_FORA.includes(String(x.id)));
    if (!p) return;
    const pessoasG = (cv[E_GESTOR]?.persons_and_teams ?? []).filter((x: any) => x.kind === 'person');
    const g = { id: String(p.id), nome: (String(cv[E_GESTOR]?.text ?? '').split(',')[pessoasG.indexOf(p)] ?? '').trim() };
    lista.set(g.id, g);
    const cod = codigoDe(it.name);
    if (cod && !porCodigo.has(cod)) porCodigo.set(cod, g);
    for (const h of cv[E_PROJETO]?.linked_item_ids ?? []) porHistorico.set(String(h), g);
  };
  (page?.items ?? []).forEach(tratar);
  while (page?.cursor) {
    page = (await q<any>('query ($c: String!) { next_items_page(limit: 500, cursor: $c) { ' + campos + ' } }', { c: page.cursor }))?.next_items_page;
    (page?.items ?? []).forEach(tratar);
  }
  return { porCodigo, porHistorico, lista: [...lista.values()].sort((a, b) => a.nome.localeCompare(b.nome)) };
}

// ---------- rotina ----------
export async function executar(origem: string): Promise<Omit<Execucao, 'avisos' | 'problemas'> & { avisos: number }> {
  const auth = await tokenCobranca();
  if (!auth.token) throw new Error('App sem autorização. Um admin precisa abrir /oauth/start?alvo=cobranca no servidor do app.');
  TK = auth.token;
  const hoje = hojeBrasilia();
  const cfg = await lerConfig();
  const modo = cfg.modo;
  // O agendador chama de hora em hora nos dias úteis; só roda na hora escolhida e uma vez por dia.
  if (origem === 'agendamento') {
    const hora = new Date(Date.now() - 3 * 3600000).getUTCHours();
    if (!ehDiaUtil(hoje) || hora !== cfg.hora) return { pulado: true, hoje, hora } as any;
    if (await (await execCol()).findOne({ hoje, origem: 'agendamento' })) return { pulado: true, jaRodou: true } as any;
    if (modo !== 'ativo' && (await previaRecente())) return { pulado: true, previaRecente: true } as any;
  }
  const vazio = { projetos: 0, quadros: 0, medicoes: 0, avisos: { vespera: 0, dia: 0, atraso: 0, branco: 0, valor: 0 }, enviados: 0, erros: 0 };
  const exec: Execucao = { _id: `${new Date().toISOString()}`, em: new Date().toISOString(), hoje, origem, modo, resumo: vazio, avisos: [], problemas: [] };

  {
    const [hist, usuarios] = await Promise.all([lerHistorico(), lerUsuarios()]);
    const porId = new Map(usuarios.map((u) => [u.id, u]));
    let projetos: Projeto[];
    let estr: Map<string, Estrutura>;
    if (cfg.quadros.length) {
      // Só os quadros escolhidos na configuração; o gerente vem do Histórico pelo código do projeto no nome do quadro.
      estr = await lerEstruturas(cfg.quadros);
      projetos = [];
      for (const id of cfg.quadros) {
        const e = estr.get(id);
        const cod = e ? codigoDe(e.nome) : '';
        const h = cod ? hist.porCodigo.get(cod) : undefined;
        if (e && !h) exec.problemas.push({ projeto: e.nome, motivo: cod ? `Código ${cod} não encontrado no Histórico de Projetos (marca só o responsável)` : 'Nome do quadro sem código do projeto (marca só o responsável)', url: `${CONTA}/boards/${id}` });
        projetos.push({ nome: e?.nome ?? `Quadro ${id}`, quadroId: id, gerentes: h?.gerentes ?? [], email: h?.email ?? '' });
      }
    } else {
      // Histórico (projetos ativos com link) + quadros achados pelo código AAAA/NNN. Projeto novo, fora do Histórico, entra;
      // projeto do Histórico com status fora dos ativos (Pausado, Finalizado, em planejamento...) fica de fora.
      projetos = [...hist.projetos];
      const jaTem = new Set(projetos.map((p) => p.quadroId));
      const achados = await descobrirQuadros();
      const codsAchados = new Set<string>();
      for (const q of achados) {
        codsAchados.add(q.codigo);
        if (jaTem.has(q.id)) continue;
        const h = hist.porCodigo.get(q.codigo);
        if (h && !STATUS_ATIVOS.includes(h.status ?? '')) continue;
        if (!h) exec.problemas.push({ projeto: q.nome, motivo: `Projeto ${q.codigo} fora do Histórico de Projetos (entrou pelo código; marca só o responsável)`, url: `${CONTA}/boards/${q.id}` });
        projetos.push({ nome: q.nome, quadroId: q.id, gerentes: h?.gerentes ?? [], email: h?.email ?? '' });
        jaTem.add(q.id);
      }
      exec.problemas.push(...hist.problemas.filter((x) => !(x.motivo.startsWith('Sem link') && codsAchados.has(codigoDe(x.projeto)))));
      estr = await lerEstruturas([...jaTem]);
    }
    exec.resumo.projetos = projetos.length;
    const enviados = await enviadosCol();
    let gest: Awaited<ReturnType<typeof lerGestores>> | null = null;
    let autorizados = new Set<string>();
    const semGestor = new Set<string>();
    // Gestores sempre lidos (o nome aparece ao lado do projeto); só postam no nome deles com postador = gestor.
    try { gest = await lerGestores(); autorizados = new Set((await gestoresAutorizados()).map((g) => g.userId)); }
    catch (e) { exec.problemas.push({ projeto: 'Quadro de Encaminhamentos', motivo: `Não consegui ler os gestores (${(e as Error).message})${cfg.postador === 'gestor' ? '; os comentários saem pelo Admin' : ''}.` }); }
    const me = await gql<any>('{ me { id } }');
    const eu = String(me?.me?.id ?? '');
    type Cand = { p: string; quadroId: string; m: Medicao; e: Estrutura; gerentes: { id: string; tipo: 'User'; nome: string }[]; tipo: Tipo; etapa?: 'primeiro' | 'reforco'; ultimo?: any };
    const cands: Cand[] = [];
    const desat = new Set(cfg.desativados);
    exec.quadrosLista = []; exec.suspensas = [];
    const vistos = new Set<string>();
    const avisados = new Set<string>();

    // Projetos que apontam para o mesmo quadro (ex.: aditivo) viram um só, somando gerentes e e-mails.
    const unidos = new Map<string, Projeto & { emails: string[] }>();
    for (const p of projetos) {
      const u = unidos.get(p.quadroId);
      if (!u) unidos.set(p.quadroId, { ...p, gerentes: [...p.gerentes], emails: p.email ? [p.email] : [] });
      else {
        for (const g of p.gerentes) if (!u.gerentes.includes(g)) u.gerentes.push(g);
        if (p.email && !u.emails.includes(p.email)) u.emails.push(p.email);
      }
    }
    for (const p of unidos.values()) {
      if (vistos.has(p.quadroId)) continue;
      vistos.add(p.quadroId);
      const e = estr.get(p.quadroId);
      const urlQ = `${CONTA}/boards/${p.quadroId}`;
      if (!e) { exec.problemas.push({ projeto: p.nome, motivo: 'Quadro do link não encontrado, arquivado ou sem acesso para quem autorizou o app', url: urlQ }); continue; }
      // Quadros com Desativado, Teste ou Old no nome ficam fora; os desativados pela tela também (aparecem na lista para reativar).
      if (temPalavraFora(e.nome, cfg.palavrasFora) || temPalavraFora(p.nome, cfg.palavrasFora)) { exec.quadrosLista!.push({ id: e.id, nome: e.nome, situacao: 'fora' }); continue; }
      if (desat.has(e.id)) { exec.quadrosLista!.push({ id: e.id, nome: e.nome, situacao: 'desativado' }); continue; }
      exec.quadrosLista!.push({ id: e.id, nome: e.nome, situacao: 'analisado' });
      if (!e.grupos.length) { exec.problemas.push({ projeto: p.nome, motivo: 'Quadro sem grupo de medição', url: urlQ }); continue; }
      if (!e.prazo || !e.status) { exec.problemas.push({ projeto: p.nome, motivo: `Coluna ${!e.prazo ? '"Prazo de Medição"' : '"Status Medição"'} não encontrada`, url: urlQ }); continue; }
      exec.resumo.quadros++;

      const gerentes: { id: string; tipo: 'User'; nome: string }[] = [];
      for (const em of p.emails) {
        const u = usuarios.find((x) => x.email === em);
        if (u && !gerentes.some((x) => x.id === u.id)) gerentes.push({ id: u.id, tipo: 'User', nome: u.name });
      }
      const porEmail = gerentes.length > 0;
      for (const g of p.gerentes) {
        const u = acharUsuario(g, usuarios);
        if (u && u !== 'ambiguo') { if (!gerentes.some((x) => x.id === u.id)) gerentes.push({ id: u.id, tipo: 'User', nome: u.name }); }
        else if (porEmail && p.gerentes.length <= gerentes.length) continue;
        else exec.problemas.push({ projeto: p.nome, motivo: `Gerente "${g}" ${u === 'ambiguo' ? 'bate com mais de um usuário' : 'não encontrado entre os usuários da monday'}` });
      }

      let meds: Medicao[];
      try { meds = await lerMedicoes(e); } catch (err) { exec.problemas.push({ projeto: p.nome, motivo: `Erro ao ler medições: ${(err as Error).message}`, url: urlQ }); continue; }
      for (const m of meds) {
        exec.resumo.medicoes++;
        if (/^(conclu|cancel)/.test(norm(m.status))) continue;
        // Parado ou Despriorizado: não gera comentário; fica numa lista à parte.
        if (SUSPENSA.test(norm(m.status))) { exec.suspensas!.push({ projeto: p.nome, quadroId: p.quadroId, item: m.name, url: m.url, indicador: m.indicador, status: m.status, prazo: m.prazo }); continue; }
        if (m.valor) {
          // Valor preenchido sem status de conclusão: avisa e repete a cada N dias úteis.
          const ult = await enviados.find({ itemId: m.id, tipo: 'valor' }).sort({ data: -1 }).limit(1).next();
          if (!ult || diasUteisEntre(ult.data, hoje) >= cfg.reforcoDias) cands.push({ p: p.nome, quadroId: p.quadroId, m, e, gerentes, tipo: 'valor' });
        } else if (!m.prazo) {
          const ult = await enviados.find({ itemId: m.id, tipo: 'branco' }).sort({ data: -1 }).limit(1).next();
          if (!ult || diff(hoje, ult.data) >= cfg.brancoDias) cands.push({ p: p.nome, quadroId: p.quadroId, m, e, gerentes, tipo: 'branco' });
        } else if (m.prazo === hoje) cands.push({ p: p.nome, quadroId: p.quadroId, m, e, gerentes, tipo: 'dia' });
        else if (m.prazo > hoje) { if (diaUtilAnterior(m.prazo) === hoje) cands.push({ p: p.nome, quadroId: p.quadroId, m, e, gerentes, tipo: 'vespera' }); }
        else if (diasUteisEntre(m.prazo, hoje) === 1) cands.push({ p: p.nome, quadroId: p.quadroId, m, e, gerentes, tipo: 'atraso', etapa: 'primeiro' });
        else {
          // Reforço: a cada N dias úteis desde o último comentário, ou desde a última resposta ou mudança no item.
          const ultimo = await enviados.find({ itemId: m.id, tipo: { $in: ['vespera', 'dia', 'atraso'] } as any }).sort({ em: -1 }).limit(1).next();
          cands.push({ p: p.nome, quadroId: p.quadroId, m, e, gerentes, tipo: 'atraso', etapa: 'reforco', ultimo });
        }
      }
    }

    // Respostas e atualizações de outras pessoas no item. Lê os itens que já receberam aviso no ciclo atual (mesmo prazo).
    const ids = [...new Set(cands.map((c) => c.m.id))];
    const historicoEnv = ids.length ? await enviados.find({ itemId: { $in: ids } }, { projection: { itemId: 1, prazo: 1, em: 1, updateId: 1 } }).toArray() : [];
    const nossos = new Set(historicoEnv.map((x) => String(x.updateId ?? '')).filter(Boolean));
    const inicioCiclo = new Map<string, string>(); // itemId|prazo -> primeiro aviso enviado nesse prazo
    for (const x of historicoEnv) {
      const k = `${x.itemId}|${x.prazo ?? ''}`;
      if (!inicioCiclo.has(k) || x.em < inicioCiclo.get(k)!) inicioCiclo.set(k, x.em);
    }
    const checar = cands.filter((c) => (c.etapa === 'reforco' && c.ultimo) || inicioCiclo.has(`${c.m.id}|${c.m.prazo ?? ''}`));
    const atividade = new Map<string, string>();
    const falas = new Map<string, { em: string; autor: string; texto: string }[]>();
    const lote0 = [...new Set(checar.map((c) => c.m.id))];
    for (let i = 0; i < lote0.length; i += 50) {
      const lote = lote0.slice(i, i + 50);
      const d = await gql<any>(`query ($ids: [ID!]) { items(ids: $ids, limit: 50) { id updates(limit: 15) { id created_at creator_id creator { name } text_body replies { created_at creator_id creator { name } text_body } } } }`, { ids: lote });
      // Comentários postados pela própria cobrança (no nome do Admin ou do gestor) não contam como resposta.
      for (const it of d?.items ?? []) {
        let max = '';
        const lista: { em: string; autor: string; texto: string }[] = [];
        for (const u of it.updates ?? []) {
          if (String(u.creator_id) !== eu && !nossos.has(String(u.id))) {
            if (u.created_at > max) max = u.created_at;
            lista.push({ em: u.created_at, autor: u.creator?.name ?? '', texto: String(u.text_body ?? '') });
          }
          for (const r of u.replies ?? []) if (String(r.creator_id) !== eu) {
            if (r.created_at > max) max = r.created_at;
            lista.push({ em: r.created_at, autor: r.creator?.name ?? '', texto: String(r.text_body ?? '') });
          }
        }
        if (max) atividade.set(String(it.id), max);
        falas.set(String(it.id), lista);
      }
    }

    for (const c of cands) {
      const { m, e, gerentes, tipo } = c;
      // Justificativa respondida depois de um aviso deste prazo: para de cobrar até o prazo mudar. "Ok" e confirmações não contam.
      const ini = inicioCiclo.get(`${m.id}|${m.prazo ?? ''}`);
      const just = ini ? (falas.get(m.id) ?? []).find((f) => f.em > ini && ehJustificativa(f.texto)) : undefined;
      if (just) {
        exec.resumo.pausados = (exec.resumo.pausados ?? 0) + 1;
        exec.problemas.push({ projeto: c.p, motivo: `Cobrança pausada em "${m.name}": ${just.autor || 'alguém'} justificou em ${br(just.em.slice(0, 10))} ("${just.texto.trim().slice(0, 140)}"). Volta a cobrar se o prazo mudar.`, url: m.url });
        continue;
      }
      // Respondeu (até um "ok") depois da véspera: não cobra de novo no dia do prazo. O 1º dia de atraso continua saindo.
      if (tipo === 'dia' && ini && (falas.get(m.id) ?? []).some((f) => f.em > ini)) continue;
      if (c.etapa === 'reforco' && c.ultimo) {
        const u = c.ultimo;
        let base: string = u.data;
        const at = atividade.get(m.id);
        if (at && at > u.em) base = new Date(Date.parse(at) - 3 * 3600000).toISOString().slice(0, 10);
        if (u.prazo && u.prazo !== m.prazo) base = u.data; // prazo mudou: conta do último aviso
        if (u.status !== undefined && u.status !== m.status) {
          if (!u.mudouEm) await enviados.updateOne({ _id: u._id }, { $set: { mudouEm: hoje } });
          if ((u.mudouEm ?? hoje) > base) base = u.mudouEm ?? hoje;
        }
        if (diasUteisEntre(base, hoje) < cfg.reforcoDias) continue;
      }
      const chave = tipo === 'branco' || tipo === 'atraso' || tipo === 'valor' ? `${m.id}:${tipo}:${hoje}` : `${m.id}:${tipo}:${m.prazo}`;
      if (avisados.has(chave)) continue;
      avisados.add(chave);

      const pessoas: { id: string; tipo: 'User' | 'Team'; nome: string }[] = [];
      for (const r of m.pessoas) pessoas.push({ ...r, nome: r.tipo === 'User' ? porId.get(r.id)?.name ?? 'responsável' : 'equipe' });
      for (const g of gerentes) if (!pessoas.some((x) => x.tipo === 'User' && x.id === g.id)) pessoas.push(g);
      if (!m.pessoas.length) exec.problemas.push({ projeto: c.p, motivo: `Medição "${m.name}" sem Responsável`, url: m.url });

      const html = corpo(tipo, m.indicador, m.prazo, hoje, pessoas);
      const aviso: Aviso = {
        chave, tipo, etapa: c.etapa, status: m.status, projeto: c.p, quadroId: c.quadroId, itemId: m.id, item: m.name, url: m.url, indicador: m.indicador,
        prazo: m.prazo, diasAtraso: m.prazo && m.prazo < hoje ? diff(hoje, m.prazo) : 0,
        pessoas: pessoas.map((x) => x.nome), texto: textoPlano(html), situacao: 'previa',
        html, mencoes: pessoas.map((x) => ({ id: x.id, type: x.tipo })), statusCol: e.status!, hoje,
      };
      if (gest) {
        const g = gest.porCodigo.get(codigoDe(c.p));
        if (g) { aviso.gestor = { id: g.id, nome: g.nome }; if (cfg.postador === 'gestor') { aviso.autor = { id: g.id, nome: g.nome, proprio: autorizados.has(g.id) }; if (aviso.autor.proprio) aviso.texto = textoPlano(semAssinatura(aviso.html)); } }
        else if (cfg.postador === 'gestor' && !semGestor.has(c.p) && semGestor.add(c.p)) exec.problemas.push({ projeto: c.p, motivo: 'Projeto sem Gestor (Manual) no Quadro de Encaminhamentos (comentário sai pelo Admin)', url: `${CONTA}/boards/${ENCAMINHAMENTOS}` });
      }
      exec.resumo.avisos[tipo]++;

      if (modo === 'ativo' && origem === 'agendamento') {
        if (await enviados.findOne({ _id: chave })) { aviso.situacao = 'ja_enviado'; }
        else {
          try {
            const updateId = await postar(aviso);
            await enviados.insertOne({ _id: chave, itemId: m.id, tipo, data: hoje, em: new Date().toISOString(), updateId, prazo: m.prazo, status: m.status });
            aviso.situacao = 'enviado';
            exec.resumo.enviados++;
          } catch (err) {
            aviso.situacao = 'erro'; aviso.erro = (err as Error).message;
            exec.resumo.erros++;
          }
        }
      }
      exec.avisos.push(aviso);
    }
  }

  const col = await execCol();
  await col.insertOne(exec);
  const antigas = await col.find({}, { projection: { _id: 1 } }).sort({ em: -1 }).skip(30).toArray();
  if (antigas.length) await col.deleteMany({ _id: { $in: antigas.map((a) => a._id) } });
  const { avisos, problemas, ...resto } = exec;
  return { ...resto, avisos: avisos.length };
}

// ---------- edição do texto na prévia ----------
/** Troca o texto depois da saudação (que guarda as menções). Parágrafos separados por linha em branco. */
export async function editarAviso(execId: string, chave: string, corpoNovo: string) {
  const col = await execCol();
  const exec = await col.findOne({ _id: execId });
  const a = exec?.avisos.find((x) => x.chave === chave);
  if (!exec || !a) throw new Error('Comentário não encontrado. Gere uma nova prévia.');
  if (a.situacao !== 'previa' && a.situacao !== 'erro') throw new Error('Este comentário já foi enviado.');
  if (!a.html) throw new Error('Esta prévia foi gerada pela versão anterior do app. Gere uma nova prévia.');
  const fim = a.html.indexOf('</p>') + 4;
  const paras = corpoNovo.replace(/\r/g, '').trim().split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean);
  if (!paras.length) throw new Error('O comentário não pode ficar vazio.');
  a.html = a.html.slice(0, fim) + paras.map((x) => `<p>${esc(x).replace(/\n/g, '<br>')}</p>`).join('');
  a.texto = textoPlano(a.html);
  (a as any).editado = true;
  await col.updateOne({ _id: execId }, { $set: { avisos: exec.avisos } });
  return { texto: a.texto };
}

// ---------- envio confirmado pela tela ----------
async function postar(a: Aviso): Promise<string> {
  // Postador = gestor: usa a autorização pessoal dele; sem ela, sai pelo token da cobrança (Admin).
  // A autorização é conferida na hora do envio (o gestor pode ter autorizado depois da prévia).
  const tk = a.autor ? (await tokenGestor(a.autor.id)) ?? undefined : undefined;
  if (a.autor) a.autor.proprio = !!tk;
  const r = await gqlBase<any>(
    // As menções ficam só no corpo (a saudação já notifica); mentions_list duplicaria a notificação.
    `mutation ($i: ID!, $b: String!) { create_update(item_id: $i, body: $b) { id } }`,
    { i: a.itemId, b: tk ? semAssinatura(a.html) : a.html },
    tk ?? TK,
  );
  return String(r?.create_update?.id ?? '');
}

/** Envia os avisos escolhidos na prévia de hoje. Confere o status de novo antes de comentar. */
export async function enviarSelecionados(execId: string, chaves: string[]) {
  const auth = await tokenCobranca();
  if (!auth.token) throw new Error('App sem autorização para comentar.');
  TK = auth.token;
  const col = await execCol();
  const exec = await col.findOne({ _id: execId });
  if (!exec) throw new Error('Prévia não encontrada. Gere uma nova prévia.');
  if (exec.hoje !== hojeBrasilia()) throw new Error('Esta prévia é de outro dia. Gere uma nova prévia antes de enviar.');
  const quero = new Set(chaves);
  const desat = new Set((await lerConfig()).desativados);
  const alvo = exec.avisos.filter((a) => quero.has(a.chave) && !desat.has(a.quadroId) && (a.situacao === 'previa' || a.situacao === 'erro'));
  if (alvo.some((a) => !a.html || !a.statusCol)) throw new Error('Esta prévia foi gerada pela versão anterior do app. Gere uma nova prévia antes de enviar.');

  // Status atual dos itens (alguém pode ter concluído depois da prévia).
  const atual = new Map<string, string>();
  const ids = [...new Set(alvo.map((a) => a.itemId))];
  const cols = [...new Set(alvo.map((a) => a.statusCol))];
  for (let i = 0; i < ids.length; i += 100) {
    const d = await gql<any>(`query ($ids: [ID!], $c: [String!]) { items(ids: $ids, limit: 100) { id column_values(ids: $c) { id text } } }`, { ids: ids.slice(i, i + 100), c: cols });
    for (const it of d?.items ?? []) atual.set(String(it.id), (it.column_values ?? []).map((c: any) => c.text ?? '').join(' '));
  }

  const enviados = await enviadosCol();
  let ok = 0, erros = 0, pulados = 0;
  for (const a of alvo) {
    if (/^(conclu|cancel)/.test(norm(atual.get(a.itemId) ?? '')) || SUSPENSA.test(norm(atual.get(a.itemId) ?? ''))) { a.situacao = 'resolvido'; pulados++; continue; }
    if (await enviados.findOne({ _id: a.chave })) { a.situacao = 'ja_enviado'; pulados++; continue; }
    try {
      const updateId = await postar(a);
      await enviados.insertOne({ _id: a.chave, itemId: a.itemId, tipo: a.tipo, data: exec.hoje, em: new Date().toISOString(), updateId, prazo: a.prazo, status: atual.get(a.itemId) ?? a.status });
      a.situacao = 'enviado'; delete a.erro; ok++;
    } catch (err) {
      a.situacao = 'erro'; a.erro = (err as Error).message; erros++;
    }
  }
  exec.resumo.enviados = exec.avisos.filter((a) => a.situacao === 'enviado').length;
  exec.resumo.erros = exec.avisos.filter((a) => a.situacao === 'erro').length;
  await col.updateOne({ _id: execId }, { $set: { avisos: exec.avisos, resumo: exec.resumo } });
  return { enviados: ok, erros, pulados };
}
