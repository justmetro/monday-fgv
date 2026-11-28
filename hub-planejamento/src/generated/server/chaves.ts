// Chave pessoal do Gemini de cada usuário da monday. Fica criptografada no banco do app (AES-256-GCM),
// nunca volta para o navegador e pode ser apagada pelo próprio usuário.
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { mongo } from '../../../server/mongo';
import { currentCtx } from '../../../server/context';
import { MODELOS } from '@generated/lib/modelos';

const agora = () => new Date().toISOString();
function ctxOuErro() {
  const c = currentCtx();
  if (!c) throw new Error('Sessão inválida.');
  return c;
}

interface Cifrada { dados: string; iv: string; tag: string; final: string; salvaEm: string }
interface Teste { em: string; ok: boolean; motivo?: string }
/** IA padrão e reserva da pessoa: valem nas gerações que ela iniciar, acima das escolhidas na execução. */
export interface PrefsIA { modelo?: string; reserva?: string }
interface DocChaves { _id: string; gemini?: Cifrada | null; teste?: Teste | null; prefs?: PrefsIA }
const colChaves = async () => (await mongo()).collection<DocChaves>('hub_chaves');

// Segredo do servidor (CLIENT_SECRET do app); se ele mudar, as chaves salvas deixam de abrir e precisam ser cadastradas de novo.
function segredo() {
  const s = process.env.CLIENT_SECRET;
  if (!s) throw new Error('O servidor está sem CLIENT_SECRET para proteger as chaves.');
  return createHash('sha256').update(`hub-planejamento:chaves:${s}`).digest();
}

function cifrar(texto: string): Cifrada {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', segredo(), iv);
  const dados = Buffer.concat([c.update(texto, 'utf8'), c.final()]);
  return { dados: dados.toString('base64'), iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), final: texto.slice(-4), salvaEm: agora() };
}
function decifrar(x: Cifrada): string {
  const d = createDecipheriv('aes-256-gcm', segredo(), Buffer.from(x.iv, 'base64'));
  d.setAuthTag(Buffer.from(x.tag, 'base64'));
  return Buffer.concat([d.update(Buffer.from(x.dados, 'base64')), d.final()]).toString('utf8');
}

/** Chave do Gemini do usuário, para uso só no servidor. Sem chave, devolve null. */
export async function chaveGeminiDe(userId: string): Promise<string | null> {
  const doc = await (await colChaves()).findOne({ _id: userId });
  if (!doc?.gemini) return null;
  try { return decifrar(doc.gemini); } catch { return null; }
}

/** Testa a chave na API do Google sem gastar cota de geração (lista os modelos). */
async function testar(chave: string): Promise<{ ok: boolean; motivo?: string }> {
  try {
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1', { headers: { 'x-goog-api-key': chave }, signal: AbortSignal.timeout(20_000) });
    if (r.ok) return { ok: true };
    const j: any = await r.json().catch(() => null);
    return { ok: false, motivo: `${r.status}: ${String(j?.error?.message ?? '').slice(0, 200)}` };
  } catch (e) {
    return { ok: false, motivo: (e as Error).message };
  }
}

const situacao = (doc: DocChaves | null) => ({
  gemini: doc?.gemini ? { final: doc.gemini.final, salvaEm: doc.gemini.salvaEm } : null,
  teste: doc?.gemini ? doc.teste ?? null : null,
  prefs: doc?.prefs ?? {},
});

/** Preferências de IA da pessoa e o final da chave (para registrar quem gerou com qual chave). */
export async function perfilIA(userId: string): Promise<{ prefs: PrefsIA; finalGemini: string | null }> {
  const doc = await (await colChaves()).findOne({ _id: userId });
  return { prefs: doc?.prefs ?? {}, finalGemini: doc?.gemini?.final ?? null };
}

export const minhasChaves = createServerFn().handler(async () => {
  const c = ctxOuErro();
  return situacao(await (await colChaves()).findOne({ _id: c.userId }));
});

export const salvarChaveGemini = createServerFn()
  .validator(z.object({ chave: z.string().min(20).max(200) }))
  .handler(async ({ data }) => {
    const c = ctxOuErro();
    const chave = data.chave.trim();
    const t = await testar(chave);
    if (!t.ok) throw new Error(`O Google não aceitou esta chave (${t.motivo}). Confira se copiou a chave inteira do Google AI Studio.`);
    await (await colChaves()).updateOne({ _id: c.userId }, { $set: { gemini: cifrar(chave), teste: { em: agora(), ok: true } } }, { upsert: true });
    return situacao(await (await colChaves()).findOne({ _id: c.userId }));
  });

export const testarChaveGemini = createServerFn().handler(async () => {
  const c = ctxOuErro();
  const chave = await chaveGeminiDe(c.userId);
  if (!chave) return { ok: false, motivo: 'Nenhuma chave salva ou ela não abre mais (cadastre de novo).' };
  const t = await testar(chave);
  await (await colChaves()).updateOne({ _id: c.userId }, { $set: { teste: { em: agora(), ...t } } });
  return t;
});

export const salvarPrefsIA = createServerFn()
  .validator(z.object({ modelo: z.string().optional(), reserva: z.string().optional() }))
  .handler(async ({ data }) => {
    const c = ctxOuErro();
    const ok = (id?: string) => !id || MODELOS.some((m) => m.id === id);
    if (!ok(data.modelo) || !ok(data.reserva)) throw new Error('Modelo de IA desconhecido.');
    await (await colChaves()).updateOne({ _id: c.userId }, { $set: { prefs: { modelo: data.modelo || undefined, reserva: data.reserva || undefined } } }, { upsert: true });
    return situacao(await (await colChaves()).findOne({ _id: c.userId }));
  });

export const excluirChaveGemini = createServerFn().handler(async () => {
  const c = ctxOuErro();
  await (await colChaves()).updateOne({ _id: c.userId }, { $unset: { gemini: '', teste: '' } });
  return situacao(await (await colChaves()).findOne({ _id: c.userId }));
});
