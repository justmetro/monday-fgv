import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { db } from '@vibe/db/server';
import { defineCollection } from '@vibe/db';
import { resolveSession } from './session.server';

// Convites pendentes ("Pendentes - ainda não participantes") de cada semana: pessoas que nunca logaram
export interface WeekPendingDoc { group: string; people: { name: string; email: string; department: string }[]; updatedAt?: string }
export const weekPendingCollection = defineCollection<WeekPendingDoc>({ name: 'week_pending_users' });

const claim = z
  .object({ id: z.union([z.string(), z.number()]).optional(), email: z.string().optional(), name: z.string().optional(), isAdmin: z.boolean().optional() })
  .optional();

export const getPendingUsers = createServerFn({ method: 'POST' })
  .validator(z.object({ clientClaim: claim }))
  .handler(async ({ data }): Promise<WeekPendingDoc[]> => {
    await resolveSession(data.clientClaim);
    const page = await db.collection(weekPendingCollection).limit(500).getPage();
    return page.docs.map((d) => d.data as WeekPendingDoc);
  });
