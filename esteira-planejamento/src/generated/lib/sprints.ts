import type { Projeto } from '@generated/lib/format';

/**
 * Sprints da planilha "Esteira de Planejamento e Replanejamento" (aba Alocação):
 * semana de segunda a sexta; a Sprint 01 de cada ano começa na primeira segunda-feira do ano
 * (14/12/2026 = Sprint 50, 04/01/2027 = Sprint 01). Datas guardadas como yyyy-mm-dd da segunda.
 */
const DIA = 86_400_000;
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const deIso = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const dm = (d: Date) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;

export function segundaDe(d: Date): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}

function primeiraSegunda(ano: number): Date {
  const d = new Date(ano, 0, 1);
  d.setDate(1 + ((8 - d.getDay()) % 7));
  return d;
}

/** Número da sprint e ano a que pertence a semana da segunda-feira informada. */
export function sprintDe(seg: Date): { ano: number; n: number } {
  let ano = seg.getFullYear();
  if (seg < primeiraSegunda(ano)) ano -= 1;
  return { ano, n: Math.round((seg.getTime() - primeiraSegunda(ano).getTime()) / (7 * DIA)) + 1 };
}

export interface Sprint { inicio: string; rotulo: string; curto: string; periodo: string }

export function sprint(inicioIso: string): Sprint {
  const seg = deIso(inicioIso);
  const sex = new Date(seg.getTime() + 4 * DIA);
  const { n } = sprintDe(seg);
  const nn = String(n).padStart(2, '0');
  return { inicio: inicioIso, rotulo: `Sprint ${nn} · ${dm(seg)} a ${dm(sex)}`, curto: `S${nn}`, periodo: `${dm(seg)} a ${dm(sex)}` };
}

export const sprintAtual = () => iso(segundaDe(new Date()));
export const somarSprints = (inicioIso: string, k: number) => { const d = deIso(inicioIso); return iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7 * k)); };
export const sprintsEntre = (a: string, b: string) => Math.round((deIso(b).getTime() - deIso(a).getTime()) / (7 * DIA));

/** "14/12/2026 a 18/12/2026 - Sprint 50" (texto da planilha) → segunda-feira em yyyy-mm-dd. */
export function lerSprintTexto(txt: string | null | undefined): string | null {
  const m = (txt ?? '').match(/(\d{2})\/(\d{2})\/(\d{4})/);
  if (!m) return null;
  return iso(segundaDe(new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]))));
}

/** Nome sem código (2026/011, CODSGI) e sem acento/pontuação, para casar a planilha com o 02.01. */
export function nomeChave(nome: string): string {
  const i = nome.indexOf('[');
  const base = i >= 0 ? nome.slice(i) : nome;
  return base.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/** Projeto do 02.01 com o mesmo nome; com mais de um, fica o do grupo da esteira. */
export function casarProjeto(nome: string, base: Projeto[], grupoEsteira: string): Projeto | null {
  const k = nomeChave(nome);
  if (!k) return null;
  const iguais = base.filter((p) => nomeChave(p.name) === k);
  if (iguais.length) return iguais.find((p) => p.group?.id === grupoEsteira) ?? iguais[0];
  const tokens = k.split(' ');
  const contem = base.filter((p) => { const t = new Set(nomeChave(p.name).split(' ')); return tokens.every((x) => t.has(x)); });
  return contem.length === 1 ? contem[0] : null;
}

export interface LinhaPlanilha {
  nome: string;
  sprintInicio: string | null;
  sprintFim: string | null;
  especialista: string;
  observacao: string;
  gerentePlanilha: string;
}

const limpa = (v: string | undefined) => { const t = (v ?? '').trim(); return t === '-' ? '' : t; };

/**
 * Texto copiado da aba Alocação (Ctrl+A, Ctrl+C no Google Sheets = tabulações). Colunas pelo cabeçalho;
 * sem cabeçalho, a ordem da planilha: Ponto Focal, Status, Prioridade, Sprint Início, Sprint Fim, Nome,
 * Replanejamentos, Gerente, Especialista. Uma célula de nome com várias linhas vira um item por linha.
 */
export function lerColagem(texto: string): LinhaPlanilha[] {
  // Colagem do Sheets = tabulações; arquivo .csv = vírgula ou ponto e vírgula.
  const primeira = texto.split(/\r?\n/)[0] ?? '';
  const sep = primeira.includes('\t') ? '\t' : (primeira.split(';').length > primeira.split(',').length ? ';' : primeira.includes(',') ? ',' : '\t');
  return lerTabela(dividirTsv(texto, sep));
}

/** Linhas já separadas em células (colagem, CSV ou planilha .xlsx). */
export function lerTabela(linhas: string[][]): LinhaPlanilha[] {
  if (!linhas.length) return [];
  const cab = linhas[0].map((c) => nomeChave(c));
  const idx = (pal: string, padrao: number) => { const i = cab.findIndex((c) => c.includes(pal)); return i >= 0 ? i : padrao; };
  const temCab = cab.some((c) => c.includes('nome do projeto'));
  const col = {
    ini: idx('sprint inicio', 3), fim: idx('sprint fim', 4), nome: idx('nome do projeto', 5),
    obs: idx('replanejamento', 6), ger: idx('gerente', 7), esp: idx('especialista', 8),
  };
  const out: LinhaPlanilha[] = [];
  for (const l of temCab ? linhas.slice(1) : linhas) {
    const nomes = (l[col.nome] ?? '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    for (const nome of nomes) {
      out.push({
        nome,
        sprintInicio: lerSprintTexto(l[col.ini]), sprintFim: lerSprintTexto(l[col.fim]),
        especialista: limpa(l[col.esp]), observacao: limpa(l[col.obs]), gerentePlanilha: limpa(l[col.ger]),
      });
    }
  }
  return out;
}

/** TSV/CSV com células entre aspas (o Sheets usa aspas quando a célula tem quebra de linha). */
function dividirTsv(t: string, sep = '\t'): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cel = '';
  let aspas = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (aspas) {
      if (c === '"' && t[i + 1] === '"') { cel += '"'; i++; }
      else if (c === '"') aspas = false;
      else cel += c;
    } else if (c === '"' && cel === '') aspas = true;
    else if (c === sep) { row.push(cel); cel = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      row.push(cel); cel = '';
      if (row.some((x) => x.trim())) rows.push(row);
      row = [];
    } else cel += c;
  }
  row.push(cel);
  if (row.some((x) => x.trim())) rows.push(row);
  return rows;
}
