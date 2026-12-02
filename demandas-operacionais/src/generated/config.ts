export const BOARD_PADRAO = 18424145051;

export const COL = {
  dataSolic: 'date_mm5p68ea',
  responsavel: 'multiple_person_mm5pmqsm',
  pontoFocal: 'multiple_person_mm5zdf5c',
  solicitante: 'text_mm5p8psk',
  emailSolic: 'email_mm5paaza',
  projeto: 'dropdown_mm5prm8c',
  projetoOutro: 'short_texta8xaum3x',
  projetoHist: 'text_mm79nc35',
  cargoSolic: 'color_mm5pbcxy',
  area: 'color_mm5pe116',
  tipoProjetos: 'dropdown_mm5p3gph',
  tipoCorp: 'dropdown_mm5pf6r1',
  vinculoDrh: 'single_selectl63eozo',
  drhClt: 'dropdown_mm5pns5w',
  drhRpa: 'multi_selectjnd9pe83',
  prioridade: 'color_mm5ph9kk',
  status: 'color_mm5p5n76',
  prazo: 'date_mm5pgswh',
  finalizacao: 'date_mm5yv5dv',
  sla: 'formula_mm5yp0yb',
  noPrazo: 'formula_mm5yk6z',
  resumoIa: 'long_text_mm8gme0q',
} as const;

// Nome do(a) colaborador(a) envolvido(a), conforme o ramo do formulário.
export const COLS_COLABORADOR = ['short_text32l8iknm', 'short_textpcccis1t', 'short_textoxcupvud', 'short_text661ov2ku'];

export type Secao = { titulo: string; cols: string[] };

// Seções do formulário. No detalhe só aparecem as seções com algum campo preenchido.
export const SECOES: Secao[] = [
  {
    titulo: 'Solicitante',
    cols: ['text_mm5p8psk', 'email_mm5paaza', 'phone_mm5pw4gs', 'color_mm5pbcxy', 'short_textuqkbfbas', 'dropdown_mm5prm8c', 'short_texta8xaum3x', 'text_mm79nc35'],
  },
  {
    titulo: 'Demanda',
    cols: ['color_mm5pe116', 'dropdown_mm5p3gph', 'dropdown_mm5pf6r1', 'single_selectl63eozo', 'dropdown_mm5pns5w', 'multi_selectjnd9pe83', 'color_mm5ph9kk', 'long_text_mm5p1y8s', 'long_text_mm5p147n', 'link_mm5pqmy0', 'file14uy6qzc', 'text_mm79p528'],
  },
  {
    titulo: 'Contratação',
    cols: ['single_select2sx1g18', 'long_textzh94ceu4', 'short_texti32zm5r3', 'long_textb5kte7qn', 'date_range9p6haj17', 'linkj0y2j8dg'],
  },
  {
    titulo: 'Realocação',
    cols: ['long_textst1kme6u', 'single_selectcbcy1sm', 'short_text32l8iknm', 'emailrlrfe3x5', 'phoned3atvfnm', 'single_selectpwr6l1f', 'date7ukjqhxe', 'short_textvhlryfpb', 'short_textj9c9fhl1', 'single_select04odzyq', 'single_selectncd1wah', 'short_textk8ov0fsy', 'single_selecttcukhxu', 'single_selectsmhsddy', 'short_textiecypr38', 'single_selectz0eh4ns', 'single_selectcemo0un', 'multi_selectze7gnlyu', 'single_selectp6ltunk', 'date_range757glng8'],
  },
  {
    titulo: 'Perfil do(a) colaborador(a)',
    cols: ['multi_selectxx31ohbe', 'short_texttoixecja', 'multi_selectx9mkq6oy', 'short_textnc1iammc', 'multi_selectwfgdu8d4', 'short_textxbo7pxx4', 'long_text9xspvobf', 'long_textf3hj3v4n', 'long_textpgabuukb', 'long_textrhkf3z9x'],
  },
  {
    titulo: 'Progressão',
    cols: ['long_textk4akb877', 'short_textpcccis1t', 'single_selecto5o3c34', 'short_text820a6wa4', 'single_selectdvu18rm', 'short_text58v8b3r9', 'single_selectn292mao', 'short_textfgv6aglz', 'long_textdyaomz09', 'single_selecthwkolra', 'single_selectkgy0fm1', 'long_text5jl689ab', 'single_selectwhscmni', 'single_select6v13nn4', 'single_select1pulx0b', 'single_select79lxmg3', 'single_select57kjc2t', 'short_text8dwl7cq5', 'single_selectsyam7bp', 'single_selectzxxs221', 'single_select3dr20rm', 'short_textsb4ly9oa'],
  },
  {
    titulo: 'Desligamento',
    cols: ['long_textdoqzdjjn', 'single_selectnboijsb', 'short_textoxcupvud', 'short_texthe67gu47', 'single_select555e3ou', 'single_select45pc72x', 'single_selectyjyxrnb'],
  },
  {
    titulo: 'Renovação',
    cols: ['long_textnf21zu99', 'short_text661ov2ku', 'short_textes4v1fsn', 'single_selectw4zo114', 'single_selectftmz0h9', 'short_text22tkd8i7'],
  },
  {
    titulo: 'Outro tipo de solicitação',
    cols: ['long_textczwk3hjm', 'filez2t7rf86', 'link0h1zgooo'],
  },
  {
    titulo: 'Atendimento',
    cols: ['multiple_person_mm5zdf5c', 'date_mm5p68ea', 'date_mm5pgswh', 'date_mm5yv5dv', 'numeric_mm78hycp', 'formula_mm5yp0yb', 'formula_mm5yk6z', 'color_mm8g57gb'],
  },
];

export type Categoria = { id: string; nome: string; grupo: string };

export const CATEGORIAS: Categoria[] = [
  { id: 'contratacao', nome: 'Contratação', grupo: 'Coord. de Planejamento' },
  { id: 'realocacao', nome: 'Realocação', grupo: 'Coord. de Planejamento' },
  { id: 'progressao', nome: 'Progressão', grupo: 'Coord. de Planejamento' },
  { id: 'desligamento', nome: 'Desligamento', grupo: 'Coord. de Planejamento' },
  { id: 'renovacao', nome: 'Renovação', grupo: 'Coord. de Planejamento' },
  { id: 'plan-outro', nome: 'Outros', grupo: 'Coord. de Planejamento' },
  { id: 'monitoramento', nome: 'Monitoramento', grupo: 'Sup. de Projetos' },
  { id: 'projetos-sem-tipo', nome: 'Sem tipo', grupo: 'Sup. de Projetos' },
  { id: 'corporativo', nome: 'Corporativo', grupo: 'Outras áreas' },
  { id: 'drh', nome: 'Pessoas / DRH', grupo: 'Outras áreas' },
  { id: 'sem-area', nome: 'Sem área', grupo: 'Outras áreas' },
];

export function categoriaDe(area: string, tipoProjetos: string): string {
  const t = tipoProjetos.toLowerCase();
  if (area === 'Corporativo') return 'corporativo';
  if (area.startsWith('Superintendência de Pessoas')) return 'drh';
  if (t.includes('contratação')) return 'contratacao';
  if (t.includes('realocação')) return 'realocacao';
  if (t.includes('progressão')) return 'progressao';
  if (t.includes('desligamento')) return 'desligamento';
  if (t.includes('renovação')) return 'renovacao';
  if (t.startsWith('coord. de planejamento')) return 'plan-outro';
  if (t.startsWith('coord. de monitoramento')) return 'monitoramento';
  if (area === 'Superintendência de Projetos') return 'projetos-sem-tipo';
  return 'sem-area';
}

export const STATUS_ABERTOS = ['Recebida', 'Em Validação', 'Em Andamento', 'Parado'];
export const STATUS_FECHADOS = ['Concluída', 'Cancelada'];
