import { randomBytes, createHash } from 'node:crypto';
import type http from 'node:http';
import { mongo } from './mongo';

type Doc = { _id: string; [k: string]: unknown };
const col = async () => (await mongo()).collection<Doc>('app_oauth');

let cache: { at: number; token: string | null } | null = null;
const TTL = 5 * 60 * 1000;
const TOKEN_URL = 'https://auth.monday.com/oauth_ms/oauth/token';

/** OAuth 2.1: o token de acesso expira; renova com o refresh_token guardado. */
async function renovar(d: Doc, slot = 'token'): Promise<string | null> {
  const c = await (await col()).findOne({ _id: 'cliente' });
  const r = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ grant_type: 'refresh_token', refresh_token: d.refreshToken, client_id: c?.clientId, client_secret: process.env.CLIENT_SECRET }),
  });
  const j = (await r.json().catch(() => null)) as { access_token?: string; refresh_token?: string; expires_in?: number } | null;
  if (!j?.access_token) { console.error('[oauth] renovação falhou', r.status, JSON.stringify(j).slice(0, 300)); return null; }
  await (await col()).updateOne({ _id: slot }, { $set: { accessToken: j.access_token, refreshToken: j.refresh_token ?? d.refreshToken, expiraEm: j.expires_in ? Date.now() + j.expires_in * 1000 : null } });
  return j.access_token;
}

/** Token da Cobrança de Medições: autorização própria (/oauth/start?alvo=cobranca); sem ela, usa o token do app. */
let cacheCob: { at: number; token: string | null; nome: string | null } | null = null;
export async function tokenCobranca(): Promise<{ token: string | null; nome: string | null }> {
  if (!cacheCob || Date.now() - cacheCob.at >= TTL) {
    try {
      const d = await (await col()).findOne({ _id: 'token_cobranca' });
      let t = typeof d?.accessToken === 'string' ? d.accessToken : null;
      if (d && t && d.refreshToken && typeof d.expiraEm === 'number' && d.expiraEm - Date.now() < 10 * 60 * 1000) t = (await renovar(d, 'token_cobranca')) ?? t;
      cacheCob = { at: Date.now(), token: t, nome: typeof d?.nome === 'string' ? d.nome : null };
    } catch { cacheCob = { at: Date.now(), token: null, nome: null }; }
  }
  if (cacheCob.token) return { token: cacheCob.token, nome: cacheCob.nome };
  const d = await (await col()).findOne({ _id: 'token' }).catch(() => null);
  return { token: await tokenOAuth(), nome: typeof d?.nome === 'string' ? d.nome : null };
}

export async function tokenOAuth(): Promise<string | null> {
  if (cache && Date.now() - cache.at < TTL) return cache.token;
  try {
    const d = await (await col()).findOne({ _id: 'token' });
    let t = typeof d?.accessToken === 'string' ? d.accessToken : null;
    if (d && t && d.refreshToken && typeof d.expiraEm === 'number' && d.expiraEm - Date.now() < 10 * 60 * 1000) t = (await renovar(d)) ?? t;
    cache = { at: Date.now(), token: t };
  } catch (e) {
    console.error('[oauth] leitura do token', e);
    cache = { at: Date.now(), token: null };
  }
  return cache.token;
}

let conhecido = '';
export function lembrarCliente(clientId: unknown, accountId: unknown) {
  const c = String(clientId ?? ''), a = String(accountId ?? '');
  if (!c || conhecido === `${c}|${a}`) return;
  conhecido = `${c}|${a}`;
  col().then((x) => x.updateOne({ _id: 'cliente' }, { $set: { clientId: c, accountId: a } }, { upsert: true })).catch(() => { conhecido = ''; });
}

function pagina(res: http.ServerResponse, status: number, texto: string) {
  if (status >= 400) {
    console.error('[oauth]', status, texto);
    col().then((x) => x.updateOne({ _id: 'erro' }, { $set: { status, texto, em: new Date().toISOString() } }, { upsert: true })).catch(() => null);
  }
  res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(`<!doctype html><meta charset="utf-8"><title>Autorização do app</title><body style="font-family:system-ui;padding:40px;max-width:560px">${texto}</body>`);
}

function retorno(req: http.IncomingMessage) {
  if (process.env.OAUTH_REDIRECT_URI) return process.env.OAUTH_REDIRECT_URI;
  let host = String(req.headers['x-forwarded-host'] ?? req.headers.host ?? '').split(',')[0].trim();
  const m = host.match(/^([a-z0-9]+)---(service-\d+-[a-z0-9]+)-[a-z0-9]+-[a-z]+\.a\.run\.app$/);
  if (m) host = `${m[1]}-${m[2]}.us.monday.app`;
  return `https://${host}/oauth/callback`;
}

export async function oauthStart(req: http.IncomingMessage, res: http.ServerResponse) {
  const c = await (await col()).findOne({ _id: 'cliente' });
  if (!c?.clientId) return pagina(res, 409, '<p>Abra o app uma vez dentro do monday e depois volte a este link.</p>');
  const state = randomBytes(24).toString('hex');
  const alvo = new URL(req.url ?? '/', 'http://x').searchParams.get('alvo') === 'cobranca' ? 'cobranca' : '';
  const verifier = randomBytes(48).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  await (await col()).updateOne({ _id: 'state' }, { $set: { state, verifier, alvo, at: Date.now() } }, { upsert: true });
  const url = new URL('https://auth.monday.com/oauth2/authorize');
  url.searchParams.set('client_id', String(c.clientId));
  url.searchParams.set('redirect_uri', retorno(req));
  url.searchParams.set('state', state);
  url.searchParams.set('code_challenge', challenge);
  url.searchParams.set('code_challenge_method', 'S256');
  res.writeHead(302, { Location: url.toString(), 'Cache-Control': 'no-store' });
  res.end();
}

export async function oauthCallback(req: http.IncomingMessage, res: http.ServerResponse, url: URL) {
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const x = await col();
  const s = await x.findOne({ _id: 'state' });
  if (!code || !state || s?.state !== state || Date.now() - Number(s?.at ?? 0) > 15 * 60 * 1000) {
    return pagina(res, 400, '<p>Link de autorização inválido ou expirado. Abra /oauth/start de novo.</p>');
  }
  await x.deleteOne({ _id: 'state' });
  const c = await x.findOne({ _id: 'cliente' });
  const r = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: c?.clientId, client_secret: process.env.CLIENT_SECRET, code, redirect_uri: retorno(req), code_verifier: s?.verifier, grant_type: 'authorization_code' }),
  });
  const j = (await r.json().catch(() => null)) as { access_token?: string; refresh_token?: string; expires_in?: number; error?: string; error_description?: string } | null;
  if (!j?.access_token) return pagina(res, 400, `<p>O monday recusou a autorização: ${String(j?.error_description ?? j?.error ?? r.status).replace(/[<>]/g, '')}</p>`);
  const me = await fetch('https://api.monday.com/v2', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: j.access_token, 'API-Version': '2026-10' },
    body: JSON.stringify({ query: '{ me { id name kind } }' }),
  }).then((y) => y.json()).catch(() => null) as { data?: { me?: { id: string; name: string; kind: string } } } | null;
  const u = me?.data?.me;
  if (u?.kind !== 'admin') {
    console.error('[oauth] me', JSON.stringify(me).slice(0, 500));
    return pagina(res, 403, '<p>Só um admin da conta FGV DGPE pode autorizar o app.</p>');
  }
  const slot = s?.alvo === 'cobranca' ? 'token_cobranca' : 'token';
  await x.updateOne({ _id: slot }, { $set: { accessToken: j.access_token, refreshToken: j.refresh_token ?? null, expiraEm: j.expires_in ? Date.now() + j.expires_in * 1000 : null, userId: String(u.id), nome: u.name, em: new Date().toISOString() } }, { upsert: true });
  cache = null; cacheCob = null;
  return pagina(res, 200, `<p>${slot === 'token_cobranca' ? 'Cobrança de Medições autorizada' : 'App autorizado'} por ${u.name.replace(/[<>]/g, '')}. Pode fechar esta aba e recarregar o app no monday.</p>`);
}

export async function oauthStatus(res: http.ServerResponse) {
  const d = await (await col()).findOne({ _id: 'token' });
  const e = await (await col()).findOne({ _id: 'erro' });
  const cob = await (await col()).findOne({ _id: 'token_cobranca' });
  res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify({ autorizado: !!d?.accessToken, por: d?.nome ?? null, em: d?.em ?? null, cobranca: cob ? { por: cob.nome ?? null, em: cob.em ?? null } : null, ultimoErro: e ? { status: e.status, texto: e.texto, em: e.em } : null }));
}
