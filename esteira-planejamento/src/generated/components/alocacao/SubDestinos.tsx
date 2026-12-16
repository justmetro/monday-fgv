import { TabelaScroll } from '@generated/components/TabelaScroll';
import { useEffect, useMemo, useState } from 'react';
import { cn } from '@lib/utils';
import { codigoDe, DASH, tituloDe } from '@generated/lib/format';
import { TEMP_ORDEM, TEMP_COR, casaDestino, rotuloDestino, type Destino } from '@generated/lib/alocacao';
import { idsPf } from '@generated/lib/pontosFocais';
import { EmptyState, StatusPill, InfoDica } from '@generated/components/ui-bits';
import { Th, tabelaCls, theadCls, trCls, useOrdenacao } from '@generated/components/alocacao/cards';
import { DOT } from '@generated/components/alocacao/cores';
import { type AlocCtx, TempSel, ordemTemp } from '@generated/components/alocacao/ctx';
import { DestinoGerentes } from '@generated/components/alocacao/DestinoGerentes';
import { DestinoSheet } from '@generated/components/alocacao/DestinoSheet';
import { PfDestino } from '@generated/components/alocacao/PfDestino';
import { TagAssinatura } from '@generated/components/PrazosTab';

type Recorte = 'todos' | 'semGerente' | 'comGerente' | 'semPf' | 'pendentes';
type K = 'projeto' | 'temp' | 'gerentes' | 'pf';

const RECORTES: { k: Recorte; label: string }[] = [
  { k: 'todos', label: 'Todos' }, { k: 'semGerente', label: 'Sem gerente' }, { k: 'comGerente', label: 'Com gerente' },
  { k: 'semPf', label: 'Sem ponto focal' }, { k: 'pendentes', label: 'Com mudança pendente' },
];

/**
 * Projetos destino: qualquer projeto da alocação (com ou sem gerente). Em cada linha dá para mudar a temperatura
 * (inclusive Reforço imediato e Mudança de gestão), projetar gerente (novo, reforço ou troca) e ponto focal.
 * Tudo fica no app até a Validação.
 */
export function SubDestinos({ ctx }: { ctx: AlocCtx }) {
  const { modelo, q, reportarContagem, pf } = ctx;
  const [recorte, setRecorte] = useState<Recorte>('todos');
  const [temps, setTemps] = useState<Set<string>>(new Set());
  const [aberto, setAberto] = useState<string | null>(null);
  const busca = useMemo(() => modelo.destinos.filter((d) => casaDestino(q, d)), [modelo.destinos, q]);
  const semPf = (d: Destino) => !idsPf(d.p).length && !pf.pendPorProjeto.has(d.p.id);
  const pendente = (d: Destino) => d.projecoes.length > 0 || pf.pendPorProjeto.has(d.p.id);
  const porRecorte = busca.filter((d) => recorte === 'todos' ? true : recorte === 'semGerente' ? !d.comGerente : recorte === 'comGerente' ? d.comGerente : recorte === 'semPf' ? semPf(d) : pendente(d));
  const lista = temps.size ? porRecorte.filter((d) => temps.has(d.temp.valor)) : porRecorte;
  const ord = useOrdenacao(lista, {
    projeto: (d: Destino) => tituloDe(d.p),
    temp: (d: Destino) => ordemTemp(d.temp.valor),
    gerentes: (d: Destino) => [...(d.p.gerente?.linkedItems ?? []).map((l) => l.name), ...d.projecoes.map((x) => rotuloDestino(x.data))].join(', ') || null,
    pf: (d: Destino) => (d.p.pontoFocal ?? []).map((x) => x.name).join(', ') || null,
  } as Record<K, (d: Destino) => string | number | null>, { key: 'temp', dir: 'asc' });
  useEffect(() => { reportarContagem('destinos', lista.length); }, [reportarContagem, lista.length]);
  const contaTemp = (t: string) => porRecorte.filter((d) => d.temp.valor === t).length;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Recorte">
        {RECORTES.map((r) => {
          const n = busca.filter((d) => r.k === 'todos' ? true : r.k === 'semGerente' ? !d.comGerente : r.k === 'comGerente' ? d.comGerente : r.k === 'semPf' ? semPf(d) : pendente(d)).length;
          return (
            <button key={r.k} type="button" aria-pressed={recorte === r.k} onClick={() => setRecorte(r.k)}
              className={cn('inline-flex h-11 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium md:h-8',
                recorte === r.k ? 'bg-foreground text-background' : 'bg-[hsl(var(--surface-2))] text-foreground hover:bg-[hsl(var(--surface-3))]')}>
              {r.label}<span className="tnum opacity-60">{n}</span>
            </button>
          );
        })}
        <InfoDica texto="Qualquer projeto da alocação (respeita “Somente ativos” e a busca). Mudar temperatura, gerente ou ponto focal aqui não grava nada no 02.01: gerente e ponto focal vão para a Validação." />
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12px]" role="group" aria-label="Filtrar por temperatura">
        {TEMP_ORDEM.filter((t) => contaTemp(t) > 0).map((t) => (
          <button key={t} type="button" aria-pressed={temps.has(t)} onClick={() => setTemps((s) => { const n = new Set(s); if (n.has(t)) n.delete(t); else n.add(t); return n; })}
            className={cn('inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 md:min-h-7', temps.has(t) ? 'bg-[hsl(var(--accent-soft))] text-foreground' : 'text-muted-foreground hover:text-foreground')}>
            <span className={cn('size-2 rounded-full', DOT[TEMP_COR[t]])} aria-hidden />{t}<span className="tnum">{contaTemp(t)}</span>
          </button>
        ))}
        {temps.size > 0 && <button type="button" onClick={() => setTemps(new Set())} className="text-primary hover:underline">limpar</button>}
      </div>

      {lista.length === 0 ? <EmptyState title="Nenhum projeto" hint="Ajuste a busca, o recorte ou a temperatura." /> : (
        <section className="rounded-[var(--radius-xl)] border border-border bg-card shadow-[var(--shadow-card)]">
          <TabelaScroll>
            <table className={tabelaCls}>
              <thead className={theadCls}>
                <tr>
                  <Th k="projeto" label="Projeto" sort={ord.sort} setSort={ord.setSort} />
                  <Th k="temp" label="Temperatura" sort={ord.sort} setSort={ord.setSort} />
                  <Th k="gerentes" label="Gerente" sort={ord.sort} setSort={ord.setSort} />
                  <Th k="pf" label="Ponto focal" sort={ord.sort} setSort={ord.setSort} />
                </tr>
              </thead>
              <tbody>
                {ord.ordenadas.map((d) => (
                  <tr key={d.p.id} data-item-id={d.p.id} className={trCls}>
                    <td className="max-w-[380px] px-3 py-2.5">
                      <button type="button" onClick={() => setAberto(d.p.id)} title="Abrir detalhes da alocação"
                        className="flex min-w-0 max-w-full items-center gap-2 rounded-[var(--radius-sm)] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                        <span className="font-mono-code shrink-0 text-[11px] text-muted-foreground">{codigoDe(d.p) ?? DASH}</span>
                        <span className="truncate text-[13px] font-medium text-foreground hover:underline">{tituloDe(d.p)}</span>
                      </button>
                      <span className="mt-1 flex flex-wrap items-center gap-1.5"><StatusPill label={d.p.statusPlanejamento} /><TagAssinatura p={d.p} /></span>
                    </td>
                    <td className="px-3 py-2.5"><TempSel d={d} api={ctx.api} /></td>
                    <td className="min-w-[240px] px-3 py-2.5">
                      {d.comGerente && (
                        <span className="mb-1 block truncate text-[12px] text-muted-foreground" title="Gerente no 02.01">
                          {(d.p.gerente?.linkedItems ?? []).map((l) => l.name).join(', ')}
                        </span>
                      )}
                      <DestinoGerentes ctx={ctx} d={d} semTags />
                    </td>
                    <td className="min-w-[200px] px-3 py-2.5"><PfDestino ctx={ctx} p={d.p} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TabelaScroll>
        </section>
      )}
      <DestinoSheet ctx={ctx} id={aberto} onClose={() => setAberto(null)} />
    </div>
  );
}
