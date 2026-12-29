// Jobs longos em segundo plano (o gateway do monday code corta requisições após ~60s).
// Registre os jobs do app em JOBS; a tela inicia com startJob e consulta jobState a cada 5s.
import { mongo } from './mongo';
import { consolidateMissing, consolidateWeek } from './communication';
import { reqCtx } from './context';
import { executar as cobrancaMedicoes, enviarSelecionados, deveRodarAgora } from '../src/generated/server/cobranca';
import { atualizarCopia as copiaIndicadores } from '../src/generated/server/indicadores';

export const JOBS: Record<string, (arg?: string) => Promise<unknown>> = {
  weekly: (arg) => (arg ? consolidateWeek(arg) : consolidateMissing()),
  'cobranca-envio': (arg) => reqCtx.run({ userId: 'cron', accountId: '', isAdmin: false, isGuest: false, viaCron: true }, async () => {
    const d = await (await mongo()).collection<{ _id: string; execId: string; chaves: string[] }>('cob_envios').findOne({ _id: String(arg ?? '') });
    if (!d) throw new Error('Pedido de envio não encontrado.');
    return enviarSelecionados(d.execId, d.chaves);
  }),
  cobranca: (arg) => reqCtx.run({ userId: 'cron', accountId: '', isAdmin: false, isGuest: false, viaCron: true }, () => cobrancaMedicoes(arg ?? 'agendamento')),
  // Motor de Indicadores: atualiza a cópia do catálogo e da lista de projetos (diário, de madrugada)
  'indicadores-cache': () => copiaIndicadores().then(() => ({ ok: true })),
  // Agendamento antigo de acessos diários: o % da equipe agora vem da Base do engajamento
  'daily-activity': async () => ({ skipped: true }),
};

export interface JobState { _id: string; kind: string; status: 'rodando' | 'concluido' | 'erro'; startedAt: string; finishedAt?: string; arg?: string; result?: unknown; error?: string }
let running: Promise<void> | null = null;

// Rotinas que esperam a vez quando outra está rodando (antes a chamada era descartada e a semana ficava sem cálculo)
const QUEUED_KINDS = new Set(['weekly', 'indicadores-cache']);
const waiting = new Set<string>();
function queueJob(kind: string, arg?: string) {
  const key = `${kind}|${arg ?? ''}`;
  if (waiting.has(key)) return;
  waiting.add(key);
  let tries = 0;
  const timer = setInterval(async () => {
    try {
      const cur = await jobState();
      const busy = Boolean(running) || (cur?.status === 'rodando' && Date.now() - Date.parse(cur.startedAt) < 20 * 60_000);
      if (busy && ++tries < 90) return;
      clearInterval(timer);
      waiting.delete(key);
      if (!busy) await startJob(kind, arg);
      else console.error(`[job ${kind}] desistiu de esperar a vez`);
    } catch (e) { console.error(`[job ${kind}] fila`, e); }
  }, 30_000);
}

export async function jobState(): Promise<JobState | null> {
  return (await mongo()).collection<JobState>('app_jobs').findOne({ _id: 'current' });
}

export async function startJob(kind: string, arg?: string): Promise<JobState> {
  const fn = JOBS[kind];
  if (!fn) throw new Error(`Job desconhecido: ${kind}`);
  if (kind === 'cobranca' && !arg && !(await deveRodarAgora())) return { _id: 'current', kind, status: 'concluido', startedAt: new Date().toISOString(), result: { pulado: true } };
  const col = (await mongo()).collection<JobState>('app_jobs');
  const cur = await col.findOne({ _id: 'current' });
  if (running || (cur?.status === 'rodando' && Date.now() - Date.parse(cur.startedAt) < 20 * 60_000)) {
    if (cur) {
      if (cur.kind !== kind && QUEUED_KINDS.has(kind)) queueJob(kind, arg);
      return cur;
    }
  }
  const state: JobState = { _id: 'current', kind, status: 'rodando', startedAt: new Date().toISOString(), ...(arg ? { arg } : {}) };
  await col.replaceOne({ _id: 'current' }, state, { upsert: true });
  running = (async () => {
    try {
      const result = await fn(arg);
      await col.updateOne({ _id: 'current' }, { $set: { status: 'concluido', finishedAt: new Date().toISOString(), result } });
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e);
      await col.updateOne({ _id: 'current' }, { $set: { status: 'erro', finishedAt: new Date().toISOString(), error } }).catch(() => null);
      console.error(`[job ${kind}]`, error);
    } finally {
      running = null;
    }
  })();
  return state;
}
