import { useCallback, useEffect, useMemo, useState } from 'react';
import { getSharedView, setSharedView, type SharedView } from '@generated/server/sharedView';
import type { UserSessionInfo } from '@generated/server/storage';
import { errorText } from '@generated/lib/errorText';

export type SharedViewInput = Omit<SharedView, 'savedBy' | 'savedAt'>;

/** Filtros padrão para todos (gravados por administradores). */
export function useSharedView(session: UserSessionInfo | null) {
  const claim = useMemo(() => (session ? { id: session.id, email: session.email, name: session.name, isAdmin: session.isAdmin } : undefined), [session]);
  const [view, setView] = useState<SharedView | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    if (!session) return;
    getSharedView({ data: { clientClaim: claim } })
      .then((v) => setView((v as SharedView | null) ?? null))
      .catch((e) => console.error('Filtros padrão', e))
      .finally(() => setLoaded(true));
  }, [claim, session]);
  const save = useCallback(async (v: SharedViewInput | null) => {
    setMessage(null);
    try {
      await setSharedView({ data: { clientClaim: claim, view: v } });
      setView(v ? { ...v, savedBy: session?.name, savedAt: new Date().toISOString() } : null);
      setMessage(v ? 'Filtros aplicados para todos. Cada pessoa vê esses filtros ao abrir o app e ainda pode mudar na própria tela.' : 'Filtro padrão removido. Todos voltam ao padrão do app.');
    } catch (e) {
      setMessage(errorText(e));
    }
  }, [claim, session]);
  const canApply = Boolean(session?.isAdmin || session?.isOwner);
  return { view, loaded, save, canApply, message };
}
export type SharedViewState = ReturnType<typeof useSharedView>;
