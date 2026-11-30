// Importação de afastamentos em lote: lê CSV, TXT ou texto colado (formatos livres como
// "Ana Oyafuço (04 a 23/11)", "Fulano - 03 a 17 de Novembro", "Ciclano (licença maternidade Novembro/2026 a Maio/2027)")
// ou CSV com colunas (Nome/E-mail, Início, Fim ou Volta, Tipo). Casa nomes com as pessoas da Base e
// devolve linhas para a janela de confirmação. Nada é gravado aqui.
import { parseCsvRfc4180 } from './csvParser';
import { addDaysIso } from './weekPeriod';
import { extractEmail, normText } from './weekdays';

export interface ImportPerson { name: string; email: string }
export interface AbsenceImportRow {
  id: string;
  source: string; // linha original
  nameText: string; // nome como veio no arquivo
  email: string; // pessoa escolhida ('' = não encontrada)
  candidates: ImportPerson[]; // melhores opções (para conferência)
  match: 'exato' | 'provável' | 'ambíguo' | 'não encontrado';
  tipo: 'Férias' | 'Licença';
  inicio: string; // AAAA-MM-DD
  fim: string; // último dia fora (AAAA-MM-DD) ou ''
  problem: string | null; // datas não entendidas etc.
}

const MONTHS: Record<string, number> = {
  janeiro: 1, jan: 1, fevereiro: 2, fev: 2, marco: 3, mar: 3, abril: 4, abr: 4, maio: 5, mai: 5, junho: 6, jun: 6,
  julho: 7, jul: 7, agosto: 8, ago: 8, setembro: 9, set: 9, outubro: 10, out: 10, novembro: 11, nov: 11, dezembro: 12, dez: 12,
};
const MONTH_RE = '(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)';

interface Tok { pos: number; d: number | null; m: number | null; y: number | null; monthOnly: boolean }
const pad = (n: number) => String(n).padStart(2, '0');
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
const lastDay = (y: number, m: number) => new Date(y, m, 0).getDate();
const fixYear = (y: number | null) => (y === null ? null : y < 100 ? 2000 + y : y);

/** Datas de um trecho de texto (já normalizado: minúsculas, sem acento). */
function dateTokens(t: string): Tok[] {
  const toks: Tok[] = [];
  const used: [number, number][] = [];
  const take = (re: RegExp, fn: (m: RegExpExecArray) => Tok | null) => {
    let m: RegExpExecArray | null;
    while ((m = re.exec(t))) {
      const s = m.index, e = s + m[0].length;
      if (used.some(([a, b]) => s < b && e > a)) continue;
      const tok = fn(m);
      if (tok) { toks.push(tok); used.push([s, e]); }
    }
  };
  // 2026-11-04 (ISO)
  take(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/g, (m) => ({ pos: m.index, d: +m[3], m: +m[2], y: +m[1], monthOnly: false }));
  // 03 de novembro (de 2026)
  take(new RegExp(`\\b(\\d{1,2})\\s+de\\s+${MONTH_RE}(?:\\s+de\\s+(\\d{4}))?`, 'g'), (m) => ({ pos: m.index, d: +m[1], m: MONTHS[m[2]], y: fixYear(m[3] ? +m[3] : null), monthOnly: false }));
  // novembro/2026, novembro de 2026, novembro
  take(new RegExp(`\\b${MONTH_RE}\\b(?:\\s*(?:/|de)\\s*(\\d{4}))?`, 'g'), (m) => ({ pos: m.index, d: null, m: MONTHS[m[1]], y: fixYear(m[2] ? +m[2] : null), monthOnly: true }));
  // 23/11/2026, 23/11, 23-11, 23
  take(/\b(\d{1,2})(?:[/.-](\d{1,2})(?:[/.-](\d{2,4}))?)?\b/g, (m) => {
    const d = +m[1], mo = m[2] ? +m[2] : null;
    if (d < 1 || d > 31 || (mo !== null && (mo < 1 || mo > 12))) return null;
    return { pos: m.index, d, m: mo, y: fixYear(m[3] ? +m[3] : null), monthOnly: false };
  });
  return toks.sort((a, b) => a.pos - b.pos);
}

/** Períodos (início, último dia) de um texto como "13/10 a 16/10 e 26/10 a 30/10". */
export function parsePeriods(text: string, refYear: number): { inicio: string; fim: string }[] | null {
  const toks = dateTokens(normText(text));
  if (toks.length === 0) return null;
  const out: { inicio: string; fim: string }[] = [];
  for (let i = 0; i < toks.length; i += 2) {
    const a = toks[i], b = toks[i + 1] ?? null;
    const em = b?.m ?? a.m;
    const am = a.m ?? em;
    if (!am) return null;
    let ey = b?.y ?? a.y ?? refYear;
    let ay = a.y ?? (b?.y ?? refYear);
    // 20/12 a 05/01 sem ano: o fim é no ano seguinte
    if (b && !a.y && em && am > em) ay = ey - 1;
    if (!b?.y && a.y && em && em < am) ey = a.y + 1;
    const ad = a.monthOnly ? 1 : a.d!;
    if (ad > lastDay(ay, am)) return null;
    const inicio = iso(ay, am, ad);
    let fim = '';
    if (b) {
      if (!em) return null;
      const bd = b.monthOnly ? lastDay(ey, em) : b.d!;
      if (bd > lastDay(ey, em)) return null;
      fim = iso(ey, em, bd);
      if (fim < inicio) return null;
    } else if (a.monthOnly) {
      fim = iso(ay, am, lastDay(ay, am));
    }
    out.push({ inicio, fim });
  }
  return out;
}

// ---- Casamento de nomes ----
const STOP = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);
const words = (s: string) => normText(s).replace(/[^a-z0-9@. ]/g, ' ').split(/\s+/).filter((w) => w.length > 1 && !STOP.has(w));
function lev(a: string, b: string): number {
  // Distância com transposição (Damerau/OSA): "jooa" x "joao" = 1
  if (Math.abs(a.length - b.length) > 2) return 9;
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const c = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}
const near = (a: string, b: string) => a === b || (a.length >= 4 && b.length >= 4 && lev(a, b) <= (a.length >= 7 ? 2 : 1));

function scorePerson(input: string[], p: ImportPerson): number {
  const local = (p.email.split('@')[0] ?? '').split(/[._-]+/).filter((w) => w.length > 1);
  const pool = [...words(p.name), ...local];
  if (input.length === 0) return 0;
  let hits = 0;
  input.forEach((w) => { if (pool.some((x) => near(w, x))) hits++; });
  const firstOk = pool.some((x) => near(input[0], x));
  return (hits / input.length) * (firstOk ? 1 : 0.6);
}

export function matchPerson(nameText: string, people: ImportPerson[]): { email: string; candidates: ImportPerson[]; match: AbsenceImportRow['match'] } {
  const email = extractEmail(nameText);
  if (email) {
    const p = people.find((x) => x.email.toLowerCase() === email);
    if (p) return { email: p.email, candidates: [p], match: 'exato' };
  }
  const input = words(nameText);
  const scored = people.map((p) => ({ p, s: scorePerson(input, p) })).filter((x) => x.s >= 0.5).sort((a, b) => b.s - a.s);
  const candidates = scored.slice(0, 5).map((x) => x.p);
  if (scored.length === 0) return { email: '', candidates, match: 'não encontrado' };
  const [best, second] = scored;
  if (second && second.s >= best.s - 0.05) return { email: best.p.email, candidates, match: 'ambíguo' };
  return { email: best.p.email, candidates, match: best.s >= 0.99 ? 'exato' : 'provável' };
}

// ---- Leitura do arquivo ----
const H = (h: string) => normText(h).replace(/[^a-z ]/g, '').trim();
function findCol(header: string[], names: string[]): number {
  return header.findIndex((h) => names.some((n) => H(h) === n || (n.length >= 4 && H(h).startsWith(n))));
}

export function buildAbsenceImport(text: string, people: ImportPerson[], refYear: number): AbsenceImportRow[] {
  const clean = text.replace(/^﻿/, '');
  const rows: AbsenceImportRow[] = [];
  let n = 0;
  const push = (source: string, nameText: string, periodText: string, tipoText: string, voltaIso?: string) => {
    const tipo: AbsenceImportRow['tipo'] = /licen/i.test(normText(tipoText || source)) ? 'Licença' : 'Férias';
    const m = matchPerson(nameText, people);
    const periods = voltaIso ? null : parsePeriods(periodText, refYear);
    if (voltaIso !== undefined) {
      const ini = parsePeriods(periodText, refYear)?.[0]?.inicio ?? '';
      rows.push({ id: `r${n++}`, source, nameText, ...m, tipo, inicio: ini, fim: voltaIso ? addDaysIso(voltaIso, -1) : '', problem: ini ? null : 'Data de início não entendida' });
      return;
    }
    if (!periods || periods.length === 0) {
      rows.push({ id: `r${n++}`, source, nameText, ...m, tipo, inicio: '', fim: '', problem: 'Datas não entendidas' });
      return;
    }
    periods.forEach((p) => rows.push({ id: `r${n++}`, source, nameText, ...m, tipo, inicio: p.inicio, fim: p.fim, problem: null }));
  };

  // CSV com cabeçalho (Nome ou E-mail + Início + Fim/Volta)
  const firstLine = clean.split(/\r?\n/, 1)[0] ?? '';
  const sep = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';
  const parsed = parseCsvRfc4180(clean, sep);
  const header = parsed.headers ?? [];
  const iName = findCol(header, ['nome', 'colaborador', 'pessoa']);
  const iEmail = findCol(header, ['email', 'e mail']);
  const iIni = findCol(header, ['inicio', 'data de inicio', 'de']);
  const iFim = findCol(header, ['fim', 'termino', 'ate', 'ultimo dia']);
  const iVolta = findCol(header, ['volta', 'retorno']);
  const iTipo = findCol(header, ['tipo', 'motivo']);
  if ((iName >= 0 || iEmail >= 0) && iIni >= 0 && (iFim >= 0 || iVolta >= 0)) {
    parsed.rows.forEach((r) => {
      const cells = r.map((c) => (c ?? '').trim());
      if (!cells.some(Boolean)) return;
      const who = [iEmail >= 0 ? cells[iEmail] : '', iName >= 0 ? cells[iName] : ''].filter(Boolean).join(' ');
      const tipoText = iTipo >= 0 ? cells[iTipo] : '';
      if (iFim >= 0 && cells[iFim]) push(cells.join(' · '), who, `${cells[iIni]} a ${cells[iFim]}`, tipoText);
      else {
        const v = parsePeriods(iVolta >= 0 ? cells[iVolta] : '', refYear)?.[0]?.inicio ?? '';
        push(cells.join(' · '), who, cells[iIni], tipoText, v);
      }
    });
    return rows;
  }

  // Texto livre: uma pessoa por linha
  clean.split(/\r?\n/).forEach((raw) => {
    const line = raw.replace(/^[\s*•·\-–—>]+/, '').replace(/[",;]+$/g, '').trim();
    if (!line || !/\d/.test(line) && !new RegExp(MONTH_RE).test(normText(line))) return;
    // Nome: antes do primeiro "(", " - ", ":" ou dígito
    const cut = line.search(/\(|\s[-–—]\s|:|\d/);
    const nameText = (cut > 0 ? line.slice(0, cut) : line).replace(/[-–—,;:]+\s*$/, '').trim();
    if (!nameText || /^(registro|nome|colaborador)/i.test(normText(nameText))) return;
    push(raw.trim(), nameText, line.slice(nameText.length), line);
  });
  return rows;
}

/** Primeiro dia de trabalho = dia seguinte ao último dia fora. */
export const voltaOf = (fim: string) => (fim ? addDaysIso(fim, 1) : '');
