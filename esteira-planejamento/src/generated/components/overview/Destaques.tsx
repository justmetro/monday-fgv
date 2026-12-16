import { useMemo, useState, type ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { cn } from '@lib/utils';
import { type Projeto, codigoDe, tituloDe, gerenteDe, fmtInt, fmtBRLCompact, fmtDate, toDate } from '@generated/lib/format';
import { etapasDe, type Etapa } from '@generated/lib/farol';
import { parDe, semOrcamentoEm, foraDoTotalPorStatus } from '@generated/lib/finance';
import { corDe, emPlanejamento, EM_PLANEJAMENTO } from '@generated/lib/status';
import type { Datum } from '@generated/components/charts';
import { InfoDica } from '@generated/components/ui-bits';
import { useAbrirProjeto } from '@generated/components/AbrirProjeto';

export interface ListaDrill { titulo: string; subtitulo: string; projetos: Projeto[] }

type Filtro = 'acao' | 'atrasados' | 'vence' | 'todos';

/** Prazo anterior ao Início Planejamento: quase sempre erro de digitação no 02.01. */
export function prazoAntesDoInicio(p: Projeto, prazo: Date | null): boolean {
  const ini = toDate(p.incioPlanejamento);
  return !!(ini && prazo && prazo.getTime() < ini.getTime());
}

interface Linha { p: Projeto; plan: Etapa }

interface Props {
  items: Projeto[];
  status: Datum[];
  abrirStatus: (label: string) => void;
  abrirLista: (l: ListaDrill) => void;
}

const ESCOPO = EM_PLANEJAMENTO.join(', ');
export const cardCls = 'rounded-[var(--radius-xl)] border border-border bg-card shadow-[var(--shadow-card)]';

function Numero({ titulo, valor, sub, cor, onClick, dica }: { titulo: string; valor: ReactNode; sub: string; cor?: string; onClick?: () => void; dica?: string }) {
  const corpo = (
    <>
      <span className="flex items-center justify-between gap-2 text-[13px] font-medium text-muted-foreground">
        <span className="flex items-center gap-1">{titulo}{dica && <InfoDica texto={dica} />}</span>
        {onClick && <ChevronRight className="size-4 opacity-60" aria-hidden />}
      </span>
      <span className="tnum text-[40px] font-semibold leading-none tracking-[-0.035em]" style={{ color: cor }}>{valor}</span>
      <span className="text-[12px] text-muted-foreground">{sub}</span>
    </>
  );
  const cls = cn(cardCls, 'flex min-w-0 flex-col justify-between gap-3 px-5 py-4 text-left');
  return onClick ? (
    <button type="button" onClick={onClick} className={cn(cls, 'transition-colors duration-150 hover:border-[hsl(var(--border-strong))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring')}>{corpo}</button>
  ) : <article className={cls}>{corpo}</article>;
}

/**
 * Topo da Visão geral: projetos na esteira, atrasados, vencendo em 7 dias e saldo total (os três últimos só com
 * Pré-planejamento, Em andamento e Em revisão), status da esteira e a lista de próximos prazos de conclusão.
 */
export function Destaques({ items, status, abrirStatus, abrirLista }: Props) {
  const [filtro, setFiltro] = useState<Filtro>('acao');
  const abrirProjeto = useAbrirProjeto();

  const d = useMemo(() => {
    const abertos: Linha[] = [];
    const semOrc: Projeto[] = [];
    let saldo = 0;
    let nPlan = 0;
    for (const p of items) {
      if (!emPlanejamento(p.statusPlanejamento)) continue;
      nPlan++;
      const plan = etapasDe(p)[0];
      if (!plan.conclusao) abertos.push({ p, plan });
      if (!foraDoTotalPorStatus(p)) {
        if (semOrcamentoEm(p, 'total')) semOrc.push(p);
        else saldo += parDe(p, 'total').saldo ?? 0;
      }
    }
    abertos.sort((a, b) => (a.plan.diasParaPrazo ?? 1e9) - (b.plan.diasParaPrazo ?? 1e9));
    const atrasados = abertos.filter((l) => l.plan.farol === 'atrasado');
    const vence = abertos.filter((l) => l.plan.farol === 'vence');
    return { abertos, acao: [...atrasados, ...vence], atrasados, vence, semOrc, saldo, nPlan };
  }, [items]);

  const listas: Record<Filtro, { linhas: Linha[]; vazio: string }> = {
    acao: { linhas: d.acao, vazio: 'Nada atrasado nem vencendo nos próximos 7 dias.' },
    atrasados: { linhas: d.atrasados, vazio: 'Nenhum planejamento atrasado.' },
    vence: { linhas: d.vence, vazio: 'Nada vence nos próximos 7 dias.' },
    todos: { linhas: d.abertos, vazio: 'Nenhum planejamento em aberto.' },
  };
  const atual = listas[filtro];
  const visiveis = atual.linhas.slice(0, 7);
  const lista = (titulo: string, projetos: Projeto[]) => abrirLista({ titulo, subtitulo: 'Prazo de conclusão do planejamento', projetos });
  const comDados = status.filter((s) => s.value > 0);
  const max = Math.max(1, ...comDados.map((s) => s.value));
  const chips: { id: Filtro; label: string; n: number }[] = [
    { id: 'acao', label: 'Exigem ação', n: d.acao.length },
    { id: 'atrasados', label: 'Atrasados', n: d.atrasados.length },
    { id: 'vence', label: 'Vencem em 7 dias', n: d.vence.length },
    { id: 'todos', label: 'Todos em aberto', n: d.abertos.length },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Numero titulo="Projetos na esteira" valor={fmtInt(items.length)} sub={`${fmtInt(d.nPlan)} em planejamento agora`}
          dica={`Projetos do grupo Esteira com os filtros do topo. “Em planejamento” = ${ESCOPO}.`} />
        <Numero titulo="Atrasados" valor={fmtInt(d.atrasados.length)} cor={d.atrasados.length ? 'hsl(var(--danger))' : undefined}
          sub="prazo de conclusão vencido" dica={`Só ${ESCOPO}, sem Conclusão do Planejamento e com o prazo já passado.`}
          onClick={() => lista('Planejamento atrasado', d.atrasados.map((l) => l.p))} />
        <Numero titulo="Vencem em 7 dias" valor={fmtInt(d.vence.length)} cor={d.vence.length ? 'hsl(var(--warning))' : undefined}
          sub="conclusão do planejamento" dica={`Só ${ESCOPO}, com prazo de conclusão entre hoje e os próximos 7 dias.`}
          onClick={() => lista('Vencem em até 7 dias', d.vence.map((l) => l.p))} />
        <Numero titulo="Saldo total" valor={fmtBRLCompact(d.saldo)} cor={d.saldo < 0 ? 'hsl(var(--danger))' : undefined}
          sub={d.semOrc.length ? `${fmtInt(d.semOrc.length)} sem orçamento` : 'equipe + insumos'}
          dica={`Orçado − planejado (equipe + insumos) dos projetos em ${ESCOPO}. Projetos sem orçamento ficam fora da soma.`}
          onClick={d.semOrc.length ? () => lista('Sem orçamento', d.semOrc) : undefined} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <section className={cn(cardCls, 'flex min-w-0 flex-col gap-3 px-5 py-4')} aria-label="Status do planejamento">
          <h2 className="text-[15px] font-semibold text-foreground">Status na esteira</h2>
          <ul className="flex flex-col gap-0.5">
            {comDados.map((s) => (
              <li key={s.label}>
                <button type="button" onClick={() => abrirStatus(s.label)}
                  className="grid w-full grid-cols-[minmax(0,160px)_minmax(0,1fr)_32px] items-center gap-3 rounded-[var(--radius-sm)] px-2 py-1.5 text-left text-[13px] transition-colors duration-150 hover:bg-[hsl(var(--surface-2))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <span className="truncate text-foreground" title={s.label}>{s.label}</span>
                  <span className="h-2 overflow-hidden rounded-full bg-[hsl(var(--surface-3))]">
                    <span className="block h-full rounded-full" style={{ width: `${(s.value / max) * 100}%`, background: s.color ?? corDe(s.label) }} />
                  </span>
                  <span className="tnum text-right font-semibold text-foreground">{fmtInt(s.value)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section aria-label="Próximos prazos" className={cn(cardCls, 'flex min-w-0 flex-col py-3')}>
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 pb-2">
            <h2 className="flex items-center gap-1 text-[15px] font-semibold text-foreground">Próximos prazos de conclusão
              <InfoDica texto={`Prazo de conclusão do planejamento dos projetos em ${ESCOPO}, do mais próximo (ou mais atrasado) para o mais distante.`} />
            </h2>
            {atual.linhas.length > visiveis.length && (
              <button type="button" onClick={() => lista('Próximos prazos', atual.linhas.map((l) => l.p))}
                className="rounded-[var(--radius-sm)] px-1.5 py-1 text-[13px] font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                Ver todos ({fmtInt(atual.linhas.length)})
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5 px-5 pb-2" role="group" aria-label="Filtro da lista">
            {chips.map((c) => (
              <button key={c.id} type="button" aria-pressed={filtro === c.id} onClick={() => setFiltro(c.id)}
                className={cn('inline-flex h-11 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:h-8',
                  filtro === c.id ? 'bg-foreground text-background' : 'bg-[hsl(var(--surface-2))] text-foreground hover:bg-[hsl(var(--surface-3))]')}>
                {c.label}<span className="tnum opacity-60">{fmtInt(c.n)}</span>
              </button>
            ))}
          </div>
          {visiveis.length === 0 ? (
            <p className="px-5 py-4 text-[13px] text-muted-foreground">{atual.vazio}</p>
          ) : (
            <ul className="divide-y divide-border">
              {visiveis.map(({ p, plan }) => {
                const cor = plan.farol === 'atrasado' ? 'hsl(var(--danger))' : plan.farol === 'vence' ? 'hsl(var(--warning))' : 'hsl(var(--muted-foreground))';
                return (
                  <li key={p.id}>
                    <button type="button" onClick={() => (abrirProjeto ? abrirProjeto(p) : lista(tituloDe(p), [p]))}
                      className="flex w-full items-center gap-3 px-5 py-2.5 text-left transition-colors duration-150 hover:bg-[hsl(var(--surface-2))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
                      <span className="size-2 shrink-0 rounded-full" style={{ background: corDe(p.statusPlanejamento) }} title={p.statusPlanejamento ?? ''} aria-hidden />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-[14px] font-medium text-foreground">{tituloDe(p)}</span>
                        <span className="truncate text-[12px] text-muted-foreground">{[codigoDe(p), p.statusPlanejamento, gerenteDe(p)].filter(Boolean).join(' · ')}</span>
                      </span>
                      <span className="flex shrink-0 flex-col items-end">
                        <span className="tnum text-[14px] font-semibold text-foreground">{fmtDate(plan.prazo)}</span>
                        <span className="text-[12px]" style={{ color: cor }}>{plan.detalhe}</span>
                        {prazoAntesDoInicio(p, plan.prazo) && <span className="text-[11px] text-[hsl(var(--warning))]" title="O prazo é anterior ao Início Planejamento. Confira a data no 02.01.">prazo antes do início</span>}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
