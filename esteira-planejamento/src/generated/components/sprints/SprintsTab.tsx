import { useMemo, useState } from 'react';
import { FileInput, Pencil } from 'lucide-react';
import { cn } from '@lib/utils';
import { type Projeto, tituloDe, gerenteDe, fmtInt } from '@generated/lib/format';
import { EmptyState, InfoDica } from '@generated/components/ui-bits';
import { corDe } from '@generated/lib/status';
import { GROUP_ESTEIRA } from '@generated/lib/grupos';
import { cancelado } from '@generated/lib/filtros';
import { PONTOS_FOCAIS, curtoPf, idsPf, pfFinal } from '@generated/lib/pontosFocais';
import { useSprints, type CamposSprint } from '@generated/hooks/useSprints';
import { sprint, sprintAtual, somarSprints, sprintsEntre } from '@generated/lib/sprints';
import { EditarSprint } from '@generated/components/sprints/EditarSprint';
import { ImportarPlanilha } from '@generated/components/sprints/ImportarPlanilha';
import { useAbrirProjeto } from '@generated/components/AbrirProjeto';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@components/ui/select';
import type { AlocCtx } from '@generated/components/alocacao/ctx';
import { PfDestino } from '@generated/components/alocacao/PfDestino';

/** Etapas que entram nas sprints. "Reaberto p/ ajustes" conta como Replanejamento. */
const ETAPAS = ['Pré-planejamento', 'Em andamento', 'Replanejamento', 'Instrumento concluído'] as const;
type Etapa = (typeof ETAPAS)[number];
const etapaDe = (st: string | null | undefined): Etapa | null =>
  st === 'Reaberto p/ ajustes' ? 'Replanejamento' : (ETAPAS as readonly string[]).includes(st ?? '') ? (st as Etapa) : null;

const SEM_PF = 'sem';
const ORDEM_PRIOR = ['Crítico', 'Alta', 'Média', 'Baixa', 'Não'];
const card = 'rounded-[var(--radius-xl)] border border-border bg-card shadow-[var(--shadow-card)]';

interface Linha { p: Projeto; etapa: Etapa; s: CamposSprint | null; pfs: string[]; vencida: boolean }

const REGRA = 'Projetos da esteira com status Pré-planejamento, Em andamento, Replanejamento (inclui Reaberto p/ ajustes) e Instrumento concluído. Ponto focal = o do 02.01 ou o projetado na Gestão (pendente). Sprint início, sprint fim, especialista e observação ficam só no app (planilha Esteira de Planejamento e Replanejamento). Sprint = semana de segunda a sexta; a Sprint 01 começa na primeira segunda-feira do ano.';

/**
 * Planejamento por sprint dentro da Gestão Alocação de Projetos: quantos projetos cada ponto focal terá em cada
 * sprint, linha do tempo no formato da planilha e a lista para editar sprints e ponto focal.
 */
export function SprintsTab({ base, ctx }: { base: Projeto[]; ctx?: AlocCtx }) {
  const sp = useSprints(true);
  const abrirProjeto = useAbrirProjeto();
  const hoje = sprintAtual();
  const [janela, setJanela] = useState(12);
  const [pfSel, setPfSel] = useState<string | null>(null);
  const [editando, setEditando] = useState<Projeto | null>(null);
  const [importando, setImportando] = useState(false);

  const linhas: Linha[] = useMemo(() => base.flatMap((p) => {
    if (p.group?.id !== GROUP_ESTEIRA || cancelado(p)) return [];
    const etapa = etapaDe(p.statusPlanejamento);
    if (!etapa) return [];
    const s = sp.porItem.get(p.id) ?? null;
    const pend = ctx?.pf.pendPorProjeto.get(p.id)?.data;
    const fim = s?.sprintFim || s?.sprintInicio || '';
    return [{ p, etapa, s, pfs: pfFinal(p, pend), vencida: !!fim && fim < hoje && etapa !== 'Instrumento concluído' }];
  }), [base, sp.porItem, ctx?.pf.pendPorProjeto, hoje]);

  const colunas = useMemo(() => Array.from({ length: janela }, (_, i) => somarSprints(hoje, i - 2)), [hoje, janela]);
  const pessoas = [...PONTOS_FOCAIS.map((x) => ({ id: x.id, nome: x.curto })), { id: SEM_PF, nome: 'Sem ponto focal' }];
  const doPf = (id: string) => linhas.filter((l) => (id === SEM_PF ? !l.pfs.length : l.pfs.includes(id)));
  const naSprint = (l: Linha, c: string) => {
    const ini = l.s?.sprintInicio;
    if (!ini) return false;
    const fim = l.s?.sprintFim && l.s.sprintFim >= ini ? l.s.sprintFim : ini;
    return ini <= c && c <= fim;
  };
  const visiveis = pfSel ? doPf(pfSel) : linhas;
  const ultima = useMemo(() => {
    let u: { em: string; autor: string } | null = null;
    for (const d of sp.porItem.values()) if (d.em && (!u || d.em > u.em)) u = { em: d.em, autor: d.autor };
    return u;
  }, [sp.porItem]);

  if (!linhas.length) return <EmptyState title="Nenhum projeto nas etapas das sprints" hint="Pré-planejamento, Em andamento, Replanejamento e Instrumento concluído." />;

  const ordenadas = [...visiveis].sort((a, b) => ETAPAS.indexOf(a.etapa) - ETAPAS.indexOf(b.etapa)
    || (a.s?.sprintInicio || '9').localeCompare(b.s?.sprintInicio || '9') || tituloDe(a.p).localeCompare(tituloDe(b.p), 'pt-BR'));
  const grupos = pessoas.map((x) => ({ ...x, linhas: ordenadas.filter((l) => (x.id === SEM_PF ? !l.pfs.length : l.pfs.includes(x.id))) })).filter((g) => g.linhas.length);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-[15px] font-semibold text-foreground">Sprints por ponto focal</h2>
        <InfoDica texto={REGRA} />
        <span className="text-[12px] text-muted-foreground">{sprint(hoje).rotulo}</span>
        {!sp.loading && (
          <span className={cn('text-[12px]', ultima ? 'text-[hsl(var(--fg-subtle))]' : 'text-[hsl(var(--warning))]')}>
            · {ultima ? `planilha importada em ${new Date(ultima.em).toLocaleDateString('pt-BR')}` : 'planilha ainda não importada'}
          </span>
        )}
        <button type="button" onClick={() => setImportando(true)}
          className="ml-auto inline-flex h-11 items-center gap-1.5 rounded-full bg-[hsl(var(--surface-2))] px-3 text-[13px] font-medium hover:bg-[hsl(var(--surface-3))] md:h-8">
          <FileInput className="size-4" aria-hidden /> Importar planilha
        </button>
      </div>

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {pessoas.map((x) => {
          const ls = doPf(x.id);
          const ativo = pfSel === x.id;
          return (
            <button key={x.id} type="button" aria-pressed={ativo} onClick={() => setPfSel(ativo ? null : x.id)}
              className={cn(card, 'flex flex-col gap-2 px-5 py-4 text-left transition-colors duration-150 hover:border-[hsl(var(--border-strong))]', ativo && 'border-[hsl(var(--primary)/0.7)] bg-[hsl(var(--accent-soft))]')}>
              <span className="flex items-center justify-between text-[13px] font-medium text-muted-foreground">{x.nome}<span className="tnum text-[12px]">{ls.filter((l) => naSprint(l, hoje)).length} nesta sprint</span></span>
              <span className={cn('tnum text-[34px] font-semibold leading-none tracking-[-0.03em]', x.id === SEM_PF && ls.length ? 'text-[hsl(var(--warning))]' : 'text-foreground')}>{fmtInt(ls.length)}</span>
              <span className="flex h-1.5 overflow-hidden rounded-full bg-[hsl(var(--surface-3))]">
                {ETAPAS.map((e) => { const n = ls.filter((l) => l.etapa === e).length; return n ? <span key={e} style={{ width: `${(n / Math.max(1, ls.length)) * 100}%`, background: corDe(e) }} /> : null; })}
              </span>
              <span className="flex flex-wrap gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
                {ETAPAS.map((e) => { const n = ls.filter((l) => l.etapa === e).length; return n ? <span key={e}>{e.replace('Instrumento concluído', 'Instr. concluído')} {n}</span> : null; })}
              </span>
            </button>
          );
        })}
      </div>

      <section className={card}>
        <header className="flex flex-wrap items-center justify-between gap-2 px-5 pb-2 pt-4">
          <h3 className="flex items-center gap-1 text-[15px] font-semibold text-foreground">Carga por sprint
            <InfoDica texto="Quantos projetos cada ponto focal tem em cada sprint (pelo intervalo sprint início → sprint fim). Coluna destacada = sprint atual." />
          </h3>
          <Select value={String(janela)} onValueChange={(v) => setJanela(Number(v))}>
            <SelectTrigger aria-label="Sprints exibidas" className="h-11 w-32 rounded-full text-xs md:h-8"><SelectValue /></SelectTrigger>
            <SelectContent>{[8, 12, 16, 24].map((n) => <SelectItem key={n} value={String(n)} className="text-[13px]">{n} sprints</SelectItem>)}</SelectContent>
          </Select>
        </header>
        <div className="overflow-x-auto px-2 pb-3">
          <table className="w-full min-w-[760px] border-separate border-spacing-1 text-[12px]">
            <thead>
              <tr>
                <th className="w-36 px-2 text-left font-medium text-muted-foreground">Ponto focal</th>
                {colunas.map((c) => (
                  <th key={c} title={sprint(c).rotulo} className={cn('rounded-[var(--radius-sm)] px-1 py-1 text-center font-medium', c === hoje ? 'bg-[hsl(var(--accent-soft))] text-foreground' : 'text-muted-foreground')}>
                    {sprint(c).curto}<span className="block text-[10px] font-normal">{sprint(c).periodo.slice(0, 5)}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pessoas.map((x) => {
                const ls = doPf(x.id);
                const max = Math.max(1, ...colunas.map((c) => ls.filter((l) => naSprint(l, c)).length));
                return (
                  <tr key={x.id}>
                    <td className="px-2 text-foreground">{x.nome}</td>
                    {colunas.map((c) => {
                      const n = ls.filter((l) => naSprint(l, c)).length;
                      return (
                        <td key={c} className="tnum h-9 rounded-[var(--radius-sm)] text-center font-medium"
                          style={{ background: n ? `hsl(var(--chart-1) / ${0.12 + 0.45 * (n / max)})` : 'hsl(var(--surface-2))', color: n ? 'hsl(var(--foreground))' : 'hsl(var(--fg-subtle))' }}>
                          {n || '·'}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className={card}>
        <header className="flex flex-wrap items-center gap-2 px-5 pb-2 pt-4">
          <h3 className="text-[15px] font-semibold text-foreground">Linha do tempo</h3>
          <ul className="flex flex-wrap gap-x-3 text-[11px] text-muted-foreground">
            {ETAPAS.map((e) => <li key={e} className="flex items-center gap-1"><span className="size-2 rounded-full" style={{ background: corDe(e) }} aria-hidden />{e}</li>)}
          </ul>
          {pfSel && <button type="button" onClick={() => setPfSel(null)} className="ml-auto text-[12px] text-primary hover:underline">mostrar todos</button>}
        </header>
        {sp.loading ? <p className="px-5 py-6 text-sm text-muted-foreground">Carregando sprints…</p> : (
          <div className="overflow-x-auto pb-3">
            <div className="min-w-[900px]" style={{ display: 'grid', gridTemplateColumns: `minmax(260px,1.6fr) repeat(${janela}, minmax(44px,1fr))` }}>
              <div className="sticky left-0 z-[1] border-b border-border bg-card px-5 py-2 text-[12px] text-muted-foreground">Projeto</div>
              {colunas.map((c) => (
                <div key={c} title={sprint(c).rotulo} className={cn('border-b border-l border-border px-1 py-2 text-center text-[11px] text-muted-foreground', c === hoje && 'bg-[hsl(var(--accent-soft))] font-semibold text-foreground')}>
                  {sprint(c).curto}
                </div>
              ))}
              {grupos.map((g) => [
                <div key={`g-${g.id}`} className="border-b border-border bg-[hsl(var(--surface-2))] px-5 py-1.5 text-[12px] font-semibold text-foreground" style={{ gridColumn: `1 / span ${janela + 1}` }}>
                  {g.nome} <span className="font-normal text-muted-foreground">· {g.linhas.length}</span>
                </div>,
                ...g.linhas.map((l) => {
                  const ini = l.s?.sprintInicio || '';
                  const fim = l.s?.sprintFim && l.s.sprintFim >= ini ? l.s.sprintFim : ini;
                  const a = ini ? Math.max(0, sprintsEntre(colunas[0], ini)) : -1;
                  const b = ini ? Math.min(janela - 1, sprintsEntre(colunas[0], fim)) : -1;
                  const visivel = !!ini && b >= 0 && a <= janela - 1 && a <= b;
                  return [
                    <button key={`n-${g.id}-${l.p.id}`} type="button" onClick={() => abrirProjeto?.(l.p)} title={l.p.name}
                      className="sticky left-0 z-[1] flex min-w-0 items-center gap-2 border-b border-border bg-card px-5 py-1.5 text-left text-[12px] text-foreground hover:bg-[hsl(var(--surface-2))]">
                      <span className="size-2 shrink-0 rounded-full" style={{ background: corDe(l.etapa) }} aria-hidden />
                      <span className="truncate">{tituloDe(l.p)}</span>
                    </button>,
                    <div key={`b-${g.id}-${l.p.id}`} className="relative border-b border-border" style={{ gridColumn: `2 / span ${janela}` }}>
                      <div className="absolute inset-y-0 bg-[hsl(var(--accent-soft))]" style={{ left: `${(2 / janela) * 100}%`, width: `${(1 / janela) * 100}%` }} aria-hidden />
                      {visivel ? (
                        <button type="button" onClick={() => setEditando(l.p)}
                          title={`${sprint(ini).rotulo} → ${sprint(fim).rotulo}${l.s?.especialista ? ` · Especialista: ${l.s.especialista}` : ''}${l.s?.observacao ? ` · ${l.s.observacao}` : ''}`}
                          className={cn('absolute inset-y-1.5 rounded-full', l.vencida && 'ring-2 ring-[hsl(var(--danger))]')}
                          style={{ left: `calc(${(a / janela) * 100}% + 3px)`, width: `calc(${((b - a + 1) / janela) * 100}% - 6px)`, background: corDe(l.etapa) }}>
                          <span className="sr-only">Editar sprints</span>
                        </button>
                      ) : !ini && (
                        <button type="button" onClick={() => setEditando(l.p)} className="absolute inset-y-1.5 left-2 rounded-full border border-dashed border-input px-2 text-[11px] text-muted-foreground hover:text-foreground">
                          definir sprint
                        </button>
                      )}
                    </div>,
                  ];
                }),
              ])}
            </div>
            <p className="px-5 pt-2 text-[11px] text-[hsl(var(--fg-subtle))]">Cor = etapa. Contorno vermelho = sprint fim já passou sem o planejamento concluído. Clique na barra para editar as sprints.</p>
          </div>
        )}
      </section>

      <section className={card}>
        <header className="px-5 pb-2 pt-4"><h3 className="text-[15px] font-semibold text-foreground">Projetos e sprints</h3></header>
        <div className="overflow-x-auto pb-2">
          <table className="w-full min-w-[1000px] border-collapse text-[13px]">
            <thead className="text-[12px] text-muted-foreground">
              <tr className="border-b border-border">{['Projeto', 'Etapa', 'Prioridade', 'Ponto focal', 'Gerente', 'Especialista', 'Sprints', 'Observação', ''].map((h) => <th key={h} className="px-3 py-2 text-left font-medium first:pl-5">{h}</th>)}</tr>
            </thead>
            <tbody>
              {[...visiveis].sort((x, y) => ETAPAS.indexOf(x.etapa) - ETAPAS.indexOf(y.etapa) || ORDEM_PRIOR.indexOf(x.p.prioridade ?? '') - ORDEM_PRIOR.indexOf(y.p.prioridade ?? '') || tituloDe(x.p).localeCompare(tituloDe(y.p), 'pt-BR')).map((l) => (
                <tr key={l.p.id} className="border-b border-border align-middle last:border-b-0">
                  <td className="max-w-[300px] py-2 pl-5 pr-3"><button type="button" onClick={() => abrirProjeto?.(l.p)} className="text-left text-foreground hover:underline">{tituloDe(l.p)}</button></td>
                  <td className="px-3 py-2"><span className="inline-flex items-center gap-1.5 whitespace-nowrap"><span className="size-2 rounded-full" style={{ background: corDe(l.etapa) }} aria-hidden />{l.etapa}{l.p.statusPlanejamento === 'Reaberto p/ ajustes' && <span className="text-[11px] text-muted-foreground">(reaberto)</span>}</span></td>
                  <td className="px-3 py-2 text-muted-foreground">{l.p.prioridade || '—'}</td>
                  <td className="px-3 py-2">{ctx ? <PfDestino ctx={ctx} p={l.p} /> : <span className="text-muted-foreground">{idsPf(l.p).map((id) => curtoPf(id)).join(', ') || '—'}</span>}</td>
                  <td className="max-w-[180px] truncate px-3 py-2 text-muted-foreground">{gerenteDe(l.p)}</td>
                  <td className="px-3 py-2 text-muted-foreground">{l.s?.especialista || '—'}</td>
                  <td className={cn('tnum whitespace-nowrap px-3 py-2', l.vencida ? 'text-[hsl(var(--danger))]' : 'text-foreground')}>
                    {l.s?.sprintInicio ? `${sprint(l.s.sprintInicio).curto}${l.s.sprintFim && l.s.sprintFim !== l.s.sprintInicio ? ` → ${sprint(l.s.sprintFim).curto}` : ''}` : '—'}
                  </td>
                  <td className="max-w-[220px] truncate px-3 py-2 text-muted-foreground" title={l.s?.observacao || ''}>{l.s?.observacao || '—'}</td>
                  <td className="px-2 py-1.5">
                    <button type="button" onClick={() => setEditando(l.p)} aria-label={`Editar sprints de ${tituloDe(l.p)}`}
                      className="inline-flex size-11 items-center justify-center rounded-full text-muted-foreground hover:bg-[hsl(var(--surface-3))] hover:text-foreground md:size-8">
                      <Pencil className="size-3.5" aria-hidden />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {editando && <EditarSprint projeto={editando} atual={sp.porItem.get(editando.id) ?? null} salvar={sp.salvar} onClose={() => setEditando(null)} />}
      {importando && <ImportarPlanilha base={base} importar={sp.importar} onClose={() => setImportando(false)} />}
    </div>
  );
}
