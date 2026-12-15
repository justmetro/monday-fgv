import { seqFromName } from '@generated/lib/weekSeq';
import { useEffect, useMemo, useState } from 'react';
import { getPendingUsers, type WeekPendingDoc } from '@generated/server/pendingUsers';
import { useUserSession } from '@generated/hooks/useUserSession';
import { normText } from '@generated/lib/weekdays';

interface Props {
  groups: string[]; // "Semana N" da visão escolhida (a mais recente vale)
  dept: string; // 'all' ou um departamento
}

/** Quem nunca logou (convite pendente no CSV da semana), separado dos inativos. */
export function NeverLoggedCard({ groups, dept }: Props) {
  const { session } = useUserSession();
  const [docs, setDocs] = useState<WeekPendingDoc[] | null>(null);
  useEffect(() => {
    if (!session) return;
    getPendingUsers({ data: { clientClaim: { id: session.id, email: session.email, name: session.name, isAdmin: session.isAdmin } } })
      .then((d) => setDocs(d as WeekPendingDoc[]))
      .catch((e) => console.error('Nunca logaram', e));
  }, [session]);

  const { group, people, byDept } = useMemo(() => {
    const keys = groups.map((g) => normText(g));
    const doc = [...(docs ?? [])].filter((d) => keys.includes(normText(d.group)))
      .sort((a, b) => (seqFromName(b.group) || 0) - (seqFromName(a.group) || 0))[0];
    const list = (doc?.people ?? []).filter((p) => dept === 'all' || p.department === dept);
    const m = new Map<string, number>();
    list.forEach((p) => m.set(p.department || 'Sem departamento', (m.get(p.department || 'Sem departamento') ?? 0) + 1));
    return { group: doc?.group ?? null, people: list, byDept: [...m].sort((a, b) => b[1] - a[1]) };
  }, [docs, groups, dept]);

  if (!docs) return null;
  return (
    <section className="rounded-3xl bg-card soft-stack-card p-6">
      <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">Fora da conta</p>
      <h3 className="mt-1 text-lg font-medium text-[hsl(var(--brand-navy))]">Nunca logaram: {group ? people.length : '—'}</h3>
      <p className="text-xs text-muted-foreground">
        {group
          ? `Convites pendentes no CSV da ${group}. Não entram no total nem nos inativos.`
          : 'Sem registro para esta semana. O registro começa na próxima atualização pelo Atualizar Painel.'}
      </p>
      {group && people.length > 0 && (
        <>
          <p className="mt-3 text-xs text-foreground">{byDept.map(([d, n]) => `${d}: ${n}`).join(' · ')}</p>
          <details className="mt-2 text-xs">
            <summary className="cursor-pointer text-muted-foreground">Ver nomes</summary>
            <ul className="mt-2 space-y-0.5">
              {people.map((p) => <li key={p.email || p.name}>{p.name}{p.email && p.email !== p.name ? ` · ${p.email}` : ''} <span className="text-muted-foreground">({p.department || 'sem departamento'})</span></li>)}
            </ul>
          </details>
        </>
      )}
    </section>
  );
}
