import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import mondaySdk from 'monday-sdk-js';

const monday = mondaySdk();
export const mondayClient = monday as unknown as {
  api: (q: string, o?: { variables?: Record<string, unknown>; apiVersion?: string }) => Promise<any>;
  execute: (t: string, o?: unknown) => Promise<any>;
  storage: { instance: { getItem: (k: string) => Promise<any>; setItem: (k: string, v: string) => Promise<any> } };
};
type Ctx = { context: Record<string, any> | null; isLoading: boolean };
const C = createContext<Ctx>({ context: null, isLoading: true });

export function MondayContextProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Ctx>({ context: null, isLoading: true });
  useEffect(() => {
    const off = monday.listen('context', (res: { data: Record<string, unknown> }) => setState({ context: res.data, isLoading: false }));
    monday.get('context').then((res: { data: Record<string, unknown> }) => setState({ context: res.data, isLoading: false })).catch(() => setState({ context: null, isLoading: false }));
    return () => { if (typeof off === 'function') off(); };
  }, []);
  return <C.Provider value={state}>{children}</C.Provider>;
}

export function useMondayContext() {
  return useContext(C);
}
