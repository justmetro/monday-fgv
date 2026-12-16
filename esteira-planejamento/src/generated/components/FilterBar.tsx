import { useState } from 'react';
import { Search, X, UserCheck, CalendarClock, ChevronDown, SlidersHorizontal } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@components/ui/select';
import { dotDe } from '@generated/lib/status';
import { Switch } from '@components/ui/switch';
import { Spinner } from '@components/ui/spinner';
import { cn } from '@lib/utils';
import { MultiSelect } from '@generated/components/MultiSelect';
import type { FiltrosState, Opcoes } from '@generated/hooks/useProjetos';
import { FILTROS_INICIAIS } from '@generated/hooks/useProjetos';
import { SEM_PONTO_FOCAL } from '@generated/lib/nomes';

interface Props {
  filtros: FiltrosState;
  setFiltros: (f: FiltrosState) => void;
  opcoes: Opcoes | null;
  opcoesLoading: boolean;
  /** Projects in the current scope where the signed-in user is Ponto Focal. */
  meusCount: number | null;
  onToggleMeus: (on: boolean) => void;
  meusDisponivel: boolean;
  /** Quick filter "Fim de atuação" is waiting for the Mapa de Gerentes. */
  fimCarregando?: boolean;
  fimErro?: boolean;
  /** Show the Visão geral-only toggles (Novo Cadastro / Pausado). */
  visaoGeral?: boolean;
  /** Prazos / Financeiro / Status SGI: show the Novo Cadastro toggles. */
  novoCadastro?: boolean;
}

const FIM_OPCOES = [15, 30, 45, 60] as const;

const chipCls = 'inline-flex h-11 shrink-0 items-center gap-1.5 rounded-[var(--radius-md)] border px-2 text-xs transition-colors duration-150 hover:bg-[hsl(var(--surface-3))] focus-visible:border-ring focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/20 md:h-7';
const chipOn = 'border-[hsl(var(--primary)/0.55)] bg-[hsl(var(--accent-soft))] text-foreground';
const chipOff = 'border-input bg-[hsl(var(--surface-2))] text-muted-foreground';

/** One row (busca, Meus projetos, Gerente, Prioridade, Recorte, + Filtros); the other filters open below on demand. */
export function FilterBar({ filtros, setFiltros, opcoes, opcoesLoading, meusCount, onToggleMeus, meusDisponivel, fimCarregando, fimErro, visaoGeral, novoCadastro }: Props) {
  const set = <K extends keyof FiltrosState>(k: K, v: FiltrosState[K]) => setFiltros({ ...filtros, [k]: v });
  const ativos =
    filtros.eixo.length + filtros.uf.length + filtros.gerente.length +
    filtros.tipoPlanejamento.length + filtros.prioridade.length +
    filtros.pontoFocal.length + (filtros.search ? 1 : 0) + (filtros.fimAtuacao ? 1 : 0);

  const secundarios = filtros.eixo.length + filtros.uf.length + filtros.tipoPlanejamento.length + filtros.pontoFocal.length + (filtros.fimAtuacao ? 1 : 0);
  const [mais, setMais] = useState(false);
  type ToggleKey = 'includeFinalizados' | 'includeNovo30' | 'includeNovo45' | 'includePausado';
  const toggles: { k: ToggleKey; rotulo: string; titulo: string; dot: string }[] = [
    { k: 'includeFinalizados', rotulo: 'Finalizados', titulo: 'Finalizado (Plan + SGI)', dot: dotDe('Finalizado (Plan + SGI)') },
    ...(visaoGeral || novoCadastro ? [
      { k: 'includeNovo30' as const, rotulo: 'Temperatura 30–45 dias', titulo: 'Temp. 30 a 45 dias', dot: dotDe('Temp. 30 a 45 dias') },
      { k: 'includeNovo45' as const, rotulo: 'Temperatura 45–60 dias', titulo: 'Temp. 45 a 60 dias', dot: dotDe('Temp. 45 a 60 dias') },
    ] : []),
    ...(visaoGeral ? [{ k: 'includePausado' as const, rotulo: 'Pausados', titulo: 'Pausado (Visão geral)', dot: dotDe('Pausado') }] : []),
  ];
  const recorteAtivos = toggles.filter((t) => filtros[t.k]).length;
  const pessoas = new Map((opcoes?.pontoFocal ?? []).map((p) => [p.id, p.name]));
  const pfOptions = [SEM_PONTO_FOCAL, ...(opcoes?.pontoFocal ?? []).map((p) => p.id)];
  const pfLabel = (v: string) => (v === SEM_PONTO_FOCAL ? 'Sem ponto focal' : pessoas.get(v) ?? `Usuário ${v}`);

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      {/* Linha única: busca, Meus projetos, filtros principais */}
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <div className="relative min-w-0 max-w-[420px] flex-1 basis-[220px]">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input
            type="search"
            value={filtros.search}
            onChange={(e) => set('search', e.target.value)}
            placeholder="Buscar por nome ou código (ex.: 2025/086)"
            aria-label="Buscar projeto por nome ou código"
            className="h-11 w-full rounded-[var(--radius-md)] border border-input bg-[hsl(var(--surface-2))] pl-8 pr-8 text-base text-foreground placeholder:text-[hsl(var(--fg-subtle))] focus-visible:border-ring focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/20 md:h-7 md:text-xs"
          />
          {filtros.search && (
            <button
              type="button"
              aria-label="Limpar busca"
              onClick={() => set('search', '')}
              className="absolute right-1.5 top-1/2 flex size-6 -translate-y-1/2 items-center justify-center rounded-[var(--radius-sm)] text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>

        <button
          type="button"
          aria-pressed={filtros.meus}
          disabled={!meusDisponivel}
          onClick={() => onToggleMeus(!filtros.meus)}
          title={meusDisponivel ? 'Projetos em que você é Ponto Focal' : 'Não foi possível identificar o seu usuário'}
          className={cn(
            'inline-flex h-11 shrink-0 items-center gap-2 rounded-[var(--radius-md)] border px-2 text-xs transition-colors duration-150 md:h-7',
            'focus-visible:border-ring focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/20 disabled:opacity-50',
            filtros.meus
              ? 'border-[hsl(var(--primary)/0.55)] bg-[hsl(var(--accent-soft))] text-foreground'
              : 'border-input bg-[hsl(var(--surface-2))] text-muted-foreground hover:bg-[hsl(var(--surface-3))]',
          )}
        >
          <UserCheck className="size-3.5 shrink-0" aria-hidden />
          <span className="whitespace-nowrap">Meus projetos</span>
          {meusCount === null ? (
            meusDisponivel ? <Spinner className="size-3 shrink-0" /> : null
          ) : (
            <span className={cn(
              'tnum inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-[var(--radius-sm)] px-1.5 text-[11px] font-semibold',
              filtros.meus ? 'bg-primary text-primary-foreground' : 'bg-[hsl(var(--surface-3))] text-foreground',
            )}>
              {meusCount}
            </span>
          )}
        </button>

        <MultiSelect label="Gerente" options={opcoes?.gerente ?? []} value={filtros.gerente} onChange={(v) => set('gerente', v)} loading={opcoesLoading} compacto />
        <MultiSelect label="Prioridade" options={opcoes?.prioridade ?? []} value={filtros.prioridade} onChange={(v) => set('prioridade', v)} loading={opcoesLoading} compacto />
        {toggles.length > 0 && (
          <Popover>
            <PopoverTrigger asChild>
              <button type="button" title="Status que entram no escopo"
                className={cn(chipCls, recorteAtivos ? chipOn : chipOff)}>
                Recorte{recorteAtivos > 0 && <span className="tnum rounded-[var(--radius-sm)] bg-primary px-1 text-[11px] font-semibold text-primary-foreground">+{recorteAtivos}</span>}
                <ChevronDown className="size-3.5 opacity-60" aria-hidden />
              </button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-64 p-2">
              <p className="px-1.5 pb-1.5 text-[11px] text-muted-foreground">Incluir na visão</p>
              {toggles.map((t) => (
                <label key={t.k} htmlFor={`tg-${t.k}`} title={t.titulo}
                  className="flex min-h-11 cursor-pointer items-center gap-2 rounded-[var(--radius-sm)] px-1.5 text-[13px] hover:bg-[hsl(var(--surface-2))] md:min-h-8">
                  <span className={cn('size-2 shrink-0 rounded-full', t.dot)} aria-hidden />
                  <span className="flex-1">{t.rotulo}</span>
                  <Switch id={`tg-${t.k}`} checked={filtros[t.k]} onCheckedChange={(v) => set(t.k, v)} />
                </label>
              ))}
            </PopoverContent>
          </Popover>
        )}
        <button type="button" aria-expanded={mais} onClick={() => setMais(!mais)}
          className={cn(chipCls, secundarios ? chipOn : chipOff)}>
          <SlidersHorizontal className="size-3.5" aria-hidden /> Filtros
          {secundarios > 0 && <span className="tnum rounded-[var(--radius-sm)] bg-primary px-1 text-[11px] font-semibold text-primary-foreground">{secundarios}</span>}
          <ChevronDown className={cn('size-3.5 opacity-60 transition-transform', mais && 'rotate-180')} aria-hidden />
        </button>
        {ativos > 0 && (
          <button
            type="button"
            onClick={() => setFiltros({ ...FILTROS_INICIAIS, includeFinalizados: filtros.includeFinalizados, includeNovo30: filtros.includeNovo30, includeNovo45: filtros.includeNovo45, includePausado: filtros.includePausado, meus: filtros.meus })}
            className="inline-flex h-11 shrink-0 items-center gap-1 rounded-[var(--radius-md)] px-2 text-xs text-muted-foreground hover:bg-accent hover:text-foreground md:h-7"
          >
            <X className="size-3.5" aria-hidden /> Limpar filtros
          </button>
        )}
      </div>

      {(mais || secundarios > 0) && (
        <fieldset className="m-0 flex min-w-0 flex-wrap items-center gap-1.5 border-0 p-0">
          <legend className="sr-only">Mais filtros</legend>
          <MultiSelect label="Eixo" options={opcoes?.eixo ?? []} value={filtros.eixo} onChange={(v) => set('eixo', v)} loading={opcoesLoading} compacto />
          <MultiSelect label="UF" options={opcoes?.uf ?? []} value={filtros.uf} onChange={(v) => set('uf', v)} loading={opcoesLoading} compacto />
          <MultiSelect label="Tipo Planejamento" options={opcoes?.tipoPlanejamento ?? []} value={filtros.tipoPlanejamento} onChange={(v) => set('tipoPlanejamento', v)} loading={opcoesLoading} compacto />
          <MultiSelect label="Ponto Focal" options={opcoes ? pfOptions : []} value={filtros.pontoFocal} onChange={(v) => set('pontoFocal', v)} loading={opcoesLoading} getLabel={pfLabel} compacto />
          <Select value={String(filtros.fimAtuacao)} onValueChange={(v) => set('fimAtuacao', Number(v) as FiltrosState['fimAtuacao'])}>
            <SelectTrigger aria-label="Fim de atuação do gerente"
              title={fimErro ? 'Não foi possível carregar o Mapa de Gerentes' : 'Gerente com fim de atuação de hoje até o limite escolhido'}
              className={cn('h-11 w-auto gap-1.5 px-2 text-xs md:h-7', filtros.fimAtuacao ? chipOn : chipOff)}>
              <CalendarClock className="size-3.5 shrink-0" aria-hidden />
              <SelectValue />
              {fimCarregando && <Spinner className="size-3 shrink-0" />}
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="0" className="text-[13px]">Fim de atuação: todos</SelectItem>
              {FIM_OPCOES.map((n) => <SelectItem key={n} value={String(n)} className="text-[13px]">Fim de atuação {'< '}{n} dias</SelectItem>)}
            </SelectContent>
          </Select>
        </fieldset>
      )}
    </div>
  );
}
