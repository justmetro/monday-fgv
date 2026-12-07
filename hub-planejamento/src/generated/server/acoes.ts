// Ações de conjunto do hub: gerar todas as etapas de IA em ondas e excluir um planejamento inteiro
// (hub, quadro [PLAN], pasta do projeto, calculadora e link no 02.01) para recomeçar do zero.
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { mongo } from '../../../server/mongo';
import { gql } from '../../../server/monday';
import { colRuns, colDocs, agora, ctxOuErro, rodando, tokenIA, iniciarGeracao, type Etapa, type Execucao } from './hub';
import { B_0201, B_HUB, C0201, WS, PASTA_ATIVOS } from '@generated/lib/quadros';
import { B_PROJ, B_RISCOS } from '@generated/lib/engineData';

// ---------- Gerar tudo ----------

type EtapaIA = 'analise' | 'produtos' | 'eap' | 'riscos' | 'indicadores' | 'partes' | 'orcamento';
const PRONTA = (s?: string) => s === 'pronta' || s === 'gravada';

export interface EstadoTudo { ativo: boolean; inicio: string; fim?: string; etapas: EtapaIA[]; puladas: EtapaIA[]; falhas: string[]; userId: string }

const setTudo = async (runId: string, patch: Partial<EstadoTudo>) => {
  const set: Record<string, unknown> = { atualizadoEm: agora() };
  for (const [k, v] of Object.entries(patch)) set[`tudo.${k}`] = v;
  await (await colRuns()).updateOne({ _id: runId }, { $set: set });
};

const lerRun = async (id: string) => {
  const r = await (await colRuns()).findOne({ _id: id });
  if (!r) throw new Error('Execução não encontrada.');
  return r;
};

/**
 * Gera em ondas, no servidor: Análise e Produtos juntos; com os Produtos prontos, EAP, Riscos e Indicadores juntos;
 * Partes logo depois dos Riscos (para ligar cada parte aos riscos). Etapas que já têm prévia ficam como estão,
 * a menos que `refazer` venha marcado (gravadas nunca são refeitas aqui).
 */
export const gerarTudo = createServerFn()
  .validator(z.object({ runId: z.string(), refazer: z.boolean().optional() }))
  .handler(async ({ data }) => {
    const c = ctxOuErro();
    await tokenIA();
    const run0 = await lerRun(data.runId);
    if (!run0.docs?.length) throw new Error('Envie os documentos antes de gerar.');
    const chave = `${run0._id}:tudo`;
    if (rodando.has(chave)) return { iniciada: false, motivo: 'Já está gerando tudo.' };

    // Orçamento só entra quando há documento de orçamento ou de planejamento anterior.
    const temOrc = (run0.docs ?? []).some((d) => d.tipo === 'Orçamento' || d.tipo === 'Planejamento anterior');
    const todas: EtapaIA[] = ['analise', 'produtos', 'eap', 'riscos', 'indicadores', 'partes', ...(temOrc ? ['orcamento' as EtapaIA] : [])];
    const precisa = (r: Execucao, e: EtapaIA) => {
      const st = r.etapas[e]?.status;
      if (st === 'gravada') return false;
      if (st === 'gerando') return false;
      return data.refazer ? true : !PRONTA(st);
    };
    const alvo = todas.filter((e) => precisa(run0, e));
    if (!alvo.length) return { iniciada: false, motivo: 'Todas as etapas já têm prévia. Marque "refazer" para gerar de novo.' };
    await setTudo(run0._id, { ativo: true, inicio: agora(), fim: undefined, etapas: alvo, puladas: todas.filter((e) => !alvo.includes(e)), falhas: [], userId: c.userId });

    const falhas: string[] = [];
    const rodar = async (e: EtapaIA, entrada?: any) => {
      if (!alvo.includes(e)) return;
      const run = await lerRun(run0._id);
      const r = await iniciarGeracao(run, e as Etapa, entrada, false, c.userId);
      if (!r.iniciada) { falhas.push(`${e}: ${(r as any).motivo ?? 'não começou'}`); return; }
      await rodando.get(`${run0._id}:${e}`);
      const st = (await lerRun(run0._id)).etapas[e];
      if (st?.status === 'erro') falhas.push(`${e}: ${st.erro ?? 'erro'}`);
    };
    const espera = async (e: EtapaIA) => {
      // Etapa já em andamento antes do clique: aguarda terminar.
      const job = rodando.get(`${run0._id}:${e}`);
      if (job) await job;
    };

    const job = (async () => {
      const ondaProdutos = (async () => { await espera('produtos'); await rodar('produtos'); })();
      const analise = (async () => { await espera('analise'); await rodar('analise'); })();
      const orcamento = (async () => { await espera('orcamento'); await rodar('orcamento'); })();
      await ondaProdutos;
      const temProdutos = PRONTA((await lerRun(run0._id)).etapas.produtos?.status);
      let ramos: Promise<void>[] = [];
      if (temProdutos) {
        ramos = [
          rodar('eap'),
          rodar('indicadores'),
          (async () => {
            await rodar('riscos');
            const rs = (((await lerRun(run0._id)).etapas.riscos?.resultado as any)?.riscos ?? []) as { id: string; titulo: string; incluir?: boolean }[];
            await rodar('partes', { riscos: rs.filter((x) => x.incluir !== false).map((x) => ({ id: x.id, titulo: x.titulo })) });
          })(),
        ];
      } else {
        for (const e of ['eap', 'riscos', 'indicadores'] as EtapaIA[]) if (alvo.includes(e)) falhas.push(`${e}: não gerada porque os Produtos falharam`);
        ramos = [rodar('partes', { riscos: [] })];
      }
      await Promise.all([analise, orcamento, ...ramos]);
    })()
      .catch((e) => { falhas.push(e instanceof Error ? e.message : String(e)); })
      .finally(async () => {
        await setTudo(run0._id, { ativo: false, fim: agora(), falhas }).catch(() => null);
        rodando.delete(chave);
      });
    rodando.set(chave, job);
    return { iniciada: true, etapas: alvo };
  });

// ---------- Excluir planejamento ----------

interface Alvo {
  projeto: { id: string; nome: string; codigo: string };
  execucoes: string[]; documentos: number; registrosHub: string[];
  quadro: { id: string; nome: string } | null;
  pasta: { id: string; nome: string; subpastas: { id: string; nome: string }[]; quadros: { id: string; nome: string }[] } | null;
  calculadora: { projetoId: string; nome: string; riscos: string[] } | null;
  avisos: string[]; bloqueio: string;
}

const PASTA = async (id: string) =>
  (await gql('query ($w: [ID!], $f: [ID!]) { folders(workspace_ids: $w, ids: $f) { id name parent { id } children { id name } sub_folders { id name } } }', { w: [WS], f: [id] }))?.folders?.[0] ?? null;

async function alvosExclusao(itemId: string): Promise<Alvo> {
  const avisos: string[] = [];
  const d = await gql('query ($i: [ID!], $c: [String!]) { items(ids: $i) { id name board { id } column_values(ids: $c) { id text value } } }', { i: [itemId], c: [C0201.quadro, C0201.codigo] });
  const it = d?.items?.[0];
  if (!it || String(it.board?.id) !== String(B_0201)) throw new Error('Projeto não encontrado no 02.01.');
  const cv = (id: string) => it.column_values.find((x: any) => x.id === id);
  const codigo = (cv(C0201.codigo)?.text ?? '').trim();
  let url = '';
  try { url = JSON.parse(cv(C0201.quadro)?.value || 'null')?.url ?? ''; } catch { url = ''; }

  const runs = await (await colRuns()).find({ itemId }, { projection: { _id: 1, boardId: 1, etapas: 1, tudo: 1 } as any }).toArray();
  const boardId = url.match(/\/boards\/(\d+)/)?.[1] ?? runs.find((r) => r.boardId)?.boardId ?? '';
  const docs = runs.length ? await (await colDocs()).countDocuments({ _id: { $in: runs.map((r) => r._id) } } as any) : 0;

  // Algo rodando no servidor impede a exclusão (a geração regravaria a execução apagada).
  const ocupadas = runs.flatMap((r) => [...rodando.keys()].filter((k) => k.startsWith(`${r._id}:`)));
  const bloqueio = ocupadas.length ? 'Há geração ou gravação em andamento neste projeto. Espere terminar para excluir.' : '';

  const hub = await gql('query ($b: ID!, $v: [CompareValue!]!) { items_page_by_column_values(limit: 50, board_id: $b, columns: [{ column_id: "item_0201", column_values: $v }]) { items { id } } }', { b: String(B_HUB), v: [itemId] })
    .then((x: any) => (x?.items_page_by_column_values?.items ?? []).map((y: any) => String(y.id)))
    .catch(() => [] as string[]);

  let quadro: Alvo['quadro'] = null;
  let pasta: Alvo['pasta'] = null;
  let calculadora: Alvo['calculadora'] = null;
  if (boardId) {
    const b = (await gql('query ($b: [ID!]) { boards(ids: $b) { id name board_folder_id workspace_id } }', { b: [boardId] }))?.boards?.[0];
    if (!b) avisos.push('O quadro [PLAN] do link não existe mais ou você não tem acesso a ele; só o link será limpo.');
    else {
      quadro = { id: String(b.id), nome: b.name };
      if (String(b.workspace_id) !== String(WS)) avisos.push('O quadro [PLAN] está fora do espaço da CoPlan; a pasta não será apagada.');
      else if (b.board_folder_id) {
        // Sobe até a pasta de topo do projeto (o modelo cria subpastas dentro dela).
        let id = String(b.board_folder_id);
        for (let k = 0; k < 4; k++) {
          const f = await PASTA(id);
          const pai = f?.parent?.id ? String(f.parent.id) : '';
          if (!pai || pai === String(PASTA_ATIVOS)) break;
          id = pai;
        }
        const topo = await PASTA(id);
        if (topo && codigo && String(topo.name).toLowerCase().includes(codigo.toLowerCase())) {
          const subpastas: { id: string; nome: string }[] = [];
          const quadros: { id: string; nome: string }[] = [];
          const fila = [topo];
          while (fila.length) {
            const f = fila.shift();
            for (const c of f.children ?? []) quadros.push({ id: String(c.id), nome: c.name });
            for (const s of f.sub_folders ?? []) { subpastas.push({ id: String(s.id), nome: s.name }); const sf = await PASTA(String(s.id)); if (sf) fila.push(sf); }
          }
          pasta = { id: String(topo.id), nome: topo.name, subpastas, quadros };
        } else avisos.push(`A pasta do quadro não tem o código ${codigo || '(sem código)'} no nome; só o quadro [PLAN] será excluído, a pasta fica.`);
      }
      // Calculadora de Riscos v3: projeto no 09.1 ligado a este quadro e riscos dele no 09.4.
      const ps = await gql('query ($b: [ID!]) { boards(ids: $b) { items_page(limit: 500) { items { id name column_values(ids: ["link_mm7nck8b"]) { value } } } } }', { b: [String(B_PROJ)] }).catch(() => null);
      const p = (ps?.boards?.[0]?.items_page?.items ?? []).find((x: any) => {
        try { return (JSON.parse(x.column_values?.[0]?.value || 'null')?.url ?? '').includes(`/boards/${boardId}`); } catch { return false; }
      });
      if (p) {
        const rs = await gql('query ($b: ID!, $v: [CompareValue!]!) { items_page_by_column_values(limit: 500, board_id: $b, columns: [{ column_id: "rel_proj", column_values: $v }]) { items { id } } }', { b: String(B_RISCOS), v: [String(p.id)] })
          .then((x: any) => (x?.items_page_by_column_values?.items ?? []).map((y: any) => String(y.id)))
          .catch(async () => {
            // Coluna de conexão sem busca por valor: filtra pela chave "<projeto>|<risco>".
            const y = await gql('query ($b: [ID!], $q: ItemsQuery) { boards(ids: $b) { items_page(limit: 500, query_params: $q) { items { id } } } }', { b: [String(B_RISCOS)], q: { rules: [{ column_id: 'chave', compare_value: [`${p.id}|`], operator: 'contains_text' }] } });
            return (y?.boards?.[0]?.items_page?.items ?? []).map((z: any) => String(z.id));
          });
        calculadora = { projetoId: String(p.id), nome: p.name, riscos: rs };
      }
    }
  }
  return { projeto: { id: itemId, nome: it.name, codigo }, execucoes: runs.map((r) => r._id), documentos: docs, registrosHub: hub, quadro, pasta, calculadora, avisos, bloqueio };
}

export const previaExclusao = createServerFn()
  .validator(z.object({ itemId: z.string() }))
  .handler(async ({ data }) => {
    ctxOuErro();
    await tokenIA();
    return alvosExclusao(data.itemId);
  });

async function excluirItens(ids: string[]) {
  for (let i = 0; i < ids.length; i += 10) {
    const corpo = ids.slice(i, i + 10).map((id, k) => `d${k}: delete_item(item_id: ${Number(id)}) { id }`);
    await gql(`mutation { ${corpo.join(' ')} }`);
  }
}

/** Exclui tudo do planejamento. Quadros e pastas vão para a lixeira da monday (recuperáveis por 30 dias). */
export const excluirPlanejamento = createServerFn()
  .validator(z.object({ itemId: z.string(), confirmacao: z.string() }))
  .handler(async ({ data }) => {
    ctxOuErro();
    await tokenIA();
    if (data.confirmacao.trim() !== 'EXCLUIR') throw new Error('Para excluir, confirme digitando EXCLUIR.');
    const a = await alvosExclusao(data.itemId);
    if (a.bloqueio) throw new Error(a.bloqueio);
    const feito: string[] = [];
    const falhas: string[] = [];
    const tentar = async (rotulo: string, fn: () => Promise<unknown>) => {
      try { await fn(); feito.push(rotulo); } catch (e) { falhas.push(`${rotulo}: ${e instanceof Error ? e.message : String(e)}`); }
    };

    // 1. Quadros da pasta do projeto ([PLAN] e os criados pelo modelo), depois as subpastas e a pasta.
    const quadros = a.pasta ? a.pasta.quadros : a.quadro ? [a.quadro] : [];
    if (a.quadro && !quadros.some((q) => q.id === a.quadro!.id)) quadros.unshift(a.quadro);
    let quadrosOk = true;
    for (const q of quadros) {
      const antes = falhas.length;
      await tentar(`quadro "${q.nome}" excluído`, () => gql('mutation ($b: ID!) { delete_board(board_id: $b) { id } }', { b: q.id }));
      if (falhas.length > antes) quadrosOk = false;
    }
    if (a.pasta) {
      if (quadrosOk) {
        for (const s of [...a.pasta.subpastas].reverse()) await tentar(`pasta "${s.nome}" excluída`, () => gql('mutation ($f: ID!) { delete_folder(folder_id: $f) { id } }', { f: s.id }));
        await tentar(`pasta "${a.pasta.nome}" excluída`, () => gql('mutation ($f: ID!) { delete_folder(folder_id: $f) { id } }', { f: a.pasta!.id }));
      } else falhas.push('As pastas ficaram porque algum quadro não pôde ser excluído.');
    }

    // 2. Calculadora de Riscos v3 (09.4 e 09.1).
    if (a.calculadora) {
      if (a.calculadora.riscos.length) await tentar(`${a.calculadora.riscos.length} riscos excluídos do 09.4`, () => excluirItens(a.calculadora!.riscos));
      await tentar('projeto excluído do 09.1', () => excluirItens([a.calculadora!.projetoId]));
    }

    // 3. Link "Quadro do Planejamento" no 02.01 (o botão Criar quadro de planejamento volta a valer).
    await tentar('link do quadro limpo no 02.01', () => gql('mutation ($b: ID!, $i: ID!, $v: JSON!) { change_multiple_column_values(board_id: $b, item_id: $i, column_values: $v) { id } }', {
      b: String(B_0201), i: data.itemId, v: JSON.stringify({ [C0201.quadro]: {} }),
    }));

    // 4. Registro no 09.0 e dados do hub (execuções, documentos e planilhas).
    if (a.registrosHub.length) await tentar('registro excluído do 09.0', () => excluirItens(a.registrosHub));
    if (a.execucoes.length) {
      const db = await mongo();
      await tentar(`${a.execucoes.length} execuções e documentos do hub apagados`, async () => {
        await db.collection<{ _id: string }>('hub_docs').deleteMany({ _id: { $in: a.execucoes } });
        await db.collection('hub_runs').deleteMany({ itemId: data.itemId });
      });
    }
    return { feito, falhas };
  });
