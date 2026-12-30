// Fim do TAP por pessoa: Data de Saída no grupo "Equipe" de cada quadro [PLAN] do workspace
// Coordenação de Planejamento de Projetos. A pessoa é encontrada pelo nome (sem acento/caixa).
// Sem Data de Saída na linha da pessoa, vale a data de fim do projeto no 02.01 (último produto
// previsto; sem ele, o fim da vigência contratual), casada pelo código do projeto (ex.: 2026/050).
// Nunca lança erro: se não conseguir ler, devolve { ok: false } e a tela mostra o aviso.
import { api } from '@api/BoardSDK';
import { normKey } from '@generated/lib/normalize';

const WORKSPACE = 13402503;
const SAIDA = 'date_mm5h8qx4';
const ENTRADA = 'date_mm5h3yyr';
const isPlan = (n) => /^\s*\[PLAN\]/i.test(n ?? '');
const day = (s) => (s ? new Date(`${s}T00:00:00Z`) : null);
const QUADRO_0201 = 18412010674;
const ULTIMO_PRODUTO = 'date_mm5g69fd';
const VIGENCIA = 'timerange_mm6vw3pb';
const codigoOf = (n) => (String(n ?? '').match(/\d{4}\/\d{3}/) ?? [null])[0];

// Código do projeto → data de fim no 02.01. Nunca lança erro: sem leitura, devolve mapa vazio.
async function fetchFimProjetos() {
  const out = new Map();
  try {
    let cursor = null;
    do {
      const fields = `cursor items { name column_values(ids: ["${ULTIMO_PRODUTO}", "${VIGENCIA}"]) { id text } }`;
      const page = cursor
        ? (await api(`query ($c: String!) { next_items_page(cursor: $c, limit: 500) { ${fields} } }`, { c: cursor })).next_items_page
        : (await api(`query ($b: [ID!]) { boards(ids: $b) { items_page(limit: 500) { ${fields} } } }`, { b: [QUADRO_0201] })).boards?.[0]?.items_page;
      (page?.items ?? []).forEach((it) => {
        const cod = codigoOf(it.name);
        if (!cod) return;
        const v = Object.fromEntries((it.column_values ?? []).map((c) => [c.id, c.text]));
        const fimVig = (String(v[VIGENCIA] ?? '').match(/(\d{4}-\d{2}-\d{2})\s*$/) ?? [null, null])[1];
        const fim = day(v[ULTIMO_PRODUTO] || fimVig);
        if (!fim) return;
        const cur = out.get(cod);
        if (!cur || fim > cur) out.set(cod, fim);
      });
      cursor = page?.cursor ?? null;
    } while (cursor);
  } catch (e) {
    console.error('[tap] não foi possível ler as datas de fim do 02.01', e);
  }
  return out;
}

async function readBoard(b, fimProjetos) {
  const fimProjeto = fimProjetos.get(codigoOf(b.name)) ?? null;
  const g = (b.groups ?? []).find((x) => normKey(x.title) === 'equipe');
  if (!g) return [];
  const out = [];
  let cursor = null;
  do {
    const fields = `cursor items { name column_values(ids: ["${SAIDA}", "${ENTRADA}"]) { id text } }`;
    const page = cursor
      ? (await api(`query ($c: String!) { next_items_page(cursor: $c, limit: 500) { ${fields} } }`, { c: cursor })).next_items_page
      : (await api(`query ($b: [ID!], $g: String!) { boards(ids: $b) { groups(ids: [$g]) { items_page(limit: 500) { ${fields} } } } }`, { b: [b.id], g: g.id })).boards?.[0]?.groups?.[0]?.items_page;
    (page?.items ?? []).forEach((it) => {
      const v = Object.fromEntries((it.column_values ?? []).map((c) => [c.id, c.text]));
      const propria = day(v[SAIDA]);
      out.push({ nome: it.name, saida: propria ?? fimProjeto, fonte: propria ? 'pessoa' : fimProjeto ? 'projeto' : null, entrada: day(v[ENTRADA]), projeto: b.name });
    });
    cursor = page?.cursor ?? null;
  } while (cursor);
  return out;
}

export async function fetchTap() {
  try {
    const d = await api(`query ($w: [ID!]) { boards(workspace_ids: $w, state: active, limit: 500) { id name groups { id title } } }`, { w: [WORKSPACE] });
    const plans = (d.boards ?? []).filter((b) => isPlan(b.name));
    const fimProjetos = await fetchFimProjetos();
    const rows = [];
    for (let i = 0; i < plans.length; i += 6) {
      const parts = await Promise.all(plans.slice(i, i + 6).map((b) => readBoard(b, fimProjetos).catch((e) => { console.error('[tap] falha ao ler', b.name, e); return []; })));
      parts.forEach((p) => rows.push(...p));
    }
    const byName = new Map();
    rows.forEach((r) => {
      const k = normKey(r.nome);
      if (!k) return;
      const cur = byName.get(k) ?? { fim: null, fonte: null, semFim: false, projetos: [] };
      cur.projetos.push(r.projeto);
      if (r.saida) { if (!cur.fim || r.saida > cur.fim) { cur.fim = r.saida; cur.fonte = r.fonte; } } else cur.semFim = true;
      byName.set(k, cur);
    });
    return { ok: true, byName, quadros: plans.length };
  } catch (e) {
    console.error('[tap] não foi possível ler os quadros de planejamento', e);
    return { ok: false, byName: new Map(), quadros: 0 };
  }
}
