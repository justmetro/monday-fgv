// Atualização do catálogo a partir da planilha de análise de um eixo (aba do mapa estratégico).
// Lê a aba no navegador, normaliza objetivos e indicadores (mesmas regras da carga inicial) e compara com os quadros
// Base de Indicadores e Regras: novos, alterados, que saem (viram Ativo = Não) e que voltam.
import { semelhanca } from './motorIndicadores';

export interface ObjPlan { nome: string; texto: string; modelo: string; tipologia: string; ordem: number }
export interface IndPlan { nome: string; objetivo: string; bloco: 'KR' | 'KPI'; paiIdx: number; meta: string; metaTexto: string; unidade: string; polaridade: string; modalidade: string; situacao: string; orientacoes: string; ordem: number }
export interface Plano { objetivos: ObjPlan[]; indicadores: IndPlan[]; geral: string }
export interface ItemQuadro { id: string; nome: string; grupo: string; grupoId: string; v: Record<string, string> }

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const semNumero = (s: string) => norm(s).replace(/^\d+\.\s*/, '').replace(/^objetivos?\s+(de\s+)?/, '').replace(/\(.*?\)/g, '').trim();
const PARADA = /^(cobertura|indicadores atuais que saem|legenda|fora da arvore|projeto)\b/;

export async function abasDaPlanilha(f: File): Promise<{ nome: string; linhas: string[][] }[]> {
  const ExcelJS: any = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await f.arrayBuffer());
  const out: { nome: string; linhas: string[][] }[] = [];
  wb.eachSheet((ws: any) => {
    if (ws.state && ws.state !== 'visible') return;
    const linhas: string[][] = [];
    ws.eachRow({ includeEmpty: false }, (row: any) => {
      const l: string[] = [];
      row.eachCell({ includeEmpty: true }, (c: any, col: number) => { let t = ''; try { t = String(c.text ?? ''); } catch { t = ''; } l[col - 1] = t.trim(); });
      for (let i = 0; i < l.length; i++) if (l[i] == null) l[i] = '';
      if (l.some(Boolean)) linhas.push(l);
    });
    out.push({ nome: ws.name, linhas });
  });
  return out;
}

const cabecalho = (linhas: string[][]) => linhas.findIndex((r) => /^objetivo/i.test(r[0] ?? '') && r.filter(Boolean).length > 3 && r.some((c) => /^indicador/i.test(c)) && r.some((c) => /^bloco/i.test(c)));
export const ehMapa = (linhas: string[][]) => cabecalho(linhas) >= 0;

function metaDe(m: string, nome: string): { meta: string; texto: string } {
  const t = m.trim();
  if (!t || t === '—' || t === '-') return { meta: '', texto: '' };
  const p = t.match(/^(\d+(?:[.,]\d+)?)\s*%$/);
  if (p) return { meta: String(Number(p[1].replace(',', '.'))), texto: '' };
  const n = Number(t.replace(',', '.'));
  if (!Number.isFinite(n)) return { meta: '', texto: t };
  const perc = /^(%|percentual|taxa|acur[aá]cia|plano de)/i.test(nome.trim());
  return { meta: String(perc && n <= 1 ? Math.round(n * 10000) / 100 : n), texto: '' };
}
const unidadeDe = (n: string) => (/^(nps|nota|m[eé]dia|varia[cç][aã]o|profici[eê]ncia)/i.test(n) ? 'Média' : /^(quantidade|n[ºo°] )/i.test(n) ? 'Unidade' : 'Porcentagem');
/** Nome sem "%" no início (a unidade continua Porcentagem) e com os ajustes de nomenclatura pedidos (dez/2026). */
export function nomeSemPercentual(n: string): string {
  let t = n.trim();
  if (/^%/.test(t)) t = t.replace(/^%\s*(d[aeo]s?\s+)?/i, '').replace(/^com\s/i, 'cursistas com ').replace(/^./, (c) => c.toUpperCase());
  return t.replace(/turmas previstas formadas/i, (m) => (m[0] === 'T' ? 'Turmas previstas populadas' : 'turmas previstas populadas'));
}
const menos = (n: string, m: string) => /menor (é )?melhor|risco de abandono|inferior a|tempo m[eé]dio/i.test(`${n} ${m}`);

export function lerMapa(linhas: string[][], eixo: string): Plano {
  const hi = cabecalho(linhas);
  if (hi < 0) throw new Error('Não achei o cabeçalho do mapa (linha com OBJETIVO, Indicador e Bloco).');
  const head = linhas[hi].map((h) => norm(h));
  const col = (r: string[], ...nomes: string[]) => { for (const n of nomes) { const j = head.findIndex((h) => h.startsWith(n)); if (j >= 0) return (r[j] ?? '').trim(); } return ''; };
  const textos = new Map<string, string>(); let modelo = '', geral = '';
  for (const r of linhas.slice(1, hi)) {
    for (const bloco of (r[0] ?? '').split(/\n\s*\n|\n(?=\s*\d+\.\s)/)) {
      const b = bloco.trim();
      const num = b.match(/^(\d+)\.\s*([^:[]+?)\s*(?:\[[^\]]*\])?\s*:\s*([\s\S]*)$/);
      const obj = b.match(/^(Objetivo[^:]*?)(?: do eixo)?\s*:\s*([\s\S]*)$/i);
      if (/^modelo edit/i.test(b)) modelo = b.split(':').slice(1).join(':').trim();
      else if (num) textos.set(num[1], num[3].trim());
      else if (obj) { const k = norm(obj[1]); if (k.includes('geral')) geral = obj[2].trim(); else textos.set(k, obj[2].trim()); }
      else { const up = b.match(/^([A-ZÀ-Ý][A-ZÀ-Ý ]{3,}):\s*([\s\S]*)$/); if (up) textos.set(norm(up[1]), up[2].trim()); }
    }
  }
  const objetivos: ObjPlan[] = []; const indicadores: IndPlan[] = [];
  let krAtual = -1, objKR = '';
  for (const r of linhas.slice(hi + 1)) {
    if (PARADA.test(norm(r[0] ?? ''))) break;
    const ind = col(r, 'indicador'), bloco = col(r, 'bloco');
    if (!ind || !bloco) continue;
    const ehKR = /^kr/i.test(bloco);
    let on = (r[0] ?? '').trim();
    if (!ehKR && krAtual >= 0) on = objKR;
    if (eixo === 'ALFA' && /materiais/i.test(on)) on = 'Objetivo materiais';
    if (!objetivos.some((o) => o.nome === on)) {
      const n = on.match(/^(\d+)\./);
      let texto = '';
      if (textos.has(semNumero(on))) texto = textos.get(semNumero(on))!;
      else if (n) texto = textos.get(n[1]) ?? '';
      else { const w = semNumero(on).split(' ')[0]?.slice(0, 6); for (const [k, t] of textos) if (w && k.replace('objetivo', '').includes(w)) { texto = t; break; } }
      objetivos.push({ nome: on, texto, modelo: /forma/i.test(on) && (eixo === 'FC' || eixo === 'ALFA') ? modelo : '', tipologia: col(r, 'tipologia'), ordem: objetivos.length + 1 });
    }
    let nome = ind.replace(/^KR\s*\d+\s*[·:]?\s*/i, '').trim();
    const notas: string[] = [];
    const tr = nome.match(/\s+—\s+(.*)$/);
    if (tr) { notas.push(tr[1]); nome = nome.slice(0, tr.index).trim(); }
    nome = nome.replace('25–30Percentual', '25–30%');
    const mbruta = col(r, 'meta');
    let { meta, texto } = metaDe(mbruta, nome);
    if (!meta && tr && /meta\s*([\d,]+)/.test(tr[1])) { meta = String(Number(tr[1].match(/meta\s*([\d,]+)/)![1].replace(',', '.'))); texto = ''; }
    const unidade = /^%/.test(nome) ? 'Porcentagem' : unidadeDe(nome);
    nome = nomeSemPercentual(nome);
    let modal = col(r, 'modalidade');
    const orig = col(r, 'origem', 'informacoes');
    if (!modal) modal = /modalidade ead/i.test(orig) ? 'EaD' : /modalidade presencial/i.test(orig) ? 'Presencial' : 'Ambos';
    if (!['Ambos', 'Presencial', 'EaD', 'Não se aplica'].includes(modal)) { notas.push(`Modalidade na base: ${modal}`); modal = 'Ambos'; }
    if (ehKR) { krAtual = indicadores.length; objKR = on; }
    indicadores.push({
      nome, objetivo: on, bloco: ehKR ? 'KR' : 'KPI', paiIdx: ehKR ? -1 : krAtual, meta, metaTexto: texto, unidade,
      polaridade: menos(nome, mbruta) ? 'Quanto menos, melhor' : 'Quanto mais, melhor', modalidade: modal, situacao: col(r, 'situacao').slice(0, 200),
      orientacoes: [orig, ...notas].filter(Boolean).join(' / '), ordem: indicadores.length + 1,
    });
  }
  if (!indicadores.length) throw new Error('A aba não tem indicadores reconhecíveis.');
  return { objetivos, indicadores, geral };
}

export function adivinharEixo(nomeArquivo: string, linhas: string[][]): string {
  const arq = norm(nomeArquivo).replace(/[^a-z0-9]+/g, ' ');
  const pelo = (t: string) => {
    if (/jovens e adultos|\beja\b/.test(t)) return 'EJA';
    if (/profissional e tecnol|\bept\b/.test(t)) return 'EPT';
    if (/alfabetiza/.test(t)) return 'ALFA';
    if (/gestao estrat|gestao publica|\bge gp\b|\bgegp\b/.test(t)) return 'GEGP';
    if (/formacao continuada/.test(t)) return 'FC';
    return '';
  };
  return pelo(arq) || pelo(norm(linhas[0]?.[0] ?? ''));
}
// ---------- comparação ----------
export type Mudanca =
  | { tipo: 'novo-obj'; codigo: string; o: ObjPlan }
  | { tipo: 'alt-obj'; codigo: string; id: string; o: ObjPlan; campos: string[] }
  | { tipo: 'novo'; codigo: string; i: IndPlan; objetivo: string; pai: string }
  | { tipo: 'alterado'; codigo: string; id: string; i: IndPlan; objetivo: string; pai: string; campos: { campo: string; de: string; para: string }[]; reativar: boolean }
  | { tipo: 'sai'; codigo: string; id: string; nome: string }
  | { tipo: 'sai-obj'; codigo: string; id: string; nome: string };

const ROTULO: Record<string, string> = { nome: 'nome', objetivo: 'objetivo', bloco: 'bloco', kr_vinculado: 'KR vinculado', meta: 'meta', meta_texto: 'meta (texto)', modalidade: 'modalidade', situacao: 'situação', orientacoes: 'orientações', ativo: 'ativo' };
const numIgual = (a: string, b: string) => (a === '' && b === '') || (a !== '' && b !== '' && Number(a) === Number(b));

export function comparar(eixo: string, plano: Plano, base: ItemQuadro[], regras: ItemQuadro[]): Mudanca[] {
  const mud: Mudanca[] = [];
  // objetivos
  const objsQ = regras.filter((r) => /^objetivo/i.test(norm(r.grupo)) && r.v.eixo === eixo);
  const maxO = Math.max(0, ...objsQ.map((o) => Number(o.v.codigo?.match(/-O(\d+)$/)?.[1] ?? 0)));
  let proxO = maxO + 1;
  const codObj = new Map<string, string>();
  const usadosO = new Set<string>();
  for (const o of plano.objetivos) {
    let q = objsQ.find((x) => !usadosO.has(x.id) && semNumero(x.nome) === semNumero(o.nome));
    if (!q) { let best = 0; for (const x of objsQ) { if (usadosO.has(x.id)) continue; const s = semelhanca(x.nome, o.nome); if (s > best && s >= 0.6) { best = s; q = x; } } }
    if (q) {
      usadosO.add(q.id); codObj.set(o.nome, q.v.codigo);
      const campos: string[] = [];
      if (o.texto && norm(o.texto) !== norm(q.v.texto ?? '')) campos.push('texto');
      if (o.modelo && norm(o.modelo) !== norm(q.v.modelo ?? '')) campos.push('modelo editável');
      if (o.tipologia && o.tipologia !== (q.v.tipologia ?? '')) campos.push('tipologia');
      if (String(o.ordem) !== String(Number(q.v.ordem || 0))) campos.push('ordem');
      if (q.v.ativo === 'Não') campos.push('ativo');
      if (campos.filter((c) => c !== 'ordem').length) mud.push({ tipo: 'alt-obj', codigo: q.v.codigo, id: q.id, o, campos });
    } else {
      const codigo = `${eixo}-O${proxO++}`;
      codObj.set(o.nome, codigo);
      mud.push({ tipo: 'novo-obj', codigo, o });
    }
  }
  for (const x of objsQ) if (!usadosO.has(x.id) && x.v.ativo !== 'Não') mud.push({ tipo: 'sai-obj', codigo: x.v.codigo, id: x.id, nome: x.nome });
  // indicadores
  const doEixo = base.filter((b) => b.v.eixo === eixo);
  const usados = new Set<string>();
  const codigos: string[] = [];
  let maxKR = Math.max(0, ...doEixo.map((b) => Number(b.v.codigo?.match(/-KR(\d+)$/)?.[1] ?? 0)));
  const filhosMax = new Map<string, number>();
  for (const b of doEixo) { const m = b.v.codigo?.match(/^(.*-KR\d+)\.(\d+)$/); if (m) filhosMax.set(m[1], Math.max(filhosMax.get(m[1]) ?? 0, Number(m[2]))); }
  plano.indicadores.forEach((i, k) => {
    const objetivo = codObj.get(i.objetivo) ?? '';
    const pai = i.bloco === 'KPI' && i.paiIdx >= 0 ? codigos[i.paiIdx] ?? '' : '';
    const cands = doEixo.filter((b) => !usados.has(b.id) && (b.v.bloco || 'KPI') === i.bloco);
    const nb = (b: ItemQuadro) => norm(nomeSemPercentual(b.nome));
    let q = cands.find((b) => nb(b) === norm(i.nome) && b.v.objetivo === objetivo) ?? cands.find((b) => nb(b) === norm(i.nome));
    if (!q) {
      let best = 0;
      for (const b of cands) { const s = semelhanca(nomeSemPercentual(b.nome), i.nome) + (b.v.objetivo === objetivo ? 0.05 : 0); if (s > best && s >= 0.8) { best = s; q = b; } }
    }
    if (q) {
      usados.add(q.id); codigos[k] = q.v.codigo;
      const novo: Record<string, string> = { nome: i.nome, objetivo, bloco: i.bloco, kr_vinculado: pai, meta: i.meta, meta_texto: i.metaTexto.slice(0, 250), modalidade: i.modalidade, situacao: i.situacao, orientacoes: i.orientacoes };
      const atual: Record<string, string> = { ...q.v, nome: q.nome };
      const campos = Object.keys(novo).filter((c) => (c === 'meta' ? !numIgual(novo[c], atual[c] ?? '') : norm(novo[c] ?? '') !== norm(atual[c] ?? ''))).map((c) => ({ campo: ROTULO[c] ?? c, de: atual[c] ?? '', para: novo[c] }));
      const reativar = q.v.ativo === 'Não';
      if (campos.length || reativar || String(i.ordem) !== String(Number(q.v.ordem || 0))) mud.push({ tipo: 'alterado', codigo: q.v.codigo, id: q.id, i, objetivo, pai, campos, reativar });
    } else {
      let codigo: string;
      if (i.bloco === 'KR') codigo = `${eixo}-KR${++maxKR}`;
      else { const n = (filhosMax.get(pai) ?? 0) + 1; filhosMax.set(pai, n); codigo = `${pai || `${eixo}-SEMKR`}.${n}`; }
      codigos[k] = codigo;
      mud.push({ tipo: 'novo', codigo, i, objetivo, pai });
    }
  });
  for (const b of doEixo) if (!usados.has(b.id) && b.v.ativo !== 'Não') mud.push({ tipo: 'sai', codigo: b.v.codigo, id: b.id, nome: b.nome });
  return mud;
}

/** Valores de coluna (formato da API) para gravar cada mudança. */
export function valoresIndicador(eixo: string, codigo: string, m: { i: IndPlan; objetivo: string; pai: string }, novo: boolean): Record<string, unknown> {
  const v: Record<string, unknown> = {
    codigo, eixo: { label: eixo }, objetivo: m.objetivo, bloco: { label: m.i.bloco }, kr_vinculado: m.pai, meta: m.i.meta, meta_texto: m.i.metaTexto.slice(0, 250),
    modalidade: { label: m.i.modalidade }, situacao: m.i.situacao, orientacoes: { text: m.i.orientacoes }, ativo: { label: 'Sim' }, ordem: String(m.i.ordem),
  };
  // Unidade e polaridade só nos novos: nos existentes valem as do quadro (podem ter sido corrigidas à mão).
  if (novo) { v.unidade = { label: m.i.unidade }; v.polaridade = { label: m.i.polaridade }; }
  return v;
}
