// Dados pessoais trocados por marcadores antes de os documentos irem para a IA (não fazem falta para planejar).
const REGRAS: [RegExp, string][] = [
  [/\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/g, '[CNPJ]'],
  [/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, '[CPF]'],
  [/\b[\w.+-]+@[\w-]+(\.[\w-]+)+\b/g, '[E-MAIL]'],
  // Telefone com DDD e hífen: (71) 3115-1234, 71 99999-1234, +55 71 3115-1234
  [/(\+55\s?)?\(?\b\d{2}\)?\s?9?\d{4}-\d{4}\b/g, '[TELEFONE]'],
];

export function mascarar(texto: string): { texto: string; trocas: number } {
  let trocas = 0;
  let t = texto;
  for (const [re, marca] of REGRAS) t = t.replace(re, () => { trocas++; return marca; });
  return { texto: t, trocas };
}
