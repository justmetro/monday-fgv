import { Users } from 'lucide-react';
import type { SharedViewState } from '@generated/hooks/useSharedView';

interface Props {
  shared: SharedViewState;
  onApply: () => void; // grava os filtros atuais desta aba como padrão de todos
}

const when = (iso?: string) => (iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '');

/** Aviso dos filtros padrão e, para administradores, os botões de aplicar para todos e remover. */
export function SharedViewBar({ shared, onApply }: Props) {
  const v = shared.view;
  if (!shared.canApply && !v) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-4 py-2 text-xs">
      <span className="inline-flex items-center gap-1.5 text-muted-foreground">
        <Users className="h-3.5 w-3.5" />
        {v ? `Filtros padrão para todos definidos por ${v.savedBy ?? 'administrador'} em ${when(v.savedAt)}` : 'Sem filtro padrão para todos'}
      </span>
      {shared.canApply && (
        <span className="flex gap-2">
          <button type="button" onClick={onApply} className="h-8 rounded-lg bg-primary px-3 font-medium text-primary-foreground hover:opacity-90">
            Aplicar estes filtros para todos
          </button>
          {v && (
            <button type="button" onClick={() => void shared.save(null)} className="h-8 rounded-lg border border-border px-3 hover:bg-muted">
              Remover padrão
            </button>
          )}
        </span>
      )}
      {shared.message && <output className="basis-full text-foreground">{shared.message}</output>}
    </div>
  );
}
