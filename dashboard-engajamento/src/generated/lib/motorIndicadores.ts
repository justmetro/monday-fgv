// Motor de Indicadores (sem IA): monta a árvore Objetivo > KR > KPI a partir do catálogo e das respostas do formulário,
// e faz o diagnóstico dos indicadores que o projeto já tem.
import type { Catalogo, IndicadorCat, ObjetivoCat, IndicadorAtual } from '../server/indicadores';
import { formulaPadrao, coletaPadrao, descricaoPadrao, qtdMedicoes, prazosPadrao } from './padroesIndicadores';

export type Modalidade = 'Presencial' | 'EaD' | 'Híbrido';
export interface Ajuste { incluir?: boolean; meta?: string; temporalidade?: string; formula?: string; nome?: string; descricao?: string; coleta?: string; prazos?: string[] }
export interface Formulario {
  eixo: string;
  subEixo?: string; // GEGP aparece como Gestão Estratégica ou Gestão Pública (mesmas regras)
  objetivos: { codigo: string; texto: string }[];
  modalidade: Modalidade | '';
  observacoes: string;
  temporalidade: string; // padrão do projeto para indicadores sem temporalidade na Base
  meses: string; // meses de execução (para a quantidade de medições)
  inicio: string; // início da execução AAAA-MM-DD (para os prazos das medições)
  ajustes: Record<string, Ajuste>; // por código do indicador
}
/** Modalidade guardada como Presencial, EaD ou Híbrido (as duas marcadas). */
export const temModalidade = (m: Modalidade | '', x: 'Presencial' | 'EaD') => m === x || m === 'Híbrido';
export function alternarModalidade(m: Modalidade | '', x: 'Presencial' | 'EaD'): Modalidade | '' {
  const p = x === 'Presencial' ? !temModalidade(m, 'Presencial') : temModalidade(m, 'Presencial');
  const e = x === 'EaD' ? !temModalidade(m, 'EaD') : temModalidade(m, 'EaD');
  return p && e ? 'Híbrido' : p ? 'Presencial' : e ? 'EaD' : '';
}
export const rotuloModalidade = (m: Modalidade | '' | string) => (m === 'Híbrido' ? 'Presencial e EaD' : m);
export const formularioVazio = (): Formulario => ({ eixo: '', objetivos: [], modalidade: '', observacoes: '', temporalidade: 'Semestral', meses: '', inicio: '', ajustes: {} });

export interface NoArvore {
  ind: IndicadorCat;
  nome: string;
  incluido: boolean;
  padrao: boolean; // o que o motor marcou sozinho
  motivo: string; // por que ficou de fora por padrão
  meta: string;
  temporalidade: string;
  formula: string;
  descricao: string;
  coleta: string;
  qtd: number | null;
  prazos: string[]; // prazos das medições a criar no grupo de medição
  existente: IndicadorAtual | null; // item parecido que o quadro já tem
  kpis: NoArvore[];
}
export interface ObjetivoArvore { obj: ObjetivoCat; texto: string; krs: NoArvore[] }
export interface Aviso { nivel: 'erro' | 'alerta' | 'info'; texto: string }

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const PARADAS = new Set('de da do das dos e o a os as em no na nos nas por para com que ate ou um uma ao aos à se sua seu'.split(' '));
export function tokens(s: string): string[] {
  return norm(s).replace(/%/g, ' ').replace(/\bpercentua(l|is)\b/g, ' ').replace(/\bn[ºo°]\b|numero/g, ' numero ').replace(/[^a-z0-9 ]/g, ' ').split(/\s+/)
    .filter((t) => t && !PARADAS.has(t)).map((t) => (t.length > 4 ? t.replace(/(oes|aes|s)$/, '') : t));
}
export function semelhanca(a: string, b: string): number {
  const A = new Set(tokens(a)), B = new Set(tokens(b));
  if (!A.size || !B.size) return 0;
  let i = 0;
  A.forEach((t) => { if (B.has(t)) i++; });
  return (2 * i) / (A.size + B.size);
}
export const nomeObjetivo = (o: { nome: string }) => o.nome.replace(/^\d+\.\s*/, '').replace(/^objetivos?\s+(de\s+)?/i, (m) => (/estrat/i.test(o.nome) ? m : '')).replace(/^./, (c) => c.toUpperCase());

/** Indicadores do catálogo que valem para a modalidade escolhida. */
export function valeNaModalidade(ind: IndicadorCat, m: Modalidade | ''): boolean {
  if (ind.modalidade === 'Presencial') return m === 'Presencial' || m === 'Híbrido';
  if (ind.modalidade === 'EaD') return m === 'EaD' || m === 'Híbrido';
  return true;
}
export const precisaModalidade = (cat: Catalogo, objs: string[]) =>
  cat.indicadores.some((i) => objs.includes(i.objetivo) && (i.modalidade === 'Presencial' || i.modalidade === 'EaD'));

const fmtMeta = (n: number | null) => (n == null ? '' : String(n));

function acharExistente(nome: string, atuais: IndicadorAtual[], usados: Set<string>): IndicadorAtual | null {
  let melhor: IndicadorAtual | null = null, nota = 0;
  for (const a of atuais) {
    if (usados.has(a.id)) continue;
    const s = semelhanca(nome, a.nome);
    if (s > nota) { nota = s; melhor = a; }
  }
  if (melhor && nota >= 0.75) { usados.add(melhor.id); return melhor; }
  return null;
}

export function montarArvore(cat: Catalogo, f: Formulario, atuais: IndicadorAtual[]): ObjetivoArvore[] {
  const usados = new Set<string>();
  const { maxKpis } = cat.parametros;
  return f.objetivos.map((esc) => {
    const obj = cat.objetivos.find((o) => o.codigo === esc.codigo);
    if (!obj) return null;
    const doObj = cat.indicadores.filter((i) => i.objetivo === obj.codigo);
    const krs = doObj.filter((i) => i.bloco === 'KR').map((kr) => {
      const no = (ind: IndicadorCat, padraoBase: boolean, motivoBase: string): NoArvore => {
        const aj = f.ajustes[ind.codigo] ?? {};
        const nome = aj.nome?.trim() || ind.nome;
        const existente = acharExistente(nome, atuais, usados);
        const padrao = padraoBase;
        const motivo = existente ? 'já existe no quadro' : motivoBase;
        const meta = aj.meta ?? fmtMeta(ind.meta);
        const temporalidade = aj.temporalidade || ind.temporalidade || f.temporalidade || '';
        return {
          ind, nome, padrao, motivo, existente, kpis: [],
          incluido: existente ? true : (aj.incluir ?? padrao),
          meta, temporalidade,
          formula: aj.formula ?? (ind.formula || formulaPadrao(nome)),
          descricao: aj.descricao ?? descricaoPadrao(nome, meta, ind.unidade, ind.polaridade, ind.descricao),
          coleta: aj.coleta || ind.coleta || coletaPadrao(nome),
          qtd: aj.prazos ? aj.prazos.length : qtdMedicoes(temporalidade, Number(f.meses) || null),
          prazos: aj.prazos ?? prazosPadrao(f.inicio, temporalidade, Number(f.meses) || null),
        };
      };
      const krNo = no(kr, true, '');
      let dentro = 0;
      krNo.kpis = doObj.filter((k) => k.bloco === 'KPI' && k.pai === kr.codigo).map((k) => {
        if (!valeNaModalidade(k, f.modalidade)) return no(k, false, `só para modalidade ${k.modalidade}`);
        dentro++;
        return no(k, dentro <= maxKpis, dentro > maxKpis ? `acima do limite de ${maxKpis} KPIs por KR (pode trocar)` : '');
      });
      if (!valeNaModalidade(kr, f.modalidade) && !krNo.existente) { krNo.incluido = f.ajustes[kr.codigo]?.incluir ?? false; krNo.padrao = false; krNo.motivo = `só para modalidade ${kr.modalidade}`; }
      return krNo;
    });
    return { obj, texto: esc.texto || obj.modelo || obj.texto, krs };
  }).filter(Boolean) as ObjetivoArvore[];
}

export function validarArvore(cat: Catalogo, f: Formulario, arv: ObjetivoArvore[]): Aviso[] {
  const av: Aviso[] = [];
  const { maxObjetivos, maxKpis, minKpis } = cat.parametros;
  if (!f.eixo) av.push({ nivel: 'erro', texto: 'Escolha o eixo do projeto.' });
  if (!f.objetivos.length) av.push({ nivel: 'erro', texto: 'Escolha pelo menos um objetivo.' });
  if (f.objetivos.length > maxObjetivos) av.push({ nivel: 'alerta', texto: `O Manual recomenda até ${maxObjetivos} objetivos por projeto; há ${f.objetivos.length}.` });
  if (f.objetivos.length && (!f.inicio || !Number(f.meses))) av.push({ nivel: 'alerta', texto: 'Informe o início e os meses de execução no Formulário para o app criar as medições com prazo.' });
  if (precisaModalidade(cat, f.objetivos.map((o) => o.codigo)) && !f.modalidade) av.push({ nivel: 'erro', texto: 'Informe a modalidade da formação (presencial, EaD ou as duas).' });
  for (const o of arv) {
    const n = nomeObjetivo(o.obj);
    if (!o.texto.trim()) av.push({ nivel: 'alerta', texto: `${n}: objetivo sem texto.` });
    if (/\[[^\]]+\]/.test(o.texto)) av.push({ nivel: 'alerta', texto: `${n}: complete os campos entre colchetes no texto do objetivo.` });
    const krs = o.krs.filter((k) => k.incluido);
    if (!krs.length) av.push({ nivel: 'alerta', texto: o.krs.length && o.krs.every((k) => !valeNaModalidade(k.ind, f.modalidade)) ? `${n}: nenhum indicador vale para a modalidade ${rotuloModalidade(f.modalidade)}; nada será criado para este objetivo.` : `${n}: nenhum KR marcado; nada será criado para este objetivo.` });
    for (const k of krs) {
      const q = k.kpis.filter((x) => x.incluido).length;
      if (q < minKpis) av.push({ nivel: 'alerta', texto: `${k.ind.codigo} ${k.nome}: KR sem KPI marcado (mínimo ${minKpis}).` });
      if (q > maxKpis) av.push({ nivel: 'alerta', texto: `${k.ind.codigo} ${k.nome}: ${q} KPIs (limite do Manual: ${maxKpis}).` });
    }
    const todos = o.krs.flatMap((k) => (k.incluido ? [k, ...k.kpis.filter((x) => x.incluido)] : k.kpis.filter((x) => x.incluido)));
    for (const k of o.krs) if (!k.incluido && k.kpis.some((x) => x.incluido)) av.push({ nivel: 'erro', texto: `${k.ind.codigo}: há KPIs marcados com o KR desmarcado.` });
    const semMeta = todos.filter((x) => !x.existente && x.meta.trim() === '');
    if (semMeta.length) av.push({ nivel: 'alerta', texto: `${n}: ${semMeta.length} indicador(es) sem meta numérica (${semMeta.map((x) => x.ind.codigo).join(', ')}). Dá para criar e preencher depois.` });
  }
  return av;
}

export const paraCriar = (arv: ObjetivoArvore[]) =>
  arv.flatMap((o) => o.krs.flatMap((k) => [...(k.incluido && !k.existente ? [{ o, no: k, kr: null as NoArvore | null }] : []), ...(k.incluido ? k.kpis.filter((x) => x.incluido && !x.existente).map((x) => ({ o, no: x, kr: k })) : [])]));

// ---------- diagnóstico ----------
export interface Diagnostico { item: IndicadorAtual; ehKR: boolean; alertas: string[]; equivalente: { ind: IndicadorCat; nota: number } | null; kpis: number }
export interface ResumoDiagnostico { linhas: Diagnostico[]; gerais: Aviso[]; faltando: IndicadorCat[] }

const ehPerc = (u: string) => /porcent|%|percent|media|média/i.test(u);

export function diagnosticar(cat: Catalogo, atuais: IndicadorAtual[], temColunaKR: boolean, objetivosEscolhidos: string[], eixo = '', medicoes: Record<string, number> | null = null): ResumoDiagnostico {
  const candidatos = eixo && cat.indicadores.some((i) => i.eixo === eixo) ? cat.indicadores.filter((i) => i.eixo === eixo) : cat.indicadores;
  const { maxKpis, maxObjetivos } = cat.parametros;
  const ehKR = (a: IndicadorAtual) => /^kr/i.test(a.tipo.trim());
  const ehKPI = (a: IndicadorAtual) => /^kpi/i.test(a.tipo.trim());
  const ids = new Set(atuais.map((a) => a.id));
  const algumVinculo = atuais.some((a) => ehKPI(a) && a.krIds.length);
  const linhas = atuais.map((a): Diagnostico => {
    const al: string[] = [];
    const kr = ehKR(a);
    const kpis = kr ? atuais.filter((x) => ehKPI(x) && x.krIds.includes(a.id)).length : 0;
    if (!a.tipo) al.push('Sem tipo (KR ou KPI)');
    if (kr && temColunaKR && algumVinculo && kpis === 0) al.push('KR sem KPI');
    if (kr && kpis > maxKpis) al.push(`${kpis} KPIs (limite do Manual: ${maxKpis})`);
    if (ehKPI(a) && temColunaKR && !a.krIds.some((i) => ids.has(i))) al.push('KPI sem KR vinculado');
    if (kr && ((a.unidade && !ehPerc(a.unidade)) || /^(n[ºo°]|numero|número|quantidade)\b/i.test(a.nome.trim()))) al.push('KR em número absoluto');
    if (a.meta == null) al.push('Sem meta');
    if (!a.polaridade) al.push('Sem polaridade');
    if (!a.formula) al.push('Sem fórmula de cálculo');
    if (!a.temporalidade) al.push('Sem temporalidade');
    if (medicoes && !medicoes[a.id]) al.push('Sem medições cadastradas');
    let eq: Diagnostico['equivalente'] = null;
    for (const i of candidatos) {
      const s = semelhanca(a.nome, i.nome);
      if (!eq || s > eq.nota) eq = { ind: i, nota: s };
    }
    if (eq && eq.nota < 0.5) eq = null;
    if (!eq) al.push('Fora do catálogo');
    else if (eq.ind.bloco === 'KR' && ehKPI(a)) al.push('No catálogo é KR');
    else if (eq.ind.bloco === 'KPI' && kr) al.push('No catálogo é KPI');
    return { item: a, ehKR: kr, alertas: al, equivalente: eq, kpis };
  });
  const gerais: Aviso[] = [];
  if (!atuais.length) gerais.push({ nivel: 'info', texto: 'O quadro ainda não tem indicadores no grupo Indicador.' });
  if (temColunaKR && atuais.some(ehKPI) && !algumVinculo) gerais.push({ nivel: 'alerta', texto: 'Nenhum KPI tem a coluna KR vinculado preenchida; não dá para conferir a árvore KR > KPI.' });
  if (!temColunaKR && atuais.length) gerais.push({ nivel: 'info', texto: 'O quadro não tem a coluna "KR vinculado"; o vínculo KR > KPI não foi conferido.' });
  const objs = new Set(atuais.map((a) => a.objetivo).filter(Boolean));
  if (objs.size > maxObjetivos) gerais.push({ nivel: 'alerta', texto: `${objs.size} objetivos diferentes (o Manual recomenda até ${maxObjetivos}).` });
  const nKR = atuais.filter(ehKR).length, nKPI = atuais.filter(ehKPI).length;
  if (atuais.length) gerais.push({ nivel: 'info', texto: `${nKR} KRs e ${nKPI} KPIs no quadro.` });
  const faltando = cat.indicadores.filter((i) => i.bloco === 'KR' && objetivosEscolhidos.includes(i.objetivo) && !linhas.some((l) => l.equivalente?.ind.codigo === i.codigo));
  return { linhas, gerais, faltando };
}
