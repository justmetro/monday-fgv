// Extração do texto dos documentos no navegador (PDF com pdf.js, DOCX com mammoth, TXT direto).
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export const TIPOS_DOC = ['TR', 'Contrato', 'Termo Aditivo', 'Proposta', 'ETP', 'Minuta de escopo', 'Orçamento', 'Planejamento anterior', 'Anexo', 'Pasta de Negócios', 'Outro'] as const;

export const ACEITOS = '.pdf,.docx,.txt,.md,.xlsx,.xls,.csv,.pptx';

export interface DocLocal {
  chave: string; arquivo: File; nome: string; tipo: string;
  estado: 'lendo' | 'ok' | 'erro'; texto: string; paginas: number; erro?: string; semTexto?: boolean;
}

export function adivinharTipo(nome: string): string {
  const n = nome.toLowerCase();
  if (/\btr\b|termo.?de.?refer/.test(n)) return 'TR';
  if (/aditivo/.test(n) && !/\.(xlsx|xls|csv)$/.test(n)) return 'Termo Aditivo';
  if (/planejamento|\beap\b|dimensionamento/.test(n)) return 'Planejamento anterior';
  if (/contrato|termo.?de.?colabora|conv[eê]nio/.test(n)) return 'Contrato';
  if (/proposta/.test(n)) return 'Proposta';
  if (/\betp\b|estudo.?t[eé]cnico/.test(n)) return 'ETP';
  if (/minuta/.test(n)) return 'Minuta de escopo';
  if (/or[cç]amento|planilha/.test(n)) return 'Orçamento';
  if (/anexo/.test(n)) return 'Anexo';
  return 'Outro';
}

async function textoPdf(buf: ArrayBuffer): Promise<{ texto: string; paginas: number }> {
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(buf), isEvalSupported: false }).promise;
  const partes: string[] = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const tc = await page.getTextContent();
    let linha = '';
    let ultimoY: number | null = null;
    const linhas: string[] = [];
    for (const it of tc.items as any[]) {
      if (!('str' in it)) continue;
      const y = Math.round(it.transform?.[5] ?? 0);
      if (ultimoY !== null && Math.abs(y - ultimoY) > 3) { linhas.push(linha.trim()); linha = ''; }
      linha += (linha && !linha.endsWith(' ') && !it.str.startsWith(' ') ? ' ' : '') + it.str;
      ultimoY = y;
      if (it.hasEOL) { linhas.push(linha.trim()); linha = ''; ultimoY = null; }
    }
    if (linha.trim()) linhas.push(linha.trim());
    partes.push(`[página ${p}]\n${linhas.filter(Boolean).join('\n')}`);
    page.cleanup();
  }
  await pdf.destroy();
  return { texto: partes.join('\n\n'), paginas: pdf.numPages };
}

async function textoDocx(buf: ArrayBuffer): Promise<string> {
  const mammoth: any = await import('mammoth/mammoth.browser');
  const r = await (mammoth.default ?? mammoth).extractRawText({ arrayBuffer: buf });
  return String(r.value ?? '');
}

/** Planilha: cada aba visível vira um bloco CSV, sem linhas vazias e sem colunas vazias no fim. */
async function textoPlanilha(buf: ArrayBuffer): Promise<{ texto: string; paginas: number }> {
  const XLSX: any = await import('xlsx');
  const wb = XLSX.read(new Uint8Array(buf), { type: 'array', cellDates: true });
  const ocultas = new Set((wb.Workbook?.Sheets ?? []).filter((x: any) => x.Hidden).map((x: any) => x.name));
  const partes: string[] = [];
  for (const nome of wb.SheetNames as string[]) {
    if (ocultas.has(nome)) continue;
    const csv: string = XLSX.utils.sheet_to_csv(wb.Sheets[nome], { blankrows: false, rawNumbers: true, dateNF: 'dd/mm/yyyy' });
    const linhas = csv.split('\n').map((l) => l.replace(/,+$/, '')).filter((l) => l.replace(/[,\s]/g, ''));
    if (linhas.length) partes.push(`[aba ${nome}]\n${linhas.join('\n')}`);
  }
  return { texto: partes.join('\n\n'), paginas: partes.length };
}

/** PowerPoint: texto de cada slide, na ordem. */
async function textoPptx(buf: ArrayBuffer): Promise<{ texto: string; paginas: number }> {
  const JSZip: any = (await import('jszip')).default;
  const zip = await JSZip.loadAsync(buf);
  const slides = Object.keys(zip.files).filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f)).sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]));
  const partes: string[] = [];
  for (const [i, f] of slides.entries()) {
    const xml: string = await zip.file(f).async('string');
    const paragrafos = xml.split(/<\/a:p>/).map((p) => [...p.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => m[1]).join('')).map((t) => t.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").trim()).filter(Boolean);
    if (paragrafos.length) partes.push(`[slide ${i + 1}]\n${paragrafos.join('\n')}`);
  }
  return { texto: partes.join('\n\n'), paginas: slides.length };
}

export async function lerArquivo(f: File): Promise<{ texto: string; paginas: number }> {
  const buf = await f.arrayBuffer();
  const n = f.name.toLowerCase();
  if (n.endsWith('.pdf')) return textoPdf(buf);
  if (n.endsWith('.docx')) return { texto: await textoDocx(buf), paginas: 0 };
  if (n.endsWith('.txt') || n.endsWith('.md')) return { texto: new TextDecoder().decode(buf), paginas: 0 };
  if (/\.(xlsx|xls|csv)$/.test(n)) return textoPlanilha(buf);
  if (n.endsWith('.pptx')) return textoPptx(buf);
  throw new Error('Formato não suportado. Envie PDF, DOCX, XLSX, CSV, PPTX ou TXT.');
}

export function paraBase64(f: File): Promise<string> {
  return new Promise((ok, falha) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(',')[1] ?? '');
    r.onerror = () => falha(r.error);
    r.readAsDataURL(f);
  });
}
