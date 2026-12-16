import { useMemo, useState } from 'react';
import { FileInput, Pencil } from 'lucide-react';
import { cn } from '@lib/utils';
import { type Projeto, tituloDe, gerenteDe, fmtInt } from '@generated/lib/format';
import { Panel, EmptyState, InfoDica, StatusPill } from '@generated/components/ui-bits';
import { corDe } from '@generated/lib/status';
import { useSprints, type CamposSprint } from '@generated/hooks/useSprints';
import { sprint, sprintAtual, somarSprints, sprintsEntre } from '@generated/lib/sprints';
import { EditarSprint } from '@generated/components/sprints/EditarSprint';
import { ImportarPlanilha } from '@generated/components/sprints/ImportarPlanilha';
import { useAbrirProjeto } from '@generated/components/AbrirProjeto';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@components/ui/select';

type Agrupar = 'pf' | 'gerente' | 'prioridade';
const AGRUPAR: Record<Agrupar, string> = { pf: 'Ponto focal', gerente: 'Gerente', prioridade: 'Prioridade' };
const ORDEM_PRIOR = ['Crítico', 'Alta', 'Média', 'Baixa', 'Não'];
const CONCLUIDOS = new Set(['Instrumento concluído', 'Finalizado (Plan + SGI)']);

const pfDe = (p: Projeto) => (p.pontoFocal ?? []).map((x) => x.name?.trim()).filter(Boolean).join(', ') || 'Sem ponto focal';
const chaveDe = (p: Projeto, a: Agrupar) => (a === 'pf' ? pfDe(p) : a === 'gerente' ? gerenteDe(p) : p.prioridade || 'Sem prioridade');

interface Linha { p: Projeto; s: CamposSprint | null; situacao: 'atual' | 'vencida' | 'futura' | 'passada' | 'sem' }

function situacaoDe(p: Projeto, s: CamposSprint | null, hoje: string): Linha['situacao'] {
  if (!s?.sprintInicio) return 'sem';
  const fim = s.sprintFim || s.sprintInicio;
  if (s.sprintInicio > hoje) return 'futura';
  if (fim >= hoje) return 'atual';
  return CONCLUIDOS.has(p.statusPlanejamento ?? '') ? 'passada' : 'vencida';
}

const REGRA = 'Base: projetos da esteira do 02.01 com os filtros do topo (Temp. 30–45 e 45–60 só entram pelo Recorte). Status, prioridade, ponto focal e gerente vêm do 02.01 em tempo real. Sprint início, sprint fim, especialista e observação são da planilha Esteira de Planejamento e Replanejamento e ficam só no app (o 02.01 não é alterado). Sprint = semana de segunda a sexta; a Sprint 01 começa na primeira segunda-feira do ano. "Sprint vencida" = sprint fim já passou e o Status Planejamento não é Instrumento concluído nem Finalizado.';

export function SprintsTab({ items, base }: { items: Projeto[]; base: Projeto[] }) {
  const sp = useSprints(true);
  const abrirProjeto = useAbrirProjeto();
  const hoje = sprintAtual();
  const [agrupar, setAgrupar] = useState<Agrupar>('pf');
  const [janela, setJanela] = useState(12);
  const [editando, setEditando] = useState<Projeto | null>(null);
  const [importando, setImportando] = useState(false);

  const linhas: Linha[] = useMemo(
    () => items.map((p) => { const s = sp.porItem.get(p.id) ?? null; return { p, s, situacao: situacaoDe(p, s, hoje) }; }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items, sp.porItem.size, sp.porItem, hoje],
  );

  const k = useMemo(() => ({
    atual: linhas.filter((l) => l.situacao === 'atual'),
    encerram: linhas.filter((l) => l.situacao === 'atual' && (l.s?.sprintFim || l.s?.sprintInicio) === hoje),
    vencida: linhas.filter((l) => l.situacao === 'vencida'),
    sem: linhas.filter((l) => l.situacao === 'sem' && !CONCLUIDOS.has(l.p.statusPlanejamento ?? '')),
  }), [linhas, hoje]);

  const grupos = useMemo(() => {
    const m = new Map<string, Linha[]>();
    for (const l of linhas) {
      const g = chaveDe(l.p, agrupar);
      for (const nome of agrupar === 'prioridade' ? [g] : g.split(', ')) m.set(nome, [...(m.get(nome) ?? []), l]);
    }
    const chaves = [...m.keys()].sort((a, b) => {
      if (agrupar === 'prioridade') return (ORDEM_PRIOR.indexOf(a) + 99) % 99 - (ORDEM_PRIOR.indexOf(b) + 99) % 99;
      if (a.startsWith('Sem ')) return 1;
      if (b.startsWith('Sem ')) return -1;
      return a.localeCompare(b, 'pt-BR');
    });
    return chaves.map((c) => ({ nome: c, linhas: (m.get(c) ?? []).sort((x, y) => (x.s?.sprintInicio || '9').localeCompare(y.s?.sprintInicio || '9') || tituloDe(x.p).localeCompare(tituloDe(y.p), 'pt-BR')) }));
  }, [linhas, agrupar]);

  const ultima = useMemo(() => {
    let u: { em: string; autor: string } | null = null;
    for (const d of sp.porItem.values()) if (d.em && (!u || d.em > u.em)) u = { em: d.em, autor: d.autor };
    return u;
  }, [sp.porItem]);

  const colunas = useMemo(() => Array.from({ length: janela }, (_, i) => somarSprints(hoje, i - 2)), [hoje, janela]);

  if (!items.length) return <EmptyState title="Nenhum projeto no escopo atual" hint="Ajuste os filtros do topo." />;

  const kpis: { label: string; n: number; dica: string; cor?: string }[] = [
    { label: `Na sprint atual (${sprint(hoje).curto})`, n: k.atual.length, dica: 'Projetos cujo intervalo de sprints inclui a semana atual.' },
    { label: 'Encerram nesta sprint', n: k.encerram.length, dica: 'Sprint fim = semana atual.', cor: 'hsl(var(--warning))' },
    { label: 'Sprint vencida', n: k.vencida.length, dica: 'Sprint fim já passou e o planejamento não foi concluído.', cor: 'hsl(var(--danger))' },
    { label: 'Sem sprint definida', n: k.sem.length, dica: 'Projetos em aberto sem sprint início.' },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-base font-semibold text-foreground">Alocação por sprint</h2>
        <InfoDica texto={REGRA} />
        <span className="text-xs text-muted-foreground">{sprint(hoje).rotulo}</span>
        {!sp.loading && (
          <span className={cn('text-xs', ultima ? 'text-[hsl(var(--fg-subtle))]' : 'text-[hsl(var(--warning))]')}>
            · {ultima ? `dados da planilha atualizados em ${new Date(ultima.em).toLocaleDateString('pt-BR')} às ${new Date(ultima.em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}${ultima.autor ? ` por ${ultima.autor.split(' ')[0]}` : ''}` : 'planilha ainda não importada'}
          </span>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Select value={agrupar} onValueChange={(v) => setAgrupar(v as Agrupar)}>
            <SelectTrigger aria-label="Agrupar por" className="h-11 w-40 text-xs md:h-8"><SelectValue /></SelectTrigger>
            <SelectContent>{(Object.keys(AGRUPAR) as Agrupar[]).map((a) => <SelectItem key={a} value={a} className="text-[13px]">Por {AGRUPAR[a].toLowerCase()}</SelectItem>)}</SelectContent>
          </Select>
          <button type="button" onClick={() => setImportando(true)}
            className="inline-flex h-11 items-center gap-1.5 rounded-[var(--radius-md)] border border-input bg-card px-3 text-[13px] hover:bg-[hsl(var(--surface-2))] md:h-8">
            <FileInput className="size-4" aria-hidden /> Importar da planilha
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-lg)] border border-border bg-border lg:grid-cols-4">
        {kpis.map((x) => (
          <div key={x.label} className="flex flex-col gap-1 bg-card px-5 py-4">
            <span className="flex items-center gap-1 text-xs text-muted-foreground">{x.label}<InfoDica texto={x.dica} /></span>
            <span className="tnum text-3xl font-semibold" style={{ color: x.n ? x.cor : undefined }}>{fmtInt(x.n)}</span>
          </div>
        ))}
      </div>

      <Panel title={`Carga ${agrupar === 'pf' ? 'por ponto focal' : agrupar === 'gerente' ? 'por gerente' : 'por prioridade'}`}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-[13px]">
            <thead className="border-b border-border bg-[hsl(var(--surface-2))] text-xs text-muted-foreground">
              <tr>{[AGRUPAR[agrupar], 'Projetos', 'Na sprint atual', 'Crítico + Alta', 'Sprint vencida', 'Sem sprint'].map((h, i) => <th key={h} className={cn('px-3 py-2 font-medium', i ? 'text-right' : 'text-left')}>{h}</th>)}</tr>
            </thead>
            <tbody>
              {grupos.map((g) => (
                <tr key={g.nome} className="border-b border-border last:border-b-0">
                  <td className="px-3 py-2 text-foreground">{g.nome}</td>
                  {[g.linhas.length, g.linhas.filter((l) => l.situacao === 'atual').length,
                    g.linhas.filter((l) => l.p.prioridade === 'Crítico' || l.p.prioridade === 'Alta').length,
                    g.linhas.filter((l) => l.situacao === 'vencida').length,
                    g.linhas.filter((l) => l.situacao === 'sem' && !CONCLUIDOS.has(l.p.statusPlanejamento ?? '')).length,
                  ].map((n, i) => <td key={i} className={cn('tnum px-3 py-2 text-right', i === 3 && n ? 'text-[hsl(var(--danger))]' : 'text-foreground')}>{n || '—'}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel title="Linha do tempo" aside={
        <Select value={String(janela)} onValueChange={(v) => setJanela(Number(v))}>
          <SelectTrigger aria-label="Sprints exibidas" className="h-11 w-32 text-xs md:h-7"><SelectValue /></SelectTrigger>
          <SelectContent>{[8, 12, 16, 24].map((n) => <SelectItem key={n} value={String(n)} className="text-[13px]">{n} sprints</SelectItem>)}</SelectContent>
        </Select>
      }>
        {sp.loading ? <p className="px-4 py-6 text-sm text-muted-foreground">Carregando sprints…</p> : (
          <div className="overflow-x-auto">
            <div className="min-w-[900px]" style={{ display: 'grid', gridTemplateColumns: `minmax(260px,1.6fr) repeat(${janela}, minmax(44px,1fr))` }}>
              <div className="sticky left-0 z-[1] border-b border-border bg-[hsl(var(--surface-2))] px-3 py-2 text-xs text-muted-foreground">Projeto</div>
              {colunas.map((c) => (
                <div key={c} title={sprint(c).rotulo} className={cn('border-b border-l border-border px-1 py-2 text-center text-[11px] text-muted-foreground', c === hoje ? 'bg-[hsl(var(--accent-soft))] font-semibold text-foreground' : 'bg-[hsl(var(--surface-2))]')}>
                  {sprint(c).curto}<br /><span className="text-[10px] font-normal">{sprint(c).periodo.slice(0, 5)}</span>
                </div>
              ))}
              {grupos.map((g) => {
                const comSprint = g.linhas.filter((l) => l.s?.sprintInicio);
                if (!comSprint.length) return null;
                return [
                  <div key={`g-${g.nome}`} className="border-b border-border bg-card px-3 pb-1 pt-3 text-xs font-semibold text-foreground" style={{ gridColumn: `1 / span ${janela + 1}` }}>
                    {g.nome} <span className="font-normal text-muted-foreground">· {comSprint.length}</span>
                  </div>,
                  ...comSprint.map((l) => {
                    const ini = l.s!.sprintInicio;
                    const fim = l.s!.sprintFim && l.s!.sprintFim >= ini ? l.s!.sprintFim : ini;
                    const a = Math.max(0, sprintsEntre(colunas[0], ini));
                    const b = Math.min(janela - 1, sprintsEntre(colunas[0], fim));
                    const visivel = b >= 0 && a <= janela - 1 && a <= b;
                    return [
                      <button key={`n-${g.nome}-${l.p.id}`} type="button" onClick={() => abrirProjeto?.(l.p)} title={l.p.name}
                        className="sticky left-0 z-[1] flex min-w-0 items-center gap-2 border-b border-border bg-card px-3 py-1.5 text-left text-[12px] text-foreground hover:bg-[hsl(var(--surface-2))]">
                        <span className="size-2 shrink-0 rounded-full" style={{ background: corDe(l.p.prioridade) }} aria-hidden />
                        <span className="truncate">{tituloDe(l.p)}</span>
                      </button>,
                      <div key={`b-${g.nome}-${l.p.id}`} className="relative border-b border-border" style={{ gridColumn: `2 / span ${janela}` }}>
                        <div className="absolute inset-y-0 border-l-2 border-[hsl(var(--primary)/0.35)]" style={{ left: `${(2 / janela) * 100}%` }} aria-hidden />
                        {visivel && (
                          <button type="button" onClick={() => setEditando(l.p)}
                            title={`${sprint(ini).rotulo} → ${sprint(fim).rotulo}${l.s!.especialista ? ` · Especialista: ${l.s!.especialista}` : ''}${l.s!.observacao ? ` · ${l.s!.observacao}` : ''}`}
                            className={cn('absolute inset-y-1.5 rounded-full text-[10px] text-white', l.situacao === 'vencida' && 'ring-2 ring-[hsl(var(--danger))]')}
                            style={{ left: `calc(${(a / janela) * 100}% + 3px)`, width: `calc(${((b - a + 1) / janela) * 100}% - 6px)`, background: corDe(l.p.prioridade) }}>
                            <span className="sr-only">Editar sprints</span>
                          </button>
                        )}
                      </div>,
                    ];
                  }),
                ];
              })}
            </div>
            <p className="px-4 py-2 text-[11px] text-[hsl(var(--fg-subtle))]">Cor = prioridade do 02.01. Contorno vermelho = sprint vencida. Clique na barra para editar as sprints, no nome para abrir o projeto.</p>
          </div>
        )}
      </Panel>

      <Panel title="Projetos e sprints" recolhivel="esteira.sprints.tabela">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px] border-collapse text-[13px]">
            <thead className="border-b border-border bg-[hsl(var(--surface-2))] text-xs text-muted-foreground">
              <tr>{['Projeto', 'Status', 'Prioridade', 'Ponto focal', 'Gerente', 'Especialista', 'Sprint início', 'Sprint fim', 'Observação', ''].map((h) => <th key={h} className="px-3 py-2 text-left font-medium">{h}</th>)}</tr>
            </thead>
            <tbody>
              {[...linhas].sort((x, y) => ORDEM_PRIOR.indexOf(x.p.prioridade ?? '') - ORDEM_PRIOR.indexOf(y.p.prioridade ?? '') || tituloDe(x.p).localeCompare(tituloDe(y.p), 'pt-BR')).map((l) => (
                <tr key={l.p.id} className="border-b border-border align-top last:border-b-0">
                  <td className="max-w-[320px] px-3 py-2"><button type="button" onClick={() => abrirProjeto?.(l.p)} className="text-left text-foreground hover:underline">{tituloDe(l.p)}</button></td>
                  <td className="px-3 py-2"><StatusPill label={l.p.statusPlanejamento} /></td>
                  <td className="px-3 py-2 text-muted-foreground">{l.p.prioridade || '—'}</td>
                  <td className="px-3 py-2 text-muted-foreground">{pfDe(l.p)}</td>
                  <td className="px-3 py-2 text-muted-foreground">{gerenteDe(l.p)}</td>
                  <td className="px-3 py-2 text-muted-foreground">{l.s?.especialista || '—'}</td>
                  <td className="tnum whitespace-nowrap px-3 py-2">{l.s?.sprintInicio ? sprint(l.s.sprintInicio).curto + ' · ' + sprint(l.s.sprintInicio).periodo : '—'}</td>
                  <td className={cn('tnum whitespace-nowrap px-3 py-2', l.situacao === 'vencida' && 'text-[hsl(var(--danger))]')}>{l.s?.sprintFim ? sprint(l.s.sprintFim).curto + ' · ' + sprint(l.s.sprintFim).periodo : '—'}</td>
                  <td className="max-w-[240px] px-3 py-2 text-muted-foreground">{l.s?.observacao || '—'}</td>
                  <td className="px-2 py-1.5">
                    <button type="button" onClick={() => setEditando(l.p)} aria-label={`Editar sprints de ${tituloDe(l.p)}`}
                      className="inline-flex size-11 items-center justify-center rounded-[var(--radius-md)] text-muted-foreground hover:bg-[hsl(var(--surface-3))] hover:text-foreground md:size-7">
                      <Pencil className="size-3.5" aria-hidden />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {editando && <EditarSprint projeto={editando} atual={sp.porItem.get(editando.id) ?? null} salvar={sp.salvar} onClose={() => setEditando(null)} />}
      {importando && <ImportarPlanilha base={base} importar={sp.importar} onClose={() => setImportando(false)} />}
    </div>
  );
}
