import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { planejar, gerar, ultimasExecucoes, hojeBrasilia } from './geracao';
import { currentCtx } from '../../../server/context';

const Mes = z.object({ mes: z.string().regex(/^\d{4}-\d{2}$/) });

export const Previa = createServerFn({ method: 'POST' })
  .validator((v: unknown) => Mes.parse(v))
  .handler(async ({ data }) => ({ ...(await planejar(data.mes)), hoje: hojeBrasilia() }));

export const GerarMes = createServerFn({ method: 'POST' })
  .validator((v: unknown) => Mes.parse(v))
  .handler(async ({ data }) => gerar(data.mes, `manual (usuário ${currentCtx()?.userId ?? '?'})`, 25_000));

export const Historico = createServerFn({ method: 'POST' }).handler(async () => ultimasExecucoes());
