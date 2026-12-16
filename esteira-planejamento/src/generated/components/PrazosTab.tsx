import { TabelaScroll } from '@generated/components/TabelaScroll';
import { NomeLink } from '@generated/components/NomeLink';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { getAvanco } from '@generated/server/projetos';
import type { Avanco } from '@generated/server/base-dados';
import { cn } from '@lib/utils';
import { type Projeto, codigoDe, gerenteDe, fmtDate, DASH, assinado } from '@generated/lib/format';
import { type Etapa, etapasDe, severidade, proximoPrazo } from '@generated/lib/farol';
import { Panel, EmptyState, StatusPill, InfoDica, useAberto } from '@generated/components/ui-bits';
import { isInativo } from '@generated/lib/board-options';
import { emPlanejamento, emReplanejamento, EM_PLANEJAMENTO, EM_REPLANEJAMENTO } from '@generated/lib/status';
import { ResumoRelatorio } from '@generated/components/ResumoRelatorio';

type Filtro = 'todos' | 'atrasado' | 'vence';
const PAGE = 60;

const COR: Record<Etapa['farol'], string> = {
  atrasado: 'hsl(var(--danger))', vence: 'hsl(var(--warning))', noPrazo: 'hsl(var(--success))',
  aberto: 'hsl(var(--info))', inativo: 'hsl(var(--fg-subtle))', semData: 'hsl(var(--fg-subtle))',
};

function AvancoCell({ a, carregando }: { a: Avanco | undefined; carregando: boolean }) {
  if (carregando) return <td className="px-3 py-3 align-middle text-[11px] text-muted-foreground">…</td>;
  if (!a || !a.total) return <td className="px-3 py-3 align-middle text-muted-foreground">{DASH}</td>;
  const pct = a.pct ?? 0;
  return (
    <td className="px-3 py-3 align-middle" title={`${a.concluidos} de ${a.total} subitens concluídos`}>
      <span className="tnum text-[13px] text-foreground">{pct}%</span>
      <div className="mt-1 h-1 w-full max-w-20 overflow-hidden rounded-full bg-[hsl(var(--surface-3))]">
        <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
      </div>
    </td>
  );
}

/** Prazo em destaque e uma linha curta de situação (concluído, atrasado, vence…). */
function EtapaCell({ e }: { e: Etapa }) {
  const texto = e.conclusao ? `${e.farol === 'atrasado' ? 'concluído fora do prazo' : 'concluído'} ${fmtDate(e.conclusao)}` : e.detalhe;
  return (
    <td className="px-3 py-3 align-middle">
      <span className="tnum block text-[13px] text-foreground">{fmtDate(e.prazo)}</span>
      <span className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
        <span className="size-1.5 shrink-0 rounded-full" style={{ background: COR[e.farol] }} aria-hidden />
        <span className="truncate">{texto}</span>
      </span>
    </td>
  );
}

export function TagAssinatura({ p }: { p: Projeto }) {
  const ok = assinado(p);
  return (
    <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium',
      ok ? 'bg-[hsl(var(--success-soft))] text-[hsl(var(--success))]' : 'bg-[hsl(var(--surface-3))] text-muted-foreground')}>
      {ok ? 'Assinado' : 'Não assinado'}
    </span>
  );
}

const pfDe = (p: Projeto) => (p.pontoFocal ?? []).map((x) => x.name?.split(' ')[0]).filter(Boolean).join(', ');

export function PrazosTab({ items, esteira, concluidos, onOpen, recarga = 0 }: { items: Projeto[]; esteira: Projeto[]; concluidos: Projeto[]; onOpen: (p: Projeto) => void; recarga?: number }) {
  const [visao, setVisao] = useState<'farois' | 'relatorio'>('farois');
  const [filtro, setFiltro] = useState<Filtro>('todos');
  const [visiveis, setVisiveis] = useState(PAGE);
  const abPlan = useAberto('prazos:planejamento');
  const abReplan = useAberto('prazos:replanejamento');
  const abOutros = useAberto('prazos:outros', false);
  const [avanco, setAvanco] = useState<Record<string, Avanco> | null>(null);
  useEffect(() => {
    let vivo = true;
    getAvanco({ data: { force: recarga > 0 } })
      .then((r) => { if (vivo) setAvanco(r ?? {}); })
      .catch((e: unknown) => { console.error('Erro ao carregar avanço', e); if (vivo) setAvanco((a) => a ?? {}); });
    return () => { vivo = false; };
  }, [recarga]);

  const linhas = useMemo(() => {
    return items
      .map((p) => {
        // Dimensionamento saiu da aba: só Planejamento e Registro SGI.
        const etapas = etapasDe(p).filter((e) => e.key !== 'dim');
        const inativo = isInativo(p.statusPlanejamento);
        return { p, etapas, inativo, sev: severidade(etapas, inativo), prox: proximoPrazo(etapas) };
      })
      .sort((a, b) => b.sev - a.sev || a.prox - b.prox || a.p.name.localeCompare(b.p.name, 'pt-BR'));
  }, [items]);

  const casa = (l: (typeof linhas)[number], f: 'atrasado' | 'vence') => !l.inativo && l.etapas.some((e) => e.farol === f && !e.conclusao);
  const filtradas = linhas.filter((l) => (filtro === 'todos' ? true : casa(l, filtro)));
  const nAtraso = linhas.filter((l) => casa(l, 'atrasado')).length;
  const nVence = linhas.filter((l) => casa(l, 'vence')).length;
  const grupos = [
    { k: 'plan', titulo: 'Planejamento', regra: EM_PLANEJAMENTO.join(', '), ab: abPlan, linhas: filtradas.filter((l) => emPlanejamento(l.p.statusPlanejamento)) },
    { k: 'replan', titulo: 'Replanejamento', regra: EM_REPLANEJAMENTO.join(', '), ab: abReplan, linhas: filtradas.filter((l) => emReplanejamento(l.p.statusPlanejamento)) },
    { k: 'outros', titulo: 'Outros status', regra: 'Instrumento concluído, temperatura, aguardando dependências, pausados e finalizados (pelo Recorte).', ab: abOutros,
      linhas: filtradas.filter((l) => !emPlanejamento(l.p.statusPlanejamento) && !emReplanejamento(l.p.statusPlanejamento)) },
  ];
  const abertas = grupos.flatMap((g) => (g.ab.aberto ? g.linhas.map((l) => ({ l, g })) : []));
  const mostradas = new Set(abertas.slice(0, visiveis).map((x) => x.l.p.id));

  const trocaVisao = (
    <fieldset className="m-0 flex w-fit items-center gap-0.5 rounded-full bg-[hsl(var(--surface-3))] p-1">
      <legend className="sr-only">Visão</legend>
      {([['farois', 'Prazos'], ['relatorio', 'Resumo para o relatório mensal']] as const).map(([k, l]) => (
        <button key={k} type="button" aria-pressed={visao === k} onClick={() => setVisao(k)}
          className={cn('h-11 rounded-full px-3.5 text-[13px] font-medium transition-colors duration-150 md:h-8', visao === k ? 'bg-card text-foreground shadow-[var(--shadow-pill)]' : 'text-muted-foreground hover:text-foreground')}>
          {l}
        </button>
      ))}
    </fieldset>
  );

  if (visao === 'relatorio') {
    return <div className="flex flex-col gap-4">{trocaVisao}<ResumoRelatorio esteira={esteira} concluidos={concluidos} avanco={avanco} /></div>;
  }
  if (!items.length) {
    return <div className="flex flex-col gap-4">{trocaVisao}<EmptyState title="Nenhum projeto para listar" hint="Ajuste os filtros do topo." /></div>;
  }

  const chip = (k: Filtro, label: string, n: number) => (
    <button type="button" aria-pressed={filtro === k} onClick={() => { setFiltro(k); setVisiveis(PAGE); }}
      className={cn('inline-flex h-11 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium transition-colors duration-150 md:h-8',
        filtro === k ? 'bg-foreground text-background' : 'bg-[hsl(var(--surface-2))] text-foreground hover:bg-[hsl(var(--surface-3))]')}>
      {label}<span className="tnum opacity-60">{n}</span>
    </button>
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {trocaVisao}
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar por prazo">
          {chip('todos', 'Todos', linhas.length)}
          {chip('atrasado', 'Com atraso', nAtraso)}
          {chip('vence', 'Vence em 7 dias', nVence)}
          <InfoDica texto="Atraso e vencimento olham a conclusão do planejamento e o prazo de registro no SGI de projetos ativos, sem etapa concluída." />
        </div>
      </div>

      <Panel>
        <TabelaScroll>
          <table className="w-full min-w-[860px] border-collapse text-left text-[13px]">
            <thead className="sticky top-0 bg-card text-[12px] text-muted-foreground">
              <tr className="border-b border-border">
                <th className="px-4 py-2.5 font-medium">Projeto</th>
                <th className="w-[9%] px-3 py-2.5 font-medium">Avanço</th>
                <th className="w-[13%] px-3 py-2.5 font-medium">Data de assinatura</th>
                <th className="w-[19%] px-3 py-2.5 font-medium">Conclusão do planejamento</th>
                <th className="w-[19%] px-3 py-2.5 font-medium">Prazo de registro no SGI</th>
              </tr>
            </thead>
            <tbody>
              {grupos.filter((g) => g.linhas.length > 0).map((g) => (
                <Fragment key={g.k}>
                  <tr className="border-b border-border bg-[hsl(var(--surface-2))]">
                    <td colSpan={5} className="px-3 py-1">
                      <button type="button" onClick={g.ab.alternar} aria-expanded={g.ab.aberto} title={g.regra}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-[var(--radius-sm)] px-1 text-left text-[13px] font-semibold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:min-h-8">
                        <ChevronRight className={cn('size-4 shrink-0 text-muted-foreground transition-transform duration-150', g.ab.aberto && 'rotate-90')} aria-hidden />
                        {g.titulo} <span className="tnum font-normal text-muted-foreground">{g.linhas.length}</span>
                      </button>
                    </td>
                  </tr>
                  {g.ab.aberto && g.linhas.filter((l) => mostradas.has(l.p.id)).map(({ p, etapas }) => {
                    const pf = pfDe(p);
                    return (
                      <tr key={p.id} data-item-id={p.id} onClick={() => onOpen(p)}
                        className="cursor-pointer border-b border-border transition-colors duration-150 last:border-b-0 hover:bg-[hsl(var(--surface-2))]">
                        <td className="max-w-[380px] px-4 py-3 align-middle">
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="font-mono-code shrink-0 text-[11px] text-muted-foreground">{codigoDe(p) ?? ''}</span>
                            <NomeLink p={p} className="text-[13px]" />
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <StatusPill label={p.statusPlanejamento} />
                            <TagAssinatura p={p} />
                            <span className="truncate text-[12px] text-muted-foreground" title={`Gerente: ${gerenteDe(p)}${pf ? ` · Ponto focal: ${pf}` : ''}`}>
                              {gerenteDe(p)}{pf ? ` · PF ${pf}` : ''}
                            </span>
                          </div>
                        </td>
                        <AvancoCell a={avanco?.[String(p.id)]} carregando={avanco === null} />
                        <td className="tnum px-3 py-3 align-middle text-foreground">{fmtDate(p.dataDeAssinatura)}</td>
                        {etapas.map((e) => <EtapaCell key={e.key} e={e} />)}
                      </tr>
                    );
                  })}
                </Fragment>
              ))}
            </tbody>
          </table>
          {filtradas.length === 0 && <EmptyState title="Nenhum projeto nesse filtro" hint="Volte para “Todos”." />}
        </TabelaScroll>
        {abertas.length > visiveis && (
          <div className="flex items-center justify-between border-t border-border px-4 py-2 text-xs text-muted-foreground">
            <span className="tnum">Exibindo {visiveis} de {abertas.length}</span>
            <button type="button" onClick={() => setVisiveis((v) => v + PAGE)} className="h-11 rounded-full bg-[hsl(var(--surface-2))] px-3 text-[13px] text-foreground hover:bg-[hsl(var(--surface-3))] md:h-8">
              Mostrar mais
            </button>
          </div>
        )}
      </Panel>
    </div>
  );
}
