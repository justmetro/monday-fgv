import { ChevronDown, X } from 'lucide-react';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@components/ui/dropdown-menu';
import { cn } from '@lib/utils';
import type { Projeto } from '@generated/lib/format';
import { PONTOS_FOCAIS, curtoPf, idsPf } from '@generated/lib/pontosFocais';
import { naoConfirmado } from '@generated/hooks/useAlocacao';
import type { AlocCtx } from '@generated/components/alocacao/ctx';
import { btnAdd } from '@generated/components/alocacao/bits';

/**
 * Ponto focal do projeto: quem está no 02.01 e a projeção pendente (só no app até a Validação).
 * Sem ponto focal = atribuir; com ponto focal = trocar ou adicionar.
 */
export function PfDestino({ ctx, p }: { ctx: AlocCtx; p: Projeto }) {
  const atuais = (p.pontoFocal ?? []).map((x) => ({ id: String(x.id), nome: x.name ?? '' }));
  const pend = ctx.pf.pendPorProjeto.get(p.id) ?? null;
  const carga = new Map(ctx.pf.cargas.map((c) => [c.pf.id, c]));
  const ids = idsPf(p);
  const escolher = (pessoaId: string, modo: 'adicionar' | 'trocar') => {
    const pf = PONTOS_FOCAIS.find((x) => x.id === pessoaId);
    if (!pf) return;
    void ctx.api.projetarPf({ projetoId: p.id, projetoNome: p.name, pessoaId, pessoaNome: pf.nome, modo });
  };
  const opcoes = (modo: 'adicionar' | 'trocar') => PONTOS_FOCAIS.filter((pf) => (modo === 'trocar' ? !(ids.length === 1 && ids[0] === pf.id) : !ids.includes(pf.id))).map((pf) => {
    const c = carga.get(pf.id);
    return (
      <DropdownMenuItem key={`${modo}-${pf.id}`} onSelect={() => escolher(pf.id, modo)} className="flex items-center justify-between gap-3 text-[13px]">
        <span>{pf.curto}</span>
        {c && <span className={cn('tnum text-[11px]', c.livres <= 0 ? 'text-[hsl(var(--danger))]' : 'text-muted-foreground')}>{c.projetado}/{c.limite}</span>}
      </DropdownMenuItem>
    );
  });
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-1">
      {atuais.length === 0 && !pend && <span className="text-[12px] text-[hsl(var(--fg-subtle))]">Sem ponto focal</span>}
      {atuais.map((a) => (
        <span key={a.id} className={cn('inline-flex h-6 items-center rounded-full bg-[hsl(var(--surface-3))] px-2 text-[12px] text-foreground',
          pend?.data.modo === 'trocar' && 'line-through opacity-60')}>{curtoPf(a.id, a.nome)}</span>
      ))}
      {pend && (
        <span className="inline-flex h-6 items-center gap-1 rounded-full border border-dashed border-[hsl(var(--primary)/0.6)] bg-[hsl(var(--accent-soft))] pl-2 pr-0.5 text-[12px] text-foreground"
          title="Projeção pendente: só vale no 02.01 depois da Validação">
          {pend.data.modo === 'trocar' && atuais.length ? '→ ' : '+ '}{curtoPf(pend.data.pessoaId, pend.data.pessoaNome)}
          <button type="button" aria-label="Remover projeção de ponto focal" disabled={naoConfirmado(pend.id)} onClick={() => void ctx.api.desprojetarPf(pend.id)}
            className="inline-flex size-5 items-center justify-center rounded-full text-muted-foreground hover:bg-[hsl(var(--surface-3))] hover:text-foreground">
            <X className="size-3" aria-hidden />
          </button>
        </span>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" className={btnAdd}>{atuais.length ? 'Mudar' : 'Atribuir'} <ChevronDown className="size-3" aria-hidden /></button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="min-w-48 rounded-[var(--radius-lg)] border-border">
          <DropdownMenuLabel className="text-[11px] font-normal text-muted-foreground">carga projetada / limite</DropdownMenuLabel>
          {atuais.length ? (
            <>
              <DropdownMenuLabel className="text-xs">Trocar para</DropdownMenuLabel>
              {opcoes('trocar')}
              <DropdownMenuSeparator />
              <DropdownMenuLabel className="text-xs">Adicionar</DropdownMenuLabel>
              {opcoes('adicionar')}
            </>
          ) : opcoes('adicionar')}
        </DropdownMenuContent>
      </DropdownMenu>
    </span>
  );
}
