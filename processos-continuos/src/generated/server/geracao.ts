// Lógica de geração mensal dos processos contínuos do 01.01 Mapa de Atividades.
import { gql } from '../../../server/monday';
import { mongo } from '../../../server/mongo';

export const BOARD = 18410386296;
export const GRUPO_MODELOS = 'group_mm9pbsz7';
export const GRUPO_DESTINO = 'group_mky7j38t';

const COLS_PAI = ['person', 'color_mm2t442h', 'color_mky7s72t', 'dropdown_mm9phfey', 'multiple_person_mm7fqbph', 'multiple_person_mm7fe9hw'];
const COL_CRONO_PAI = 'timerange_mky7r5pd';
const COL_STATUS_PAI = 'color_mky76wje';
export const SUB_BOARD = 18410386304;
export const SUB_PESSOA = 'multiple_person_mky775cp';
export const SUB_INICIO = 'numeric_mm9p7tk8';
export const SUB_DURACAO = 'numeric_mm9pkz1m';
const SUB_CRONO = 'timerange_mky7s3rd';
export const SUB_STATUS = 'color_mky7cx4b';
const SUB_DIMENSAO = 'dropdown_mm7g465d';

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

// ---------- calendário ----------
const iso = (d: Date) => d.toISOString().slice(0, 10);
const dia = (a: number, m: number, d: number) => new Date(Date.UTC(a, m, d));

function pascoa(a: number): Date {
  const b = a % 19, c = Math.floor(a / 100), d = a % 100, e = Math.floor(c / 4), f = c % 4;
  const g = Math.floor((c + 8) / 25), h = Math.floor((c - g + 1) / 3);
  const i = (19 * b + c - e - h + 15) % 30, k = Math.floor(d / 4), l = d % 4;
  const m = (32 + 2 * f + 2 * k - i - l) % 7, n = Math.floor((b + 11 * i + 22 * m) / 451);
  const mes = Math.floor((i + m - 7 * n + 114) / 31), d2 = ((i + m - 7 * n + 114) % 31) + 1;
  return dia(a, mes - 1, d2);
}

/** Feriados nacionais (inclui Carnaval e Corpus Christi, que são ponto facultativo na FGV). */
function feriados(a: number): Set<string> {
  const s = new Set(['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25'].map((x) => `${a}-${x}`));
  const p = pascoa(a).getTime();
  for (const off of [-48, -47, -2, 60]) s.add(iso(new Date(p + off * 86400000)));
  return s;
}

function ehDiaUtil(d: Date): boolean {
  const w = d.getUTCDay();
  return w !== 0 && w !== 6 && !feriados(d.getUTCFullYear()).has(iso(d));
}

/** Dias úteis a partir do 1º dia útil do mês (inclui os meses seguintes, para ações que passam do fim do mês). */
function diasUteisDesde(ano: number, mes: number, quantos: number): string[] {
  const out: string[] = [];
  for (let d = dia(ano, mes, 1); out.length < quantos; d = new Date(d.getTime() + 86400000)) if (ehDiaUtil(d)) out.push(iso(d));
  return out;
}

export function primeiroDiaUtil(ano: number, mes: number): string {
  return diasUteisDesde(ano, mes, 1)[0];
}

export function hojeBrasilia(): string {
  return new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10);
}

export function rotuloMes(mes: string): string {
  const [a, m] = mes.split('-').map(Number);
  return `${MESES[m - 1]}-${String(a).slice(2)}`;
}

// ---------- modelos ----------
interface Cv { id: string; value: string | null; text: string | null }
interface ItemApi { id: string; name: string; column_values: Cv[]; subitems?: ItemApi[] }

export interface SubModelo { id: string; nome: string; pessoa: unknown; dimensao: unknown; inicio: number | null; duracao: number | null }
export interface Modelo { id: string; nome: string; valores: Record<string, unknown>; responsavel: string; subitens: SubModelo[] }

const json = (v: string | null) => { try { return v ? JSON.parse(v) : null; } catch { return null; } };
const num = (c?: Cv) => { const n = Number(c?.text); return c?.text && Number.isFinite(n) && n > 0 ? Math.round(n) : null; };

/** Converte o value lido da API no formato aceito na gravação. */
function valorGravavel(v: any): unknown {
  if (!v) return null;
  if (Array.isArray(v.personsAndTeams)) return v.personsAndTeams.length ? { personsAndTeams: v.personsAndTeams.map((p: any) => ({ id: Number(p.id), kind: p.kind })) } : null;
  if (typeof v.index === 'number') return { index: v.index };
  if (Array.isArray(v.ids)) return v.ids.length ? { ids: v.ids.map(Number) } : null;
  return null;
}

export async function lerModelos(): Promise<Modelo[]> {
  const q = `query ($b: [ID!], $g: [String], $cp: [String!], $cs: [String!]) {
    boards(ids: $b) { groups(ids: $g) { items_page(limit: 100) { items {
      id name column_values(ids: $cp) { id value text }
      subitems { id name column_values(ids: $cs) { id value text } }
    } } } } }`;
  const d = await gql<any>(q, { b: [BOARD], g: [GRUPO_MODELOS], cp: COLS_PAI, cs: [SUB_PESSOA, SUB_INICIO, SUB_DURACAO, SUB_DIMENSAO] });
  const itens: ItemApi[] = d?.boards?.[0]?.groups?.[0]?.items_page?.items ?? [];
  return itens.map((it) => {
    const cv = Object.fromEntries(it.column_values.map((c) => [c.id, c]));
    const valores: Record<string, unknown> = {};
    for (const id of COLS_PAI) { const g = valorGravavel(json(cv[id]?.value ?? null)); if (g) valores[id] = g; }
    const subitens = (it.subitems ?? []).map((s) => {
      const sc = Object.fromEntries(s.column_values.map((c) => [c.id, c]));
      return {
        id: String(s.id),
        nome: s.name,
        pessoa: valorGravavel(json(sc[SUB_PESSOA]?.value ?? null)),
        dimensao: valorGravavel(json(sc[SUB_DIMENSAO]?.value ?? null)),
        inicio: num(sc[SUB_INICIO]),
        duracao: num(sc[SUB_DURACAO]),
      };
    });
    subitens.sort((a, b) => (a.inicio ?? 999) - (b.inicio ?? 999) || (a.duracao ?? 0) - (b.duracao ?? 0));
    return { id: it.id, nome: it.name.replace(/^\s*\[MODELO\]\s*/i, '').trim(), valores, responsavel: cv.person?.text ?? '', subitens };
  });
}

// ---------- plano do mês ----------
export interface SubPlano { id: string; nome: string; inicio: number | null; duracao: number | null; de: string | null; ate: string | null; pessoas: number[] }
export interface Plano { modeloId: string; nome: string; responsavel: string; de: string | null; ate: string | null; subitens: SubPlano[]; semData: number; existente: { id: string; url: string } | null }

async function procurarExistente(nome: string): Promise<{ id: string; url: string } | null> {
  const d = await gql<any>(
    `query ($b: [ID!], $t: CompareValue!) { boards(ids: $b) { items_page(limit: 5, query_params: { rules: [{ column_id: "name", compare_value: $t, operator: contains_text }] }) { items { id name url } } } }`,
    { b: [BOARD], t: nome },
  );
  const it = (d?.boards?.[0]?.items_page?.items ?? []).find((x: any) => String(x.name).trim() === nome);
  return it ? { id: String(it.id), url: String(it.url) } : null;
}

export async function planejar(mes: string, modelos?: Modelo[]): Promise<{ mes: string; rotulo: string; inicio: string; uteis: string[]; planos: Plano[] }> {
  const [ano, m] = mes.split('-').map(Number);
  const lista = modelos ?? (await lerModelos());
  const uteis = diasUteisDesde(ano, m - 1, 60);
  const rotulo = rotuloMes(mes);
  // {mes} e {proximo} no nome da etapa viram o nome do mês gerado e do seguinte
  const nomeEtapa = (n: string) => n.replace(/\{m[eê]s\}/gi, MESES[m - 1]).replace(/\{pr[oó]ximo\}/gi, MESES[m % 12]);
  const planos: Plano[] = [];
  for (const mod of lista) {
    const subitens = mod.subitens.map((s) => {
      const pessoas = ((s.pessoa as any)?.personsAndTeams ?? []).filter((p: any) => p.kind === 'person').map((p: any) => Number(p.id));
      const base = { id: s.id, nome: nomeEtapa(s.nome), inicio: s.inicio, duracao: s.duracao, pessoas };
      if (!s.inicio || !s.duracao) return { ...base, de: null, ate: null };
      return { ...base, de: uteis[s.inicio - 1], ate: uteis[s.inicio + s.duracao - 2] };
    });
    const datas = subitens.filter((s) => s.de).flatMap((s) => [s.de!, s.ate!]).sort();
    const nome = `${mod.nome} [${rotulo}]`;
    planos.push({
      modeloId: mod.id, nome, responsavel: mod.responsavel,
      de: datas[0] ?? null, ate: datas[datas.length - 1] ?? null,
      subitens, semData: subitens.filter((s) => !s.de).length,
      existente: await procurarExistente(nome),
    });
  }
  return { mes, rotulo, inicio: uteis[0], uteis, planos };
}

// ---------- gravação ----------
export interface Resultado { mes: string; criados: { nome: string; id: string }[]; pulados: { nome: string; motivo: string }[]; incompleto?: boolean }
/** Andamento de cada atividade gerada, para retomar de onde parou se a geração for interrompida. */
interface Andamento { _id: string; pai: string; completo: boolean; em: number }

async function nomesSubitens(pai: string): Promise<string[]> {
  const d = await gql<any>(`query ($i: [ID!]) { items(ids: $i) { subitems { name } } }`, { i: [pai] });
  return (d?.items?.[0]?.subitems ?? []).map((x: any) => String(x.name));
}

/** Com limiteMs, para antes do corte de cerca de 1 minuto por requisição e devolve incompleto: true; a tela chama de novo até terminar. */
export async function gerar(mes: string, origem: string, limiteMs = Infinity): Promise<Resultado> {
  const fim = Date.now() + limiteMs;
  const modelos = await lerModelos();
  const { planos } = await planejar(mes, modelos);
  const andamento = (await mongo()).collection<Andamento>('geracoes');
  const res: Resultado = { mes, criados: [], pulados: [] };
  fora: for (const plano of planos) {
    const chave = `${mes}:${plano.modeloId}`;
    let pai: string;
    let feitos: string[] = [];
    if (plano.existente) {
      const reg = await andamento.findOne({ _id: chave });
      const nosso = reg?.pai === plano.existente.id;
      if (!nosso || reg!.completo) {
        // o que terminou há pouco é desta mesma geração, não conta como "já existia"
        if (!nosso || Date.now() - reg!.em > 5 * 60_000) res.pulados.push({ nome: plano.nome, motivo: 'já existe' });
        continue;
      }
      pai = plano.existente.id;
      feitos = await nomesSubitens(pai);
    } else {
      if (Date.now() >= fim) { res.incompleto = true; break; }
      const mod = modelos.find((x) => x.id === plano.modeloId)!;
      const valores: Record<string, unknown> = { ...mod.valores, [COL_STATUS_PAI]: { label: 'A iniciar' } };
      if (plano.de && plano.ate) valores[COL_CRONO_PAI] = { from: plano.de, to: plano.ate };
      const c = await gql<any>(
        `mutation ($b: ID!, $g: String!, $n: String!, $v: JSON!) { create_item(board_id: $b, group_id: $g, item_name: $n, column_values: $v) { id } }`,
        { b: BOARD, g: GRUPO_DESTINO, n: plano.nome, v: JSON.stringify(valores) },
      );
      pai = String(c.create_item.id);
      await andamento.replaceOne({ _id: chave }, { pai, completo: false, em: Date.now() }, { upsert: true });
    }
    const mod = modelos.find((x) => x.id === plano.modeloId)!;
    for (let i = 0; i < mod.subitens.length; i++) {
      const s = mod.subitens[i], sp = plano.subitens[i];
      const ja = feitos.indexOf(sp.nome);
      if (ja >= 0) { feitos.splice(ja, 1); continue; }
      if (Date.now() >= fim) { res.incompleto = true; break fora; }
      const sv: Record<string, unknown> = { [SUB_STATUS]: { label: 'A iniciar' } };
      if (s.pessoa) sv[SUB_PESSOA] = s.pessoa;
      if (s.dimensao) sv[SUB_DIMENSAO] = s.dimensao;
      if (sp.de && sp.ate) sv[SUB_CRONO] = { from: sp.de, to: sp.ate };
      await gql(
        `mutation ($p: ID!, $n: String!, $v: JSON!) { create_subitem(parent_item_id: $p, item_name: $n, column_values: $v) { id } }`,
        { p: pai, n: sp.nome, v: JSON.stringify(sv) },
      );
    }
    await andamento.updateOne({ _id: chave }, { $set: { completo: true, em: Date.now() } });
    res.criados.push({ nome: plano.nome, id: pai });
  }
  if (res.criados.length || !res.incompleto) {
    await (await mongo()).collection('execucoes').insertOne({ em: new Date().toISOString(), origem, ...res } as any).catch(() => null);
  }
  return res;
}

/** Chamada pelo agendador todo dia útil do início do mês; só gera no 1º dia útil. */
export async function rotinaMensal() {
  const hoje = hojeBrasilia();
  const [a, m] = hoje.split('-').map(Number);
  if (hoje !== primeiroDiaUtil(a, m - 1)) return { pulado: true, hoje, primeiroDiaUtil: primeiroDiaUtil(a, m - 1) };
  return gerar(hoje.slice(0, 7), 'agendamento');
}

export async function ultimasExecucoes() {
  const docs = await (await mongo()).collection('execucoes').find({}).sort({ em: -1 }).limit(10).toArray();
  return docs.map(({ _id, ...r }) => r);
}
