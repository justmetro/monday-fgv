import { canon } from '@generated/lib/normalize';

// Filtro global de vínculo: por padrão só CLT; RPA e as demais modalidades entram pela caixa de marcação.
export const SEM_VINCULO = 'Sem vínculo';
export const VINCULO_ORDER = ['CLT', 'RPA', 'PJ', 'Estágio', 'Bolsa', SEM_VINCULO];
export const VINCULO_PADRAO = ['CLT'];

const one = (x) => { const c = canon(Array.isArray(x) ? x[0] : x); return typeof c === 'string' && c ? c : SEM_VINCULO; };
export const vinculoVaga = (v) => one(v?.modalidadeDeContratao);
export const vinculoPerfil = (p) => one(p?.vnculo);

export function contarVinculos(data) {
  const out = {};
  const add = (k, t) => { out[k] = out[k] ?? { vagas: 0, perfis: 0 }; out[k][t] += 1; };
  data.vagas.forEach((v) => add(vinculoVaga(v), 'vagas'));
  data.perfis.forEach((p) => add(vinculoPerfil(p), 'perfis'));
  const keys = [...VINCULO_ORDER.filter((k) => out[k]), ...Object.keys(out).filter((k) => !VINCULO_ORDER.includes(k))];
  return keys.map((k) => ({ k, ...out[k] }));
}

export function filtrarPorVinculo(data, sel) {
  const s = new Set(sel);
  return {
    ...data,
    vagas: data.vagas.filter((v) => s.has(vinculoVaga(v))),
    allVagas: data.allVagas.filter((v) => s.has(vinculoVaga(v))),
    perfis: data.perfis.filter((p) => s.has(vinculoPerfil(p))),
  };
}
