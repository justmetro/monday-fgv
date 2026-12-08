// Mapa estratégico dos eixos (catálogo do Motor de Indicadores da Coordenação de Monitoramento):
// quadros Base de Indicadores (18443226845) e Regras do Motor de Indicadores (18443226847).
// É a referência principal da etapa de Indicadores; sem acesso aos quadros, o Hub volta ao cardápio antigo.
import { gql as gqlBase } from '../../../server/monday';
import { tokenOAuth } from '../../../server/oauth';

// Os quadros ficam num workspace fechado: lê com a autorização do app (admin); sem ela, com o token de quem gera.
let TK: string | undefined;
const gql = <T = any>(q: string, v: Record<string, unknown> = {}) => gqlBase<T>(q, v, TK);

const BASE = '18443226845';
const REGRAS = '18443226847';
let cache: { at: number; texto: string; total: number } | null = null;

async function itens(board: string) {
  const campos = 'cursor items { name group { title } column_values { id text } }';
  const out: any[] = [];
  let page = (await gql<any>(`query { boards(ids: [${board}]) { items_page(limit: 500) { ${campos} } } }`))?.boards?.[0]?.items_page;
  out.push(...(page?.items ?? []));
  while (page?.cursor) {
    page = (await gql<any>(`query ($c: String!) { next_items_page(limit: 500, cursor: $c) { ${campos} } }`, { c: page.cursor }))?.next_items_page;
    out.push(...(page?.items ?? []));
  }
  return out.map((it) => ({ nome: String(it.name), grupo: String(it.group?.title ?? ''), v: Object.fromEntries((it.column_values ?? []).map((c: any) => [c.id, String(c.text ?? '').trim()])) as Record<string, string> }));
}

/** Texto do mapa para o prompt (cache de 1 h). Vazio se os quadros não puderem ser lidos. */
export async function mapaIndicadores(): Promise<{ texto: string; total: number }> {
  if (cache && Date.now() - cache.at < 60 * 60_000) return cache;
  TK = (await tokenOAuth().catch(() => null)) ?? undefined;
  const [base, regras] = await Promise.all([itens(BASE), itens(REGRAS)]);
  const ativos = base.filter((b) => b.v.ativo !== 'Não').sort((a, b) => Number(a.v.ordem || 0) - Number(b.v.ordem || 0));
  const eixos = regras.filter((r) => /^eixo/i.test(r.grupo) && r.v.ativo !== 'Não');
  const objs = regras.filter((r) => /^objetivo/i.test(r.grupo) && r.v.ativo !== 'Não').sort((a, b) => Number(a.v.ordem || 0) - Number(b.v.ordem || 0));
  const par = Object.fromEntries(regras.filter((r) => /^par/i.test(r.grupo)).map((r) => [r.nome.toLowerCase(), Number(r.v.valor)]));
  const l: string[] = [];
  for (const e of eixos) {
    const sig = e.v.codigo || e.v.eixo;
    l.push(`\n## EIXO ${sig} - ${e.nome}${e.v.texto ? `\nObjetivo geral: ${e.v.texto}` : ''}`);
    for (const o of objs.filter((x) => x.v.eixo === sig)) {
      l.push(`\n### ${o.v.codigo} | ${o.nome}${o.v.tipologia ? ` | tipologia ${o.v.tipologia}` : ''}\nTexto: ${o.v.texto}${o.v.modelo ? `\nModelo editável: ${o.v.modelo}` : ''}`);
      for (const i of ativos.filter((x) => x.v.objetivo === o.v.codigo)) {
        const meta = i.v.meta || i.v.meta_texto || 'a definir';
        const kr = i.v.bloco === 'KR';
        l.push(`${kr ? '- ' : '    - '}${i.v.codigo} [${kr ? 'KR' : 'KPI'}] ${i.nome} | meta padrão ${meta} | ${i.v.unidade || 'Porcentagem'} | ${i.v.polaridade || 'Quanto mais, melhor'} | modalidade ${i.v.modalidade || 'Ambos'}${i.v.coleta ? ` | coleta ${i.v.coleta}` : ''}${i.v.formula ? ` | fórmula: ${i.v.formula}` : ''}`);
      }
    }
  }
  const maxKpi = par['máximo de kpis por kr'] || 3, maxObj = par['máximo de objetivos por projeto'] || 3;
  const texto = l.length
    ? `MAPA ESTRATÉGICO DOS EIXOS (catálogo oficial de indicadores da Coordenação de Monitoramento; até ${maxObj} objetivos por projeto e até ${maxKpi} KPIs por KR):${l.join('\n')}`
    : '';
  cache = { at: Date.now(), texto, total: ativos.length };
  return cache;
}
