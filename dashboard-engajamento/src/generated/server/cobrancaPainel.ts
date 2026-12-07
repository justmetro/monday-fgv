import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { currentCtx } from '../../../server/context';
import { gql } from '../../../server/monday';
import { tokenCobranca } from '../../../server/oauth';
import { startJob, jobState } from '../../../server/jobs';
import { editarAviso, lerModo, lerConfig, gravarConfig, ultimaExecucao, historico, hojeBrasilia } from './cobranca';
import { mongo } from '../../../server/mongo';
import { randomUUID } from 'node:crypto';

async function exigirAdmin() {
  const ctx = currentCtx();
  if (!ctx) throw new Error('Sessão inválida.');
  if (ctx.isAdmin) return ctx;
  // Admins da conta e a equipe Monitoramento (team 1359403) podem enviar e configurar.
  const d = await gql<any>('query ($ids: [ID!]) { users(ids: $ids) { kind teams { id } } }', { ids: [ctx.userId] }).catch(() => null);
  const u = d?.users?.[0];
  if (u?.kind !== 'admin' && !(u?.teams ?? []).some((t: any) => String(t.id) === '1359403')) throw new Error('Só admins da conta e a equipe Monitoramento podem fazer isso.');
  return ctx;
}

export const EstadoCobranca = createServerFn({ method: 'POST' }).handler(async () => {
  const [cfg, exec, job, hist, auth] = await Promise.all([lerConfig(), ultimaExecucao(), jobState(), historico(), tokenCobranca()]);
  const modo = cfg.modo;
  const ultima = exec ? { ...exec, avisos: exec.avisos.map(({ html, mencoes, ...a }) => a) } : null;
  return { modo, config: { hora: cfg.hora, reforcoDias: cfg.reforcoDias, brancoDias: cfg.brancoDias, quadros: cfg.quadros }, hoje: hojeBrasilia(), autorizado: !!auth.token, autorizadoPor: auth.nome, ultima, job: job?.kind?.startsWith('cobranca') ? job : null, historico: hist };
});

export const RodarCobranca = createServerFn({ method: 'POST' }).handler(async () => {
  const ctx = currentCtx();
  if ((await lerModo()) === 'ativo') await exigirAdmin();
  return startJob('cobranca', `manual (usuário ${ctx?.userId ?? '?'})`);
});

export const DefinirModoCobranca = createServerFn({ method: 'POST' })
  .validator((v: unknown) => z.object({
    modo: z.enum(['teste', 'ativo']),
    hora: z.number().int().min(7).max(20),
    reforcoDias: z.number().int().min(1).max(30),
    brancoDias: z.number().int().min(1).max(60),
    quadros: z.array(z.string().regex(/^\d+$/)).max(300),
  }).parse(v))
  .handler(async ({ data }: { data: { modo: 'teste' | 'ativo'; hora: number; reforcoDias: number; brancoDias: number; quadros: string[] } }) => {
    const ctx = await exigirAdmin();
    await gravarConfig(data, ctx.userId);
    return data;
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

export const EditarComentario = createServerFn({ method: 'POST' })
  .validator((v: unknown) => z.object({ execId: z.string().min(1), chave: z.string().min(1), corpo: z.string().min(1).max(5000) }).parse(v))
  .handler(async ({ data }: { data: { execId: string; chave: string; corpo: string } }) => {
    await exigirAdmin();
    return editarAviso(data.execId, data.chave, data.corpo);
  });
