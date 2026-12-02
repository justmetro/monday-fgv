// Cache local (IndexedDB) das demandas, por quadro. Falhas são ignoradas: sem cache o app só busca de novo.
import type { Demanda, Meta } from './api';

export type Cache = { em: number; meta: Meta; dados: Demanda[] };

const DB = 'painel-demandas';
const STORE = 'cache';

function abrir(): Promise<IDBDatabase> {
  return new Promise((ok, falha) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => falha(r.error);
  });
}

export async function lerCache(boardId: number): Promise<Cache | null> {
  try {
    const db = await abrir();
    return await new Promise((ok) => {
      const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(String(boardId));
      req.onsuccess = () => ok((req.result as Cache) ?? null);
      req.onerror = () => ok(null);
    });
  } catch {
    return null;
  }
}

export async function salvarCache(boardId: number, c: Cache): Promise<void> {
  try {
    const db = await abrir();
    await new Promise<void>((ok) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(c, String(boardId));
      tx.oncomplete = () => ok();
      tx.onerror = () => ok();
    });
  } catch { /* sem cache */ }
}
