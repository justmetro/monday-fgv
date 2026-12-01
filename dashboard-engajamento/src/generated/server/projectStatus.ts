import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { projectStatusData, type ProjectStatusData } from '../../../server/projectHistory';
import { resolveSession } from './session.server';

const claim = z
  .object({ id: z.union([z.string(), z.number()]).optional(), email: z.string().optional(), name: z.string().optional(), isAdmin: z.boolean().optional() })
  .optional();

/** Status e gerente dos projetos por semana (Histórico de Projetos + registros de cada atualização semanal). */
export const getProjectStatus = createServerFn({ method: 'POST' })
  .validator(z.object({ clientClaim: claim }))
  .handler(async ({ data }): Promise<ProjectStatusData> => {
    await resolveSession(data.clientClaim);
    return projectStatusData();
  });
