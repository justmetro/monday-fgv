import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { db } from '@vibe/db/server';
import { planSprints, type PlanSprint } from '@generated/models';
import { autoria } from '@generated/server/acoes.server';

/** Somente banco do app: nenhuma função daqui escreve no 02.01. */
const dataIso = z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/);
const campos = z.object({
  itemId: z.string().regex(/^\d{1,20}$/),
  sprintInicio: dataIso,
  sprintFim: dataIso,
  especialista: z.string().max(300),
  observacao: z.string().max(2000),
});
type Campos = z.infer<typeof campos>;

async function todos() {
  const out: { id: string; data: PlanSprint }[] = [];
  let ref = db.collection(planSprints).limit(1000);
  let page = await ref.getPage();
  out.push(...page.docs);
  let guard = 0;
  while (page.cursor && guard++ < 20) {
    ref = db.collection(planSprints).limit(1000).startAfter(page.cursor);
    page = await ref.getPage();
    out.push(...page.docs);
  }
  return out;
}

const vazio = (c: Campos) => !c.sprintInicio && !c.sprintFim && !c.especialista.trim() && !c.observacao.trim();

/** Doc id = id do item no 02.01 (um por projeto). */
async function gravar(c: Campos, a: { autor: string; autorId: string; em: string }) {
  const ref = db.collection(planSprints).doc(c.itemId);
  if (vazio(c)) return ref.delete();
  await ref.set({ ...c, especialista: c.especialista.trim(), observacao: c.observacao.trim(), ...a });
}

export const listarSprints = createServerFn({ method: 'GET' })
  .validator(z.object({}))
  .handler(async () => (await todos()).map((d) => d.data));

export const salvarSprint = createServerFn({ method: 'POST' })
  .validator((d: unknown) => campos.parse(d))
  .handler(async ({ data }) => {
    await gravar(data, await autoria());
    return { ok: true };
  });

/** Importação da planilha (colagem): grava só os projetos casados; sobrescreve os campos de cada um. */
export const importarSprints = createServerFn({ method: 'POST' })
  .validator((d: unknown) => z.object({ linhas: z.array(campos).max(500) }).parse(d))
  .handler(async ({ data }) => {
    const a = await autoria();
    for (const l of data.linhas) await gravar(l, a);
    return { gravados: data.linhas.length };
  });
