import { useMemo, useState, type ReactNode } from 'react';
import { ArrowRight, RotateCcw } from 'lucide-react';
import { cn } from '@lib/utils';
import { type Projeto, codigoDe, tituloDe, fmtInt } from '@generated/lib/format';
import { GROUP_ESTEIRA } from '@generated/lib/grupos';
import { CAPS, CAP_COR, CAP_CURTO, TEMP_ORDEM, TEMP_COR, type Temp } from '@generated/lib/alocacao';
import { type CargaPf, SITUACAO_COR, LIMITE_PF_PADRAO, idsPf, curtoPf } from '@generated/lib/pontosFocais';
import { StatusPill, InfoDica, EmptyState } from '@generated/components/ui-bits';
import { NomeLink } from '@generated/components/NomeLink';
import { DOT } from '@generated/components/alocacao/cores';
import { Chip } from '@generated/components/alocacao/bits';
import type { AlocCtx } from '@generated/components/alocacao/ctx';
import { PfDestino } from '@generated/components/alocacao/PfDestino';
import { SubDisponibilidade } from '@generated/components/alocacao/SubDisponibilidade';
import type { useRegraCapacidade } from '@generated/hooks/useRegraCapacidade';

export const cardCls = 'rounded-[var(--radius-xl)] border border-border bg-card shadow-[var(--shadow-card)]';

function Numero({ titulo, valor, sub, cor, dica, onClick }: { titulo: string; valor: ReactNode; sub?: ReactNode; cor?: string; dica?: string; onClick?: () => void }) {
  const corpo = (
    <>
      <span className="flex items-center gap-1 text-[13px] font-medium text-muted-foreground">{titulo}{dica && <InfoDica texto={dica} />}</span>
      <span className="tnum text-[34px] font-semibold leading-none tracking-[-0.03em]" style={{ color: cor }}>{valor}</span>
      {sub && <span className="text-[12px] text-muted-foreground">{sub}</span>}
    </>
  );
  const cls = cn(cardCls, 'flex min-w-0 flex-col gap-2 px-5 py-4 text-left');
  return onClick
    ? <button type="button" onClick={onClick} className={cn(cls, 'hover:border-[hsl(var(--border-strong))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring')}>{corpo}</button>
    : <article className={cls}>{corpo}</article>;
}

function Bloco({ titulo, dica, aside, children, className }: { titulo: string; dica?: string; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn(cardCls, 'flex min-w-0 flex-col', className)}>
      <header className="flex flex-wrap items-center justify-between gap-2 px-5 pb-2 pt-4">
        <h3 className="flex items-center gap-1 text-[15px] font-semibold text-foreground">{titulo}{dica && <InfoDica texto={dica} />}</h3>
        {aside}
      </header>
      {children}
    </section>
  );
}

function Barra({ valor, max, cor }: { valor: number; max: number; cor: string }) {
  return (
    <span className="block h-2 overflow-hidden rounded-full bg-[hsl(var(--surface-3))]">
      <span className="block h-full rounded-full" style={{ width: `${Math.min(100, (valor / Math.max(1, max)) * 100)}%`, background: cor }} />
    </span>
  );
}

/** Esteira (grupo da esteira, sem finalizados e sem cancelados) pela temperatura de assinatura. */
function useRadar(ctx: AlocCtx) {
  return useMemo(() => {
    const esteira = ctx.modelo.todos.filter((d) => d.p.group?.id === GROUP_ESTEIRA && d.p.statusPlanejamento !== 'Finalizado (Plan + SGI)');
    return TEMP_ORDEM.map((t) => {
      const ds = esteira.filter((d) => d.temp.valor === t);
      return {
        t, total: ds.length,
        comGerente: ds.filter((d) => d.comGerente).length,
        semGerente: ds.filter((d) => !d.comGerente).length,
        projetados: ds.filter((d) => d.projecoes.length > 0).length,
        comPf: ds.filter((d) => idsPf(d.p).length > 0 || ctx.pf.pendPorProjeto.has(d.p.id)).length,
      };
    }).filter((r) => r.total > 0);
  }, [ctx.modelo.todos, ctx.pf.pendPorProjeto]);
}

/** Visão geral da disponibilidade: gerentes, pontos focais, esteira por temperatura e mudanças em análise. */
export function DispResumo({ ctx, irPara }: { ctx: AlocCtx; irPara: (v: Vista) => void }) {
  const { modelo, pf } = ctx;
  const radar = useRadar(ctx);
  const vagas = modelo.gerentes.reduce((n, g) => n + g.saidas.length, 0);
  const capAtual = CAPS.map((c) => ({ c, atual: modelo.gerentes.filter((g) => g.cap.valor === c).length, proj: modelo.gerentes.filter((g) => g.capProjetada === c).length }));
  const maxCap = Math.max(1, ...capAtual.flatMap((x) => [x.atual, x.proj]));
  const comVagaPf = pf.cargas.filter((c) => c.livres > 0).length;
  const mudancas = [
    ...modelo.gerentes.flatMap((g) => g.saidas.map((a) => {
      const d = modelo.todos.find((x) => x.p.id === a.p.id);
      const para = d?.projecoes.map((x) => x.data.gerenteNome || 'CDPE').join(', ') || (d?.temp.valor === 'Mudança de gestão' ? 'a definir (mudança de gestão)' : 'a definir');
      return { k: `g-${g.g.id}-${a.p.id}`, papel: 'Gerente', p: a.p, de: g.g.nome, para };
    })),
    ...pf.cargas.flatMap((c) => c.saidas.map((s) => ({ k: `pf-${c.pf.id}-${s.p.id}`, papel: 'Ponto focal', p: s.p, de: c.pf.curto, para: s.para.split(' ')[0] }))),
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Numero titulo="Gerentes" valor={fmtInt(modelo.gerentes.length)} onClick={() => irPara('gerentes')}
          sub={`${fmtInt(modelo.gerentes.filter((g) => g.capProjetada === 'Curto prazo').length)} com capacidade de curto prazo`}
          dica="Gerentes ativos no app (Mapa de Gerentes com Atividade GERENTE). Capacidade já considerando as mudanças em análise." />
        <Numero titulo="Vagas abertas por mudanças" valor={fmtInt(vagas)} cor={vagas ? 'hsl(var(--success))' : undefined}
          sub="projetos que um gerente vai deixar"
          dica="Projeto ativo de um gerente com troca pendente para outra pessoa ou com temperatura “Mudança de gestão”. Some quando a troca é validada ou desfeita." />
        <Numero titulo="Pontos focais" valor={fmtInt(pf.cargas.length)} onClick={() => irPara('pf')}
          sub={`${fmtInt(comVagaPf)} com vaga para projeto novo`} dica="Mariana, Arthur e Viviane. Vaga = limite − carga projetada." />
        <Numero titulo="Projetos sem ponto focal" valor={fmtInt(pf.semPf.length)} cor={pf.semPf.length ? 'hsl(var(--warning))' : undefined} onClick={() => irPara('pf')}
          sub="em planejamento ou na fila" dica="Projetos da esteira em planejamento, replanejamento ou com temperatura 30–45 / 45–60 sem ponto focal no 02.01 (nem projetado)." />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Bloco titulo="Pontos focais" dica="Carga projetada (ativos − saídas + entradas pendentes) sobre o limite de cada pessoa."
          aside={<button type="button" onClick={() => irPara('pf')} className="text-[13px] font-medium text-primary hover:underline">Abrir</button>}>
          <ul className="flex flex-col gap-3 px-5 pb-5 pt-1">
            {pf.cargas.map((c) => (
              <li key={c.pf.id} className="grid grid-cols-[88px_minmax(0,1fr)_auto] items-center gap-3 text-[13px]">
                <span className="font-medium text-foreground">{c.pf.curto}</span>
                <Barra valor={c.projetado} max={c.limite} cor={`hsl(var(${SITUACAO_COR[c.situacao]}))`} />
                <span className="flex items-center gap-2"><span className="tnum text-muted-foreground">{c.projetado}/{c.limite}</span><Chip corVar={SITUACAO_COR[c.situacao]}>{c.situacao}</Chip></span>
              </li>
            ))}
          </ul>
        </Bloco>
        <Bloco titulo="Capacidade dos gerentes" dica="Barra clara = hoje; barra cheia = depois das mudanças em análise (trocas e mudanças de gestão)."
          aside={<button type="button" onClick={() => irPara('gerentes')} className="text-[13px] font-medium text-primary hover:underline">Abrir</button>}>
          <ul className="flex flex-col gap-2.5 px-5 pb-5 pt-1">
            {capAtual.map(({ c, atual, proj }) => (
              <li key={c} className="grid grid-cols-[88px_minmax(0,1fr)_64px] items-center gap-3 text-[13px]">
                <span className="text-muted-foreground">{CAP_CURTO[c]}</span>
                <span className="flex flex-col gap-1">
                  <span className="opacity-40"><Barra valor={atual} max={maxCap} cor={`hsl(var(${CAP_COR[c]}))`} /></span>
                  <Barra valor={proj} max={maxCap} cor={`hsl(var(${CAP_COR[c]}))`} />
                </span>
                <span className="tnum text-right text-foreground">{atual}{proj !== atual && <span className="text-muted-foreground"> → {proj}</span>}</span>
              </li>
            ))}
          </ul>
        </Bloco>
      </div>

      <Bloco titulo="Esteira pela temperatura de assinatura" dica="Projetos da esteira (sem finalizados) pela temperatura do app: assinados, assinando em 15–30, 30–45, 45–60 dias, reforço imediato e mudança de gestão.">
        <div className="overflow-x-auto pb-2">
          <table className="w-full min-w-[620px] text-[13px]">
            <thead className="text-[12px] text-muted-foreground">
              <tr className="border-b border-border">
                {['Temperatura', 'Projetos', 'Com gerente', 'Sem gerente', 'Gerente projetado', 'Com ponto focal'].map((h, i) => <th key={h} className={cn('px-5 py-2 font-medium', i ? 'text-right' : 'text-left')}>{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {radar.map((r) => (
                <tr key={r.t} className="border-b border-border last:border-b-0">
                  <td className="px-5 py-2"><span className="inline-flex items-center gap-2"><span className={cn('size-2 rounded-full', DOT[TEMP_COR[r.t as Temp]])} aria-hidden />{r.t}</span></td>
                  {[r.total, r.comGerente, r.semGerente, r.projetados, r.comPf].map((n, i) => (
                    <td key={i} className={cn('tnum px-5 py-2 text-right', i === 2 && n ? 'text-[hsl(var(--warning))]' : 'text-foreground')}>{n || '—'}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Bloco>

      <Bloco titulo={`Mudanças em análise (${mudancas.length})`} dica="Trocas pendentes de gerente ou ponto focal e projetos em “Mudança de gestão”. Nada disso foi gravado no 02.01: só vale depois da Validação.">
        {mudancas.length === 0 ? <p className="px-5 pb-5 text-[13px] text-muted-foreground">Nenhuma troca em análise.</p> : (
          <ul className="divide-y divide-border pb-2">
            {mudancas.map((m) => (
              <li key={m.k} className="flex flex-wrap items-center gap-2 px-5 py-2 text-[13px]">
                <span className="w-24 shrink-0 text-[12px] text-muted-foreground">{m.papel}</span>
                <span className="min-w-0 flex-1 basis-56"><NomeLink p={m.p} /></span>
                <span className="flex items-center gap-1.5 text-muted-foreground">{m.de}<ArrowRight className="size-3.5" aria-hidden /><span className="text-foreground">{m.para}</span></span>
              </li>
            ))}
          </ul>
        )}
      </Bloco>
    </div>
  );
}

function LimitePf({ ctx, c }: { ctx: AlocCtx; c: CargaPf }) {
  const [v, setV] = useState(String(c.limite));
  const salvar = () => {
    const n = Math.round(Number(v));
    if (!Number.isFinite(n) || n < 1 || n > 50 || n === c.limite) { setV(String(c.limite)); return; }
    void ctx.api.ajustar('capacidade_pf', c.pf.id, String(n));
  };
  return (
    <span className="inline-flex items-center gap-1.5 text-[12px] text-muted-foreground">
      <label htmlFor={`lim-${c.pf.id}`}>Limite</label>
      <input id={`lim-${c.pf.id}`} type="number" min={1} max={50} value={v} onChange={(e) => setV(e.target.value)} onBlur={salvar}
        onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
        className="tnum h-11 w-14 rounded-[var(--radius-sm)] border border-input bg-card px-2 text-[13px] text-foreground md:h-7" />
      {c.ajuste && (
        <button type="button" title={`Voltar ao padrão (${LIMITE_PF_PADRAO})`} onClick={() => { setV(String(LIMITE_PF_PADRAO)); void ctx.api.voltarCalculado('capacidade_pf', c.pf.id); }}
          className="inline-flex size-7 items-center justify-center rounded-full hover:bg-[hsl(var(--surface-3))]"><RotateCcw className="size-3.5" aria-hidden /></button>
      )}
    </span>
  );
}

function LinhaProjeto({ ctx, p, extra }: { ctx: AlocCtx; p: Projeto; extra?: ReactNode }) {
  const d = ctx.modelo.porId.get(p.id) ? ctx.modelo.todos.find((x) => x.p.id === p.id) : undefined;
  return (
    <li className="grid grid-cols-1 items-center gap-2 px-5 py-2 text-[13px] md:grid-cols-[minmax(0,1fr)_180px_220px]">
      <span className="min-w-0">
        <span className="flex min-w-0 items-center gap-2">
          <span className="font-mono-code shrink-0 text-[11px] text-muted-foreground">{codigoDe(p) ?? ''}</span>
          <NomeLink p={p} />
        </span>
        <span className="mt-0.5 flex flex-wrap items-center gap-1.5">
          <StatusPill label={p.statusPlanejamento} />
          {d && <Chip corVar={TEMP_COR[d.temp.valor]}>{d.temp.valor}</Chip>}
          {extra}
        </span>
      </span>
      <span className="truncate text-[12px] text-muted-foreground">{(p.gerente?.linkedItems ?? []).map((l) => l.name).join(', ') || 'Sem gerente'}</span>
      <PfDestino ctx={ctx} p={p} />
    </li>
  );
}

/** Capacidade dos pontos focais para pegar projetos novos, com a lista de cada um e quem está sem ponto focal. */
export function DispPontosFocais({ ctx }: { ctx: AlocCtx }) {
  const { pf } = ctx;
  const [aberto, setAberto] = useState<string>(pf.cargas[0]?.pf.id ?? 'sem');
  const atual = pf.cargas.find((c) => c.pf.id === aberto) ?? null;
  const porId = ctx.modelo.porId;
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {pf.cargas.map((c) => (
          <article key={c.pf.id} className={cn(cardCls, 'flex flex-col gap-3 px-5 py-4', aberto === c.pf.id && 'border-[hsl(var(--primary)/0.6)]')}>
            <div className="flex items-center justify-between gap-2">
              <button type="button" onClick={() => setAberto(c.pf.id)} className="text-left text-[15px] font-semibold text-foreground hover:underline">{c.pf.curto}</button>
              <Chip corVar={SITUACAO_COR[c.situacao]}>{c.situacao}</Chip>
            </div>
            <div className="flex items-end justify-between gap-2">
              <span className="tnum text-[34px] font-semibold leading-none tracking-[-0.03em] text-foreground">{c.projetado}<span className="text-[18px] font-normal text-muted-foreground">/{c.limite}</span></span>
              <span className="text-right text-[12px] text-muted-foreground">{c.livres > 0 ? `${c.livres} vaga${c.livres === 1 ? '' : 's'}` : c.livres === 0 ? 'no limite' : `${-c.livres} acima do limite`}</span>
            </div>
            <Barra valor={c.projetado} max={c.limite} cor={`hsl(var(${SITUACAO_COR[c.situacao]}))`} />
            <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-[12px]">
              <dt className="text-muted-foreground">Planejamento</dt><dd className="tnum text-right text-foreground">{c.planejamento.length}</dd>
              <dt className="text-muted-foreground">Replanejamento</dt><dd className="tnum text-right text-foreground">{c.replanejamento.length}</dd>
              {c.outrosAtivos.length > 0 && (<><dt className="text-muted-foreground">Aguardando dependências</dt><dd className="tnum text-right text-foreground">{c.outrosAtivos.length}</dd></>)}
              <dt className="text-muted-foreground">Na fila (30–60 dias)</dt><dd className="tnum text-right text-foreground">{c.fila.length}</dd>
              <dt className="text-muted-foreground">Entradas pendentes</dt><dd className="tnum text-right text-[hsl(var(--warning))]">{c.entradas.length ? `+${c.entradas.length}` : '—'}</dd>
              <dt className="text-muted-foreground">Saídas pendentes</dt><dd className="tnum text-right text-[hsl(var(--success))]">{c.saidas.length ? `−${c.saidas.length}` : '—'}</dd>
            </dl>
            <LimitePf ctx={ctx} c={c} />
          </article>
        ))}
      </div>

      <section className={cn(cardCls, 'flex min-w-0 flex-col')}>
        <header className="flex flex-wrap items-center gap-1.5 px-5 pb-2 pt-4">
          {[...pf.cargas.map((c) => ({ id: c.pf.id, label: c.pf.curto, n: c.atual + c.fila.length + c.entradas.length })), { id: 'sem', label: 'Sem ponto focal', n: pf.semPf.length }].map((t) => (
            <button key={t.id} type="button" aria-pressed={aberto === t.id} onClick={() => setAberto(t.id)}
              className={cn('inline-flex h-11 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium md:h-8',
                aberto === t.id ? 'bg-foreground text-background' : 'bg-[hsl(var(--surface-2))] text-foreground hover:bg-[hsl(var(--surface-3))]')}>
              {t.label}<span className="tnum opacity-60">{t.n}</span>
            </button>
          ))}
        </header>
        {aberto === 'sem' ? (
          pf.semPf.length === 0 ? <EmptyState title="Todos têm ponto focal" hint="Nenhum projeto em planejamento ou na fila sem ponto focal." /> : (
            <ul className="divide-y divide-border pb-2">{pf.semPf.map((p) => <LinhaProjeto key={p.id} ctx={ctx} p={p} />)}</ul>
          )
        ) : atual && (
          <div className="flex flex-col pb-2">
            {[
              { t: 'Planejamento', ps: atual.planejamento },
              { t: 'Replanejamento', ps: atual.replanejamento },
              { t: 'Aguardando dependências', ps: atual.outrosAtivos },
              { t: 'Na fila (temperatura 30–45 / 45–60)', ps: atual.fila },
              { t: 'Chegando (projeção pendente)', ps: atual.entradas.flatMap((x) => { const p = porId.get(x.data.projetoId); return p ? [p] : []; }) },
            ].filter((g) => g.ps.length).map((g) => (
              <div key={g.t}>
                <p className="bg-[hsl(var(--surface-2))] px-5 py-1.5 text-[12px] font-semibold text-muted-foreground">{g.t} · {g.ps.length}</p>
                <ul className="divide-y divide-border">{g.ps.map((p) => <LinhaProjeto key={p.id} ctx={ctx} p={p}
                  extra={atual.saidas.some((s) => s.p.id === p.id) ? <span className="text-[11px] text-[hsl(var(--success))]">sai para {atual.saidas.find((s) => s.p.id === p.id)?.para.split(' ')[0]}</span> : undefined} />)}</ul>
              </div>
            ))}
            {!atual.atual && !atual.fila.length && !atual.entradas.length && <p className="px-5 py-4 text-[13px] text-muted-foreground">{curtoPf(atual.pf.id)} está sem projetos em planejamento.</p>}
          </div>
        )}
      </section>
    </div>
  );
}

export type Vista = 'resumo' | 'pf' | 'gerentes';
const VISTAS: { k: Vista; label: string }[] = [{ k: 'resumo', label: 'Disponibilidade' }, { k: 'pf', label: 'Pontos focais' }, { k: 'gerentes', label: 'Gerentes' }];

export function SubDisponibilidadeAbas({ ctx, regraState }: { ctx: AlocCtx; regraState: ReturnType<typeof useRegraCapacidade> }) {
  const [v, setV] = useState<Vista>('resumo');
  return (
    <div className="flex flex-col gap-4">
      <fieldset className="m-0 flex w-fit items-center gap-0.5 rounded-full bg-[hsl(var(--surface-3))] p-1">
        <legend className="sr-only">Visão da disponibilidade</legend>
        {VISTAS.map((x) => (
          <button key={x.k} type="button" aria-pressed={v === x.k} onClick={() => setV(x.k)}
            className={cn('h-11 rounded-full px-3.5 text-[13px] font-medium transition-colors duration-150 md:h-8', v === x.k ? 'bg-card text-foreground shadow-[var(--shadow-pill)]' : 'text-muted-foreground hover:text-foreground')}>
            {x.label}
          </button>
        ))}
      </fieldset>
      {v === 'resumo' && <DispResumo ctx={ctx} irPara={setV} />}
      {v === 'pf' && <DispPontosFocais ctx={ctx} />}
      {v === 'gerentes' && <SubDisponibilidade ctx={ctx} regraState={regraState} />}
    </div>
  );
}
