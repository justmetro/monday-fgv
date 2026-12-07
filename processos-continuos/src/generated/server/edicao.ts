import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { gql } from '../../../server/monday';
import { BOARD, GRUPO_MODELOS, SUB_BOARD, SUB_INICIO, SUB_DURACAO, SUB_STATUS, SUB_PESSOA } from './geracao';

const Num = z.number().int().min(1).max(60).nullable().optional();
const Sub = z.object({ id: z.string().regex(/^\d+$/), nome: z.string().trim().min(1).max(255).optional(), inicio: Num, duracao: Num, pessoas: z.array(z.number().int().positive()).max(50).optional() });

/** Confere que o item é modelo (está no grupo de modelos) ou subitem de um modelo, para o app só editar modelos. */
async function conferirModelo(id: string, subitem: boolean) {
  const d = await gql<any>(`query ($i: [ID!]) { items(ids: $i) { id group { id } parent_item { group { id } } } }`, { i: [id] });
  const it = d?.items?.[0];
  const g = subitem ? it?.parent_item?.group?.id : it?.group?.id;
  if (g !== GRUPO_MODELOS) throw new Error('Só é possível editar itens do grupo Modelos de Processos Contínuos.');
}

const numVal = (n: number | null | undefined) => (n ? String(n) : '');
const pessoasVal = (ids: number[]) => ({ personsAndTeams: ids.map((id) => ({ id, kind: 'person' })) });

export const ListarUsuarios = createServerFn({ method: 'POST' }).handler(async () => {
  const d = await gql<any>(`query { users(kind: non_guests, limit: 1000) { id name enabled } }`);
  return (d?.users ?? []).filter((u: any) => u.enabled).map((u: any) => ({ id: Number(u.id), nome: String(u.name) }))
    .sort((a: any, b: any) => a.nome.localeCompare(b.nome, 'pt-BR'));
});

export const SalvarModelo = createServerFn({ method: 'POST' })
  .validator((v: unknown) => z.object({
    id: z.string().regex(/^\d+$/),
    nome: z.string().trim().min(1).max(240).optional(),
    subitens: z.array(Sub).max(60).default([]),
    novos: z.array(Sub.omit({ id: true }).extend({ nome: z.string().trim().min(1).max(255) })).max(30).default([]),
    excluir: z.array(z.string().regex(/^\d+$/)).max(60).default([]),
  }).parse(v))
  .handler(async ({ data }) => {
    await conferirModelo(data.id, false);
    if (data.nome) {
      await gql(`mutation ($b: ID!, $i: ID!, $v: JSON!) { change_multiple_column_values(board_id: $b, item_id: $i, column_values: $v) { id } }`,
        { b: BOARD, i: data.id, v: JSON.stringify({ name: `[MODELO] ${data.nome.replace(/^\s*\[MODELO\]\s*/i, '')}` }) });
    }
    const filhos = await gql<any>(`query ($i: [ID!]) { items(ids: $i) { subitems { id } } }`, { i: [data.id] });
    const meus = new Set<string>((filhos?.items?.[0]?.subitems ?? []).map((x: any) => String(x.id)));
    for (const s of data.subitens) {
      if (!meus.has(s.id)) continue;
      const v: Record<string, unknown> = {};
      if (s.nome !== undefined) v.name = s.nome;
      if (s.inicio !== undefined) v[SUB_INICIO] = numVal(s.inicio);
      if (s.duracao !== undefined) v[SUB_DURACAO] = numVal(s.duracao);
      if (s.pessoas !== undefined) v[SUB_PESSOA] = pessoasVal(s.pessoas);
      if (!Object.keys(v).length) continue;
      await gql(`mutation ($b: ID!, $i: ID!, $v: JSON!) { change_multiple_column_values(board_id: $b, item_id: $i, column_values: $v) { id } }`,
        { b: SUB_BOARD, i: s.id, v: JSON.stringify(v) });
    }
    for (const n of data.novos) {
      await gql(`mutation ($p: ID!, $n: String!, $v: JSON!) { create_subitem(parent_item_id: $p, item_name: $n, column_values: $v) { id } }`,
        { p: data.id, n: n.nome, v: JSON.stringify({ [SUB_INICIO]: numVal(n.inicio), [SUB_DURACAO]: numVal(n.duracao), [SUB_STATUS]: { label: 'A iniciar' }, ...(n.pessoas?.length ? { [SUB_PESSOA]: pessoasVal(n.pessoas) } : {}) }) });
    }
    for (const id of data.excluir) {
      if (!meus.has(id)) continue;
      await gql(`mutation ($i: ID!) { delete_item(item_id: $i) { id } }`, { i: id });
    }
    return { ok: true };
  });

export const CriarModelo = createServerFn({ method: 'POST' })
  .validator((v: unknown) => z.object({ nome: z.string().trim().min(1).max(240) }).parse(v))
  .handler(async ({ data }) => {
    const r = await gql<any>(`mutation ($b: ID!, $g: String!, $n: String!, $v: JSON!) { create_item(board_id: $b, group_id: $g, item_name: $n, column_values: $v) { id } }`,
      { b: BOARD, g: GRUPO_MODELOS, n: `[MODELO] ${data.nome}`, v: JSON.stringify({ dropdown_mm9phfey: { ids: [4] }, color_mky76wje: { label: 'A iniciar' } }) });
    return { id: String(r.create_item.id) };
  });
