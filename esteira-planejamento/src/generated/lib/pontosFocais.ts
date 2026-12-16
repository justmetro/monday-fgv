import type { Projeto } from '@generated/lib/format';
import { GROUP_ESTEIRA } from '@generated/lib/grupos';
import { cancelado } from '@generated/lib/filtros';
import { EM_PLANEJAMENTO, EM_REPLANEJAMENTO } from '@generated/lib/status';
import type { AlocDados, Doc } from '@generated/lib/alocacao';
import type { AlocAjuste, AlocPfProjecao } from '@generated/models';

/** Pontos focais da Coordenação de Planejamento (coluna Ponto Focal do 02.01). */
export const PONTOS_FOCAIS = [
  { id: '98028285', nome: 'Mariana Barbosa Silva', curto: 'Mariana' },
  { id: '96236430', nome: 'Arthur de Oliveira Maçaneiro', curto: 'Arthur' },
  { id: '96236432', nome: 'Viviane Pimenta da Silva', curto: 'Viviane' },
] as const;
export type PontoFocal = (typeof PONTOS_FOCAIS)[number];
export const curtoPf = (id: string, nome?: string) => PONTOS_FOCAIS.find((p) => p.id === id)?.curto ?? (nome ?? '').split(' ')[0] ?? id;

/** Limite padrão de projetos em planejamento ao mesmo tempo por ponto focal (ajustável no app). */
export const LIMITE_PF_PADRAO = 6;
/** Contam na carga do ponto focal (planejamento em curso). */
export const ATIVOS_PF = [...EM_PLANEJAMENTO, ...EM_REPLANEJAMENTO, 'Aguardando dependências'];
/** Projetos que ainda vão chegar (temperatura de assinatura). */
export const FILA_PF = ['Temp. 30 a 45 dias', 'Temp. 45 a 60 dias'];

export type SituacaoPf = 'Com vaga' | 'Última vaga' | 'Sem vaga';
export const SITUACAO_COR: Record<SituacaoPf, string> = { 'Com vaga': '--farol-green', 'Última vaga': '--farol-yellow', 'Sem vaga': '--farol-red' };

export const idsPf = (p: Projeto) => (p.pontoFocal ?? []).map((x) => String(x.id));

/** Ponto focal depois da projeção pendente (trocar substitui; adicionar soma). */
export function pfFinal(p: Projeto, x: AlocPfProjecao | null | undefined): string[] {
  const atuais = idsPf(p);
  if (!x) return atuais;
  return x.modo === 'trocar' ? [x.pessoaId] : [...new Set([...atuais, x.pessoaId])];
}

export interface CargaPf {
  pf: PontoFocal;
  limite: number;
  ajuste: Doc<AlocAjuste> | null;
  planejamento: Projeto[];
  replanejamento: Projeto[];
  outrosAtivos: Projeto[];
  fila: Projeto[];
  /** Projeções pendentes que trazem projetos para este ponto focal. */
  entradas: Doc<AlocPfProjecao>[];
  /** Projetos ativos dele que vão para outra pessoa (troca pendente). */
  saidas: { p: Projeto; para: string }[];
  atual: number;
  projetado: number;
  livres: number;
  situacao: SituacaoPf;
}

const situacaoDe = (livres: number): SituacaoPf => (livres >= 2 ? 'Com vaga' : livres === 1 ? 'Última vaga' : 'Sem vaga');

/** Carga de cada ponto focal (só esteira, sem cancelados), já com as projeções pendentes. */
export function montarPontosFocais(base: Projeto[], dados: AlocDados) {
  const esteira = base.filter((p) => p.group?.id === GROUP_ESTEIRA && !cancelado(p));
  const porId = new Map(esteira.map((p) => [p.id, p]));
  const pendentes = dados.pfProjecoes.filter((x) => x.data.status === 'Pendente');
  const pendPorProjeto = new Map(pendentes.map((x) => [x.data.projetoId, x]));
  const cargas: CargaPf[] = PONTOS_FOCAIS.map((pf) => {
    const meus = esteira.filter((p) => idsPf(p).includes(pf.id));
    const ativos = meus.filter((p) => ATIVOS_PF.includes(p.statusPlanejamento ?? ''));
    const ajuste = dados.ajustes.find((a) => a.data.tipo === 'capacidade_pf' && a.data.alvoId === pf.id) ?? null;
    const n = ajuste ? Number(ajuste.data.valor) : NaN;
    const limite = Number.isFinite(n) && n > 0 ? n : LIMITE_PF_PADRAO;
    const entradas = pendentes.filter((x) => x.data.pessoaId === pf.id && !idsPf(porId.get(x.data.projetoId) ?? ({} as Projeto)).includes(pf.id));
    const saidas = ativos.flatMap((p) => {
      const x = pendPorProjeto.get(p.id);
      return x && x.data.modo === 'trocar' && x.data.pessoaId !== pf.id ? [{ p, para: x.data.pessoaNome }] : [];
    });
    // Entram na conta as projeções em projetos que já estão (ou vão estar) em planejamento: ativos e da fila.
    const entradasAtivas = entradas.filter((x) => {
      const st = porId.get(x.data.projetoId)?.statusPlanejamento ?? '';
      return ATIVOS_PF.includes(st);
    }).length;
    const projetado = ativos.length - saidas.length + entradasAtivas;
    const livres = limite - projetado;
    return {
      pf, limite, ajuste,
      planejamento: ativos.filter((p) => EM_PLANEJAMENTO.includes(p.statusPlanejamento ?? '')),
      replanejamento: ativos.filter((p) => EM_REPLANEJAMENTO.includes(p.statusPlanejamento ?? '')),
      outrosAtivos: ativos.filter((p) => !EM_PLANEJAMENTO.includes(p.statusPlanejamento ?? '') && !EM_REPLANEJAMENTO.includes(p.statusPlanejamento ?? '')),
      fila: meus.filter((p) => FILA_PF.includes(p.statusPlanejamento ?? '')),
      entradas, saidas, atual: ativos.length, projetado, livres, situacao: situacaoDe(livres),
    };
  });
  const semPf = esteira.filter((p) => !idsPf(p).length && (ATIVOS_PF.includes(p.statusPlanejamento ?? '') || FILA_PF.includes(p.statusPlanejamento ?? '')));
  return { cargas, semPf, pendentes, pendPorProjeto };
}

export type ModeloPf = ReturnType<typeof montarPontosFocais>;
