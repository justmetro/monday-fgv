import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { db } from '@vibe/db/server';
import { defineCollection } from '@vibe/db';
import { resolveSession } from './session.server';

// Filtros padrão para todos (definidos por administradores). Cada pessoa ainda pode mudar na própria tela.
const COLLECTION = defineCollection<Record<string, unknown>>({ name: 'shared_view' });
const DOC = 'padrao';

const claim = z
  .object({ id: z.union([z.string(), z.number()]).optional(), email: z.string().optional(), name: z.string().optional(), isAdmin: z.boolean().optional() })
  .optional();

const viewSchema = z.object({
  granularity: z.enum(['weekly', 'monthly', 'quarterly', 'semiannual', 'annual']),
  periodKey: z.string().max(100).nullable(), // null = período mais recente
  weekKey: z.string().max(200), // 'latest' = semana mais recente
  project: z.string().max(1000), // aba Engajamento ('all' = todos)
  dept: z.string().max(500), // aba Engajamento ('all' = todos)
  dgpeDept: z.string().max(500), // aba DGPE
});
export type SharedView = z.infer<typeof viewSchema> & { savedBy?: string; savedAt?: string };

export const getSharedView = createServerFn({ method: 'POST' })
  .validator(z.object({ clientClaim: claim }))
  .handler(async ({ data }): Promise<SharedView | null> => {
    await resolveSession(data.clientClaim);
    const doc = await db.collection(COLLECTION).doc(DOC).get();
    return (doc?.data as unknown as SharedView | undefined) ?? null;
  });

/** Grava (ou apaga, com view null) os filtros padrão de todos. Só administradores. */
export const setSharedView = createServerFn({ method: 'POST' })
  .validator(z.object({ clientClaim: claim, view: viewSchema.nullable() }))
  .handler(async ({ data }) => {
    const s = await resolveSession(data.clientClaim);
    if (!s.isAdmin && !s.isOwner) throw new Error('Só administradores podem aplicar filtros para todos.');
    const ref = db.collection(COLLECTION).doc(DOC);
    if (!data.view) { await ref.delete(); return { ok: true }; }
    await ref.set({ ...data.view, savedBy: s.name, savedAt: new Date().toISOString() } as Record<string, unknown>);
    return { ok: true };
  });
