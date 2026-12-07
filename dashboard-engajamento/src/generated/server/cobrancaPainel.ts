import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { currentCtx } from '../../../server/context';
import { gql } from '../../../server/monday';
import { tokenCobranca } from '../../../server/oauth';
import { startJob, jobState } from '../../../server/jobs';
import { lerModo, gravarModo, ultimaExecucao, historico, hojeBrasilia } from './cobranca';
import { mongo } from '../../../server/mongo';
import { randomUUID } from 'node:crypto';

async function exigirAdmin() {
  const ctx = currentCtx();
  if (!ctx) throw new Error('Sessão inválida.');
  if (ctx.isAdmin) return ctx;
  const d = await gql<any>('query ($ids: [ID!]) { users(ids: $ids) { kind } }', { ids: [ctx.userId] }).catch(() => null);
  if (d?.users?.[0]?.kind !== 'admin') throw new Error('Só admins da conta podem fazer isso.');
  return ctx;
}

export const EstadoCobranca = createServerFn({ method: 'POST' }).handler(async () => {
  const [modo, exec, job, hist, auth] = await Promise.all([lerModo(), ultimaExecucao(), jobState(), historico(), tokenCobranca()]);
  const ultima = exec ? { ...exec, avisos: exec.avisos.map(({ html, mencoes, ...a }) => a) } : null;
  return { modo, hoje: hojeBrasilia(), autorizado: !!auth.token, autorizadoPor: auth.nome, ultima, job: job?.kind?.startsWith('cobranca') ? job : null, historico: hist };
});

export const RodarCobranca = createServerFn({ method: 'POST' }).handler(async () => {
  const ctx = currentCtx();
  if ((await lerModo()) === 'ativo') await exigirAdmin();
  return startJob('cobranca', `manual (usuário ${ctx?.userId ?? '?'})`);
});

export const DefinirModoCobranca = createServerFn({ method: 'POST' })
  .validator((v: unknown) => z.object({ modo: z.enum(['teste', 'ativo']) }).parse(v))
  .handler(async ({ data }: { data: { modo: 'teste' | 'ativo' } }) => {
    const ctx = await exigirAdmin();
    await gravarModo(data.modo, ctx.userId);
    return { modo: data.modo };
  });

export const EnviarCobranca = createServerFn({ method: 'POST' })
  .validator((v: unknown) => z.object({ execId: z.string().min(1), chaves: z.array(z.string()).min(1).max(2000) }).parse(v))
  .handler(async ({ data }: { data: { execId: string; chaves: string[] } }) => {
    const ctx = await exigirAdmin();
    const id = randomUUID();
    await (await mongo()).collection<{ _id: string; execId: string; chaves: string[]; por: string; em: string }>('cob_envios')
      .insertOne({ _id: id, execId: data.execId, chaves: data.chaves, por: ctx.userId, em: new Date().toISOString() });
    return startJob('cobranca-envio', id);
  });
