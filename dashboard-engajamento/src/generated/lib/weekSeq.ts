// Numeração das semanas (domingo a sábado).
// Chave interna contínua (seq): semana 0 = 15/02/2026 a 21/02/2026; nunca reinicia, então não há colisão entre anos.
// Exibição: em 2026 o número é o próprio seq (como sempre foi); de 2027 em diante a contagem reinicia em 1
// na primeira semana cujo domingo cai no ano, e o ano aparece junto ("Semana 1 · 2027").
const DAY = 86400000;
const BASE = Date.UTC(2026, 1, 15);
const FIRST_YEAR = 2026;

const utc = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};
const isoOf = (t: number) => new Date(t).toISOString().slice(0, 10);

/** Seq da semana que contém a data (AAAA-MM-DD). */
export function seqFromIso(iso: string): number {
  return Math.floor((utc(iso) - BASE) / (7 * DAY));
}
export const sundayIso = (seq: number) => isoOf(BASE + seq * 7 * DAY);
export const saturdayIso = (seq: number) => isoOf(BASE + (seq * 7 + 6) * DAY);

/** Ano da semana = ano do domingo. */
export const weekYear = (seq: number) => Number(sundayIso(seq).slice(0, 4));

/** Seq da primeira semana com domingo no ano. */
export function firstSeqOfYear(year: number): number {
  const jan1 = Date.UTC(year, 0, 1);
  const firstSunday = jan1 + ((7 - new Date(jan1).getUTCDay()) % 7) * DAY;
  return Math.round((firstSunday - BASE) / (7 * DAY));
}

/** Número exibido: em 2026 o seq; depois, 1, 2, 3... dentro do ano. */
export function displayNumber(seq: number): number {
  const y = weekYear(seq);
  return y <= FIRST_YEAR ? seq : seq - firstSeqOfYear(y) + 1;
}

/** "Semana 45 · 2026", "Semana 1 · 2027". */
export function weekTitle(seq: number): string {
  if (!Number.isFinite(seq)) return 'Semana';
  return `Semana ${displayNumber(seq)} · ${weekYear(seq)}`;
}

/** Rótulo curto para eixos: "S45/26". */
export function weekShort(seq: number): string {
  if (!Number.isFinite(seq)) return '';
  return `S${displayNumber(seq)}/${String(weekYear(seq)).slice(2)}`;
}

/** Nome do grupo para semanas novas: "Semana 45" em 2026 (como antes) e "Semana 1 - 2027" depois. */
export function weekGroupName(seq: number): string {
  const y = weekYear(seq);
  return y <= FIRST_YEAR ? `Semana ${seq}` : `Semana ${displayNumber(seq)} - ${y}`;
}

/** Encurta títulos de semana para eixos: "Semana 45 · 2026" -> "S45/26"; "Semana 45" -> "S45". */
export function shortenWeekText(s: string): string {
  return s.replace(/Semana\s+(\d+)\s*·\s*20(\d{2})/g, 'S$1/$2').replace(/Semana\s+/g, 'S');
}

/**
 * Seq a partir do nome do grupo ("Semana 45", "Semana 1 - 2027", "1 Sem 03/01 a 09/01")
 * e, quando houver, de uma data da semana (AAAA-MM-DD). Nomes antigos de 2026 continuam valendo o próprio número.
 */
export function seqFromName(name: string | null | undefined, isoHint?: string | null): number {
  const text = String(name ?? '');
  const yearM = text.match(/\b(20\d{2})\b/);
  const year = yearM ? Number(yearM[1]) : null;
  const withoutYear = yearM ? text.replace(yearM[0], ' ') : text;
  const nm = withoutYear.match(/semana\s*(\d+)/i) ?? withoutYear.match(/(\d+)/);
  const n = nm ? Number(nm[1]) : NaN;
  if (!Number.isFinite(n)) return isoHint ? seqFromIso(isoHint) : NaN;
  if (year && year > FIRST_YEAR) return firstSeqOfYear(year) + n - 1;
  if (year === FIRST_YEAR) return n;
  if (isoHint) {
    const s = seqFromIso(isoHint);
    if (n === s) return s;
    if (weekYear(s) > FIRST_YEAR && n === displayNumber(s)) return s;
  }
  return n;
}

/**
 * Seq do rótulo da coluna Semana de referência do quadro Relatórios dos projetos ("16 Sem 07/06 a 13/06").
 * Sem ano no texto: escolhe o ano em que o número e as datas combinam.
 */
export function seqFromBoardLabel(label: string): number {
  const n = Number(label.match(/^\s*(\d+)/)?.[1] ?? NaN);
  const d = label.match(/(\d{2})\/(\d{2})/);
  if (!Number.isFinite(n)) return NaN;
  if (!d) return n;
  for (let y = FIRST_YEAR; y <= FIRST_YEAR + 5; y++) {
    const s = seqFromIso(`${y}-${d[2]}-${d[1]}`);
    if (weekYear(s) === y && displayNumber(s) === n) return s;
    if (y === FIRST_YEAR && s === n) return s;
  }
  return n;
}
