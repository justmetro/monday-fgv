import { useCallback } from 'react';
import { toast } from 'sonner';
import { useVibeQuery, vibeQueryClient } from '@vibe/db/client';
import type { PlanSprint } from '@generated/models';
import { listarSprints, salvarSprint, importarSprints } from '@generated/server/sprints';

const Q = ['vibedb', 'planSprints'] as const;
export type CamposSprint = Pick<PlanSprint, 'itemId' | 'sprintInicio' | 'sprintFim' | 'especialista' | 'observacao'>;

/** Sprints, especialista e observação por projeto (banco do app; nada vai para o 02.01). */
export function useSprints(ativo: boolean) {
  const q = useVibeQuery(['planSprints'], () => listarSprints({ data: {} }), { enabled: ativo });
  const porItem = new Map<string, PlanSprint>(((q.data ?? []) as PlanSprint[]).map((d) => [d.itemId, d]));

  const salvar = useCallback(async (c: CamposSprint) => {
    try {
      await salvarSprint({ data: c });
      await vibeQueryClient.invalidateQueries({ queryKey: Q });
      return true;
    } catch (e) {
      toast.error('Não foi possível salvar', { description: e instanceof Error ? e.message : 'Tente novamente.' });
      return false;
    }
  }, []);

  const importar = useCallback(async (linhas: CamposSprint[]) => {
    try {
      const r = await importarSprints({ data: { linhas } });
      await vibeQueryClient.invalidateQueries({ queryKey: Q });
      toast.success(`${r.gravados} projeto(s) atualizados a partir da planilha`);
      return true;
    } catch (e) {
      toast.error('Falha na importação', { description: e instanceof Error ? e.message : 'Tente novamente.' });
      return false;
    }
  }, []);

  return { porItem, loading: q.isLoading, error: q.error, salvar, importar };
}
