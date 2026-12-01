import { useEffect, useMemo, useState } from 'react';
import { getProjectStatus } from '@generated/server/projectStatus';
import type { ProjectStatusData } from '../../../server/projectHistory';
import type { UserSessionInfo } from '@generated/server/storage';

export function useProjectStatus(session: UserSessionInfo | null) {
  const claim = useMemo(() => (session ? { id: session.id, email: session.email, name: session.name, isAdmin: session.isAdmin } : undefined), [session]);
  const [data, setData] = useState<ProjectStatusData | null>(null);
  useEffect(() => {
    if (!session) return;
    let alive = true;
    getProjectStatus({ data: { clientClaim: claim } })
      .then((d) => { if (alive) setData(d as ProjectStatusData); })
      .catch((e) => console.error('Status dos projetos por semana', e));
    return () => { alive = false; };
  }, [claim, session]);
  return data;
}
