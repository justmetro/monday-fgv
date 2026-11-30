import { normNome } from '@generated/lib/nomes';
import type { Temp } from '@generated/lib/alocacao';
import type { LinhaPdf } from '@generated/lib/importarPdf';

/**
 * Reader of screenshots/photos of the "STATUS NEGOCIAÇÕES" slides (PNG/JPG). Browser only (canvas + tesseract.js).
 * - Table rows are found by their light background color (vertical scan at the left edge of the Nome column).
 * - Columns are split by the white gaps between cells; text comes from OCR (Portuguese).
 * - Temperature = row color compared with the 3 legend squares of the same image; green row or etapa
 *   "CONTRATO ASSINADO" → Assinado.
 */

type RGB = [number, number, number];
export interface Palavra { s: string; x0: number; y0: number; x1: number; y1: number }
export interface Img { w: number; h: number; px: (x: number, y: number) => RGB }

const norm = (s: string) => normNome(s).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const dist = (a: RGB, b: RGB) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const hexDe = (c: RGB) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
const lum = (c: RGB) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
const satura = (c: RGB) => Math.max(...c) - Math.min(...c);
/** Light tinted cell background (rows and legend squares); excludes white, page gray, text and the purple header. */
const fundoClaro = (c: RGB) => lum(c) > 185 && Math.min(...c) < 234 && satura(c) >= 6;
const branco = (c: RGB) => Math.min(...c) >= 234 && satura(c) < 14;
const verde = (c: RGB) => c[1] > c[0] + 6 && c[1] > c[2] + 6;

function mediana(cs: RGB[]): RGB | null {
  if (!cs.length) return null;
  const m = (k: 0 | 1 | 2) => [...cs].map((c) => c[k]).sort((a, b) => a - b)[Math.floor(cs.length / 2)] ?? 0;
  return [m(0), m(1), m(2)];
}

const RESERVA: { temp: Temp; cor: RGB }[] = [
  { temp: '15 a 30 dias', cor: [0xf4, 0xcc, 0xd2] },
  { temp: '30 a 45 dias', cor: [0xfc, 0xe3, 0xcf] },
  { temp: '45 a 60 dias', cor: [0xff, 0xf2, 0xd2] },
];

async function carregar(file: File): Promise<HTMLCanvasElement> {
  const bmp = await createImageBitmap(file);
  // Small screenshots are enlarged so the OCR reads the 10–12 px text.
  const escala = bmp.width < 2000 ? Math.min(3, 2000 / bmp.width) : 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * escala);
  canvas.height = Math.round(bmp.height * escala);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas indisponível');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  return canvas;
}

function imagemDe(canvas: HTMLCanvasElement): Img {
  const ctx = canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
  const d = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const w = canvas.width;
  const h = canvas.height;
  return {
    w, h,
    px: (x, y) => {
      const i = Math.min(w - 1, Math.max(0, Math.round(x)));
      const j = Math.min(h - 1, Math.max(0, Math.round(y)));
      const k = (j * w + i) * 4;
      return [d[k] ?? 0, d[k + 1] ?? 0, d[k + 2] ?? 0];
    },
  };
}

type WorkerT = Awaited<ReturnType<typeof import('tesseract.js')['createWorker']>>;

async function ocr(worker: WorkerT, canvas: HTMLCanvasElement): Promise<Palavra[]> {
  const { data } = await worker.recognize(canvas, {}, { blocks: true });
  const out: Palavra[] = [];
  for (const b of data.blocks ?? []) for (const p of b.paragraphs) for (const l of p.lines) for (const w of l.words) {
    const s = w.text.trim();
    if (s) out.push({ s, x0: w.bbox.x0, y0: w.bbox.y0, x1: w.bbox.x1, y1: w.bbox.y1 });
  }
  return out;
}

/** Legend: one "Expectativa" per band, left to right; the colored square sits just left of the word. */
function lerLegenda(pal: Palavra[], img: Img): { temp: Temp; cor: RGB }[] {
  const exp = pal.filter((p) => norm(p.s).startsWith('expectativ')).sort((a, b) => a.x0 - b.x0);
  if (exp.length < 3) return RESERVA;
  return RESERVA.map((r, i) => {
    const p = exp[i] as Palavra;
    const ym = (p.y0 + p.y1) / 2;
    const alt = p.y1 - p.y0;
    const cs: RGB[] = [];
    for (let dx = 4; dx <= alt * 4; dx++) for (const dy of [-0.2, 0, 0.2]) {
      const c = img.px(p.x0 - dx, ym + dy * alt);
      if (fundoClaro(c)) cs.push(c);
    }
    const m = mediana(cs);
    return { temp: r.temp, cor: m && dist(m, r.cor) <= 60 ? m : r.cor };
  });
}

/** Rows: colored runs on a vertical line just inside the Nome column, between the header and the legend. */
function faixas(img: Img, x: number, yIni: number, yFim: number): [number, number][] {
  const out: [number, number][] = [];
  let ini = -1;
  for (let y = yIni; y < yFim; y++) {
    const c = fundoClaro(img.px(x, y)) || fundoClaro(img.px(x + 2, y));
    if (c && ini < 0) ini = y;
    if (!c && ini >= 0) { out.push([ini, y - 1]); ini = -1; }
  }
  if (ini >= 0) out.push([ini, yFim - 1]);
  const alturas = out.map(([a, b]) => b - a).sort((a, b) => a - b);
  const tipica = alturas[Math.floor(alturas.length / 2)] ?? 0;
  return out.filter(([a, b]) => b - a >= tipica * 0.5 && b - a >= 8);
}

/** Column limits: x positions that are white in the middle of most rows (white gaps between cells). */
function separadores(img: Img, rows: [number, number][], xIni: number): number[] {
  const mids = rows.map(([a, b]) => [a + (b - a) * 0.3, (a + b) / 2, a + (b - a) * 0.7]);
  const seps: number[] = [];
  let ini = -1;
  for (let x = xIni; x < img.w; x++) {
    const brancos = mids.filter((ys) => ys.every((y) => branco(img.px(x, y)))).length;
    const b = brancos >= Math.max(1, rows.length * 0.6);
    if (b && ini < 0) ini = x;
    if (!b && ini >= 0) {
      if (x - ini <= 30) seps.push((ini + x) / 2);
      else break; // wide white = end of the table
      ini = -1;
    }
    if (ini >= 0 && x - ini > 30) break;
  }
  return seps;
}

/** Widest x interval with no word (between the Etapa and Responsável texts) when the white gap is not visible. */
function vao(ps: Palavra[], xIni: number, xFim: number): number | null {
  if (ps.length < 2) return null;
  const cob = new Uint8Array(Math.ceil(xFim - xIni) + 1);
  for (const p of ps) for (let x = Math.max(0, Math.floor(p.x0 - xIni)); x <= Math.min(cob.length - 1, Math.ceil(p.x1 - xIni)); x++) cob[x] = 1;
  const primeiro = cob.indexOf(1);
  const ultimo = cob.lastIndexOf(1);
  let melhor: [number, number] | null = null;
  let ini = -1;
  for (let x = primeiro; x <= ultimo; x++) {
    if (!cob[x] && ini < 0) ini = x;
    if (cob[x] && ini >= 0) { if (!melhor || x - ini > melhor[1] - melhor[0]) melhor = [ini, x]; ini = -1; }
  }
  return melhor && melhor[1] - melhor[0] > 20 ? xIni + (melhor[0] + melhor[1]) / 2 : null;
}

/** Splits bands that hold more than one row (faint separators in photos), using the "[UF |" line starts. */
function dividir(rows: [number, number][], inicios: Palavra[]): [number, number][] {
  const alt = [...rows.map(([a, b]) => b - a)].sort((a, b) => a - b)[Math.floor(rows.length / 2)] ?? 0;
  const out: [number, number][] = [];
  for (const [a, b] of rows) {
    const ys = inicios.map((p) => p.y0).filter((y) => y >= a - 4 && y <= b).sort((x, y) => x - y);
    if (b - a < alt * 1.5 || ys.length < 2) { out.push([a, b]); continue; }
    let ini = a;
    for (let i = 1; i < ys.length; i++) {
      const corte = Math.round((ys[i] as number) - 6);
      out.push([ini, corte - 1]);
      ini = corte;
    }
    out.push([ini, b]);
  }
  return out;
}

/** "(SE | SEED SE) CNCA…" / "[SE I SEED SE]" → "[SE | SEED SE] CNCA…" (the matcher relies on the brackets). */
export function arrumarNome(s: string): string {
  let t = s.replace(/\s+/g, ' ').trim();
  t = t.replace(/^[\[({|lI1]\s*/, '[').replace(/^\[5/, '[S').replace(/^\[0/, '[O');
  t = t.replace(/^\[([A-Z]{2,3})\]\s*[|Il1!]/, '[$1 |'); // "[RJ] | SME" → "[RJ | SME"
  t = t.replace(/^(\[[^\]]+)\]\s*([A-Z][\w-]{1,10})\]/, '$1 | $2]'); // "[BR | COMO] GIZ]" → "[BR | COMO | GIZ]"
  const m = /^\[([A-Z]{2,3})\s*[|Il1!]\s*([^\]})]+?)\s*[\]})]\s*(.*)$/.exec(t);
  if (m) return `[${m[1]} | ${m[2]?.replace(/\s[Il1!]\s/g, ' | ')}] ${(m[3] ?? '').replace(/\s[Il!]\s/g, ' | ')}`.trim();
  return t;
}

const linhaTexto = (ps: Palavra[]) => {
  const ord = [...ps].sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
  const linhas: Palavra[][] = [];
  for (const p of ord) {
    const l = linhas[linhas.length - 1];
    const ref = l?.[0];
    if (l && ref && Math.abs(ref.y0 - p.y0) < (ref.y1 - ref.y0) * 0.6) l.push(p);
    else linhas.push([p]);
  }
  return linhas.map((l) => l.sort((a, b) => a.x0 - b.x0).map((p) => p.s).join(' ')).join(' ').replace(/\s+/g, ' ').trim();
};

async function lerUma(worker: WorkerT, file: File, n: number): Promise<{ linhas: LinhaPdf[]; aviso: string | null }> {
  const canvas = await carregar(file);
  return analisar(imagemDe(canvas), await ocr(worker, canvas), file.name, n);
}

/** Pure part (pixels + OCR words → rows); kept apart from the DOM so it can be tested outside the browser. */
export function analisar(img: Img, pal: Palavra[], arquivo: string, n: number): { linhas: LinhaPdf[]; aviso: string | null } {
  const file = { name: arquivo };
  const titulo = norm(pal.filter((p) => p.y1 < img.h * 0.25).map((p) => p.s).join(' '));
  if (!/status negocia/.test(titulo)) return { linhas: [], aviso: `${file.name}: não parece um slide “STATUS NEGOCIAÇÕES” (ignorada).` };
  // The header (white on purple) is not read by the OCR: rows start below the title and are found by color.
  const tit = pal.filter((p) => /^(status|negocia)/.test(norm(p.s)));
  const yIni = Math.round(tit.length ? Math.max(...tit.map((p) => p.y1)) + 4 : img.h * 0.12);
  const legPal = pal.filter((p) => norm(p.s).startsWith('expectativ'));
  const yFim = Math.round(legPal.length ? Math.min(...legPal.map((p) => p.y0)) - 4 : img.h);
  const corpo = pal.filter((p) => p.y0 > yIni && p.y1 < yFim);
  const xTexto = corpo.length ? Math.min(...corpo.map((p) => p.x0)) : img.w / 3;

  // Left edge of the table: first x (left of the text) where the vertical scan finds colored rows.
  let rows: [number, number][] = [];
  let xBorda = -1;
  // At least 2 rows (a single tinted spot is usually the title icon); a one-row slide is accepted as a last resort.
  for (const minimo of [2, 1]) {
    for (let x = 2; x < xTexto - 2 && !rows.length; x += 2) {
      const r = faixas(img, x, yIni, yFim).filter(([a, b]) => b - a >= (yFim - yIni) * 0.02);
      if (r.length >= minimo) { rows = r; xBorda = x; }
    }
    if (rows.length) break;
  }
  if (!rows.length) return { linhas: [], aviso: `${file.name}: linhas da tabela não encontradas.` };
  // Second pass well inside the cell padding (left of the text): the table edge is blurry in photos.
  const xDentro = Math.round((xBorda + xTexto) / 2);
  const r2 = faixas(img, xDentro, yIni, yFim).filter(([a, b]) => b - a >= (yFim - yIni) * 0.02);
  if (r2.length >= rows.length) rows = r2;
  const xAmostra = xDentro;
  const legenda = lerLegenda(pal, img);
  const seps = separadores(img, rows, xTexto);
  const s1 = seps[0] ?? img.w / 2;
  const s2 = seps[1] ?? vao(corpo.filter((p) => p.x0 > s1), s1, img.w) ?? Infinity;
  rows = dividir(rows, corpo.filter((p) => p.x0 < s1 && /^[\[({]/.test(p.s) && p.x0 - xTexto < img.w * 0.02));

  const linhas: LinhaPdf[] = [];
  for (const [a, b] of rows) {
    const dentro = pal.filter((p) => { const yc = (p.y0 + p.y1) / 2; return yc >= a && yc <= b; });
    const col = (min: number, max: number) => dentro.filter((p) => { const xc = (p.x0 + p.x1) / 2; return xc >= min && xc < max; });
    const nome = arrumarNome(linhaTexto(col(xBorda, s1)));
    const etapa = linhaTexto(col(s1, s2));
    const responsavel = linhaTexto(col(s2, Infinity));
    if (!nome) continue;
    const cs: RGB[] = [];
    for (let y = a + 2; y <= b - 2; y += Math.max(1, (b - a) / 10)) for (const dx of [0, 2, 4]) {
      const c = img.px(xAmostra + dx, y);
      if (fundoClaro(c)) cs.push(c);
    }
    const cor = mediana(cs);
    let temp: Temp | null = null;
    if (/contrato assinad/.test(norm(etapa)) || (cor && verde(cor))) temp = 'Assinado';
    else if (cor) {
      const m = legenda.map((l) => ({ t: l.temp, d: dist(cor, l.cor) })).sort((x, y) => x.d - y.d)[0];
      if (m && m.d <= 40) temp = m.t;
    }
    linhas.push({ nome, etapa, responsavel, cor: cor ? hexDe(cor) : '', temp, pagina: n, fonte: 'negociacoes', aviso: temp ? null : 'cor não reconhecida' });
  }
  return { linhas, aviso: null };
}

/** Reads every image in order (image number = "pág."); repeated names keep the first one. */
export async function lerImagensPrioridades(files: File[], progresso?: (feitas: number, total: number) => void): Promise<{ linhas: LinhaPdf[]; avisos: string[] }> {
  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker('por');
  await worker.setParameters({ preserve_interword_spaces: '1' });
  const todas: LinhaPdf[] = [];
  const avisos: string[] = [];
  try {
    for (let i = 0; i < files.length; i++) {
      progresso?.(i, files.length);
      const r = await lerUma(worker, files[i] as File, i + 1);
      todas.push(...r.linhas);
      if (r.aviso) avisos.push(r.aviso);
    }
    progresso?.(files.length, files.length);
  } finally {
    await worker.terminate();
  }
  const visto = new Set<string>();
  return { linhas: todas.filter((l) => { const k = norm(l.nome); if (visto.has(k)) return false; visto.add(k); return true; }), avisos };
}
