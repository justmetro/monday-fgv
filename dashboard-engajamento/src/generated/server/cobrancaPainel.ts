import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { currentCtx } from '../../../server/context';
import { gql, serviceToken } from '../../../server/monday';
import { tokenCobranca, gestoresAutorizados } from '../../../server/oauth';
import { startJob, jobState } from '../../../server/jobs';
import { editarAviso, lerModo, lerConfig, gravarConfig, gravarDesativados, gravarPalavrasFora, listarEnviados, ultimaExecucao, historico, hojeBrasilia, lerGestores } from './cobranca';
import { mongo } from '../../../server/mongo';
import { randomUUID } from 'node:crypto';

async function exigirAdmin(): Promise<NonNullable<ReturnType<typeof currentCtx>>> {
  const ctx = currentCtx();
  if (!ctx) throw new Error('Sessão inválida.');
  if (ctx.isAdmin) return ctx;
  // Admins da conta e a equipe Monitoramento (team 1359403) podem enviar e configurar.
  // O OAuth do app não tem teams:read, então a equipe é lida com o token de serviço (MONDAY_API_TOKEN).
  const d = await gql<any>('query ($ids: [ID!]) { users(ids: $ids) { kind } }', { ids: [ctx.userId] }).catch(() => null);
  if (d?.users?.[0]?.kind === 'admin') return ctx;
  const tk = serviceToken();
  const t = tk ? await gql<any>('query { teams(ids: [1359403]) { users { id } } }', {}, tk).catch((e) => { console.error('[cobranca] equipe Monitoramento', e); return null; }) : null;
  if ((t?.teams?.[0]?.users ?? []).some((u: any) => String(u.id) === String(ctx.userId))) return ctx;
  // Reserva sem teams:read: quem está no quadro Portfólio de Projetos e Medições (Coordenação de Monitoramento).
  const b = await gql<any>('query { boards(ids: [18440224008]) { owners { id } subscribers { id } } }').catch((e) => { console.error('[cobranca] quadro Portfólio', e); return null; });
  const q = b?.boards?.[0];
  if ([...(q?.owners ?? []), ...(q?.subscribers ?? [])].some((u: any) => String(u.id) === String(ctx.userId))) return ctx;
  throw new Error('Só admins da conta e a equipe Monitoramento podem fazer isso.');
}

export const EstadoCobranca = createServerFn({ method: 'POST' }).handler(async () => {
  const [cfg, exec, job, hist, auth] = await Promise.all([lerConfig(), ultimaExecucao(), jobState(), historico(), tokenCobranca()]);
  const modo = cfg.modo;
  // "por" de cada aviso reflete quem já autorizou agora, não só no momento da prévia.
  const ok = new Set((await gestoresAutorizados()).map((g) => g.userId));
  const ultima = exec ? { ...exec, avisos: exec.avisos.map(({ html, mencoes, ...a }) => (a.autor && a.situacao !== 'enviado' ? { ...a, autor: { ...a.autor, proprio: ok.has(a.autor.id) }, texto: ok.has(a.autor.id) ? a.texto.replace(/\n\nAtenciosamente,\nCoordenação de Monitoramento\s*$/, '') : a.texto } : a)) } : null;
  return { modo, config: { hora: cfg.hora, reforcoDias: cfg.reforcoDias, brancoDias: cfg.brancoDias, quadros: cfg.quadros, postador: cfg.postador, desativados: cfg.desativados, palavrasFora: cfg.palavrasFora }, hoje: hojeBrasilia(), autorizado: !!auth.token, autorizadoPor: auth.nome, ultima, job: job?.kind?.startsWith('cobranca') ? job : null, historico: hist };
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
    postador: z.enum(['admin', 'gestor']).default('admin'),
  }).parse(v))
  .handler(async ({ data }: { data: { modo: 'teste' | 'ativo'; hora: number; reforcoDias: number; brancoDias: number; quadros: string[]; postador: 'admin' | 'gestor' } }) => {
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

/** Gestores do Quadro de Encaminhamentos e quem já autorizou o app a comentar no próprio nome. */
export const GestoresCobranca = createServerFn({ method: 'POST' }).handler(async () => {
  const auth = await tokenCobranca();
  const [g, ok] = await Promise.all([lerGestores(auth.token ?? undefined), gestoresAutorizados()]);
  const em = new Map(ok.map((x) => [x.userId, x.em]));
  return g.lista.map((x) => ({ ...x, autorizadoEm: em.get(x.id) ?? null }));
});

export const DefinirDesativados = createServerFn({ method: 'POST' })
  .validator((v: unknown) => z.object({ ids: z.array(z.string().regex(/^\d+$/)).max(500) }).parse(v))
  .handler(async ({ data }: { data: { ids: string[] } }) => {
    const ctx = await exigirAdmin();
    await gravarDesativados(data.ids, ctx.userId);
    return data.ids;
  });

export const EnviadosCobranca = createServerFn({ method: 'POST' })
  .validator((v: unknown) => z.object({ dias: z.number().int().min(1).max(365) }).parse(v))
  .handler(async ({ data }: { data: { dias: number } }) => listarEnviados(data.dias));

export const DefinirPalavrasFora = createServerFn({ method: 'POST' })
  .validator((v: unknown) => z.object({ palavras: z.array(z.string().min(1).max(40)).max(30) }).parse(v))
  .handler(async ({ data }: { data: { palavras: string[] } }) => {
    const ctx = await exigirAdmin();
    await gravarPalavrasFora(data.palavras, ctx.userId);
    return data.palavras;
  });
