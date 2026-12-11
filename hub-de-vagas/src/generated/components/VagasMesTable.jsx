import { Fragment, useMemo, useState } from 'react';
import { monthKey } from '@generated/lib/data';
import { canon, clean, normKey } from '@generated/lib/normalize';
import { cn } from '@lib/utils';

const SEM_MES = 'Sem mês';
const mesOf = (v) => clean(v.msRefIncioPrevistoVaga) ?? SEM_MES;
const sortMes = (a, b) => (a === SEM_MES ? 1 : b === SEM_MES ? -1 : monthKey(a) - monthKey(b));

// Item 4: preenchidas × pendentes por mês de referência (geral e por modalidade de contratação).
const SEM_PROJ = 'Sem projeto';
const projOf = (v) => clean(v.projeto) ?? SEM_PROJ;

export default function VagasMesTable({ vagas, onOpen }) {
  const [mode, setMode] = useState('geral');
  const [open, setOpen] = useState(null); // { m, mod, kind: 'p' | 'n' }
  const { meses, mods, cell, projetos } = useMemo(() => {
    const list = vagas.filter((v) => normKey(v.statusDaVaga) !== 'cancelada');
    const c = new Map();
    const pj = new Map(); // `${mes}|${mod}|${p|n}` → Map(projeto → n)
    const ms = new Set(); const md = new Set();
    list.forEach((v) => {
      const m = mesOf(v); const mod = canon(v.modalidadeDeContratao) ?? 'Sem modalidade';
      ms.add(m); md.add(mod);
      [`${m}|*`, `${m}|${mod}`].forEach((k) => {
        const x = c.get(k) ?? { p: 0, n: 0 }; const kind = v._alocada ? 'p' : 'n'; x[kind] += 1; c.set(k, x);
        const pk = `${k}|${kind}`; const mp = pj.get(pk) ?? new Map(); mp.set(projOf(v), (mp.get(projOf(v)) ?? 0) + 1); pj.set(pk, mp);
      });
    });
    return { meses: [...ms].sort(sortMes), mods: [...md].sort((a, b) => a.localeCompare(b, 'pt')), cell: (m, mod) => c.get(`${m}|${mod}`) ?? { p: 0, n: 0 },
      projetos: (m, mod, kind) => [...(pj.get(`${m}|${mod}|${kind}`) ?? new Map())].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt')) };
  }, [vagas]);
  const cols = mode === 'geral' ? ['*'] : mods;
  const tot = (mod) => meses.reduce((s, m) => { const x = cell(m, mod); return { p: s.p + x.p, n: s.n + x.n }; }, { p: 0, n: 0 });
  const isOpenCell = (m, mod, kind) => open && open.m === m && open.mod === mod && open.kind === kind;
  const toggle = (m, mod, kind) => setOpen(isOpenCell(m, mod, kind) ? null : { m, mod, kind });
  const Num = ({ x, m, mod }) => (
    <>
      <td className="border-l border-border px-2 py-1.5 text-right tabular-nums">
        <button disabled={!m || !x.p} onClick={() => toggle(m, mod, 'p')} aria-expanded={isOpenCell(m, mod, 'p')}
          className={cn(x.p ? 'text-[hsl(var(--success))] hover:underline' : 'text-muted-foreground', isOpenCell(m, mod, 'p') && 'underline')}>{x.p || '—'}</button>
      </td>
      <td className="px-2 py-1.5 text-right tabular-nums">
        <button disabled={!m || !x.n} onClick={() => toggle(m, mod, 'n')} aria-expanded={isOpenCell(m, mod, 'n')}
          className={cn(x.n ? 'font-medium text-destructive hover:underline' : 'text-muted-foreground', isOpenCell(m, mod, 'n') && 'underline')}>{x.n || '—'}</button>
      </td>
    </>
  );
  const Detail = ({ m }) => {
    if (!open || open.m !== m) return null;
    const list = projetos(open.m, open.mod, open.kind);
    const what = `${open.kind === 'p' ? 'preenchidas' : 'pendentes'}${open.mod === '*' ? '' : ` · ${open.mod}`}`;
    return (
      <tr className="bg-accent/30">
        <td colSpan={1 + cols.length * 2} className="px-3 py-2">
          <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
            <span>Projetos com vagas {what} em {m}</span>
            {m !== SEM_MES && open.kind === 'n' && <button onClick={() => onOpen(m)} className="text-primary hover:underline">Abrir todas as vagas do mês</button>}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {list.map(([pr, n]) => (
              <button key={pr} disabled={m === SEM_MES || open.kind === 'p'} onClick={() => onOpen(m, pr === SEM_PROJ ? null : pr)}
                className="inline-flex items-center gap-2 rounded-full border border-border bg-background/60 px-2.5 py-0.5 text-xs hover:border-primary/50 disabled:hover:border-border">
                {pr}<span className={cn('tabular-nums', open.kind === 'p' ? 'text-[hsl(var(--success))]' : 'text-destructive')}>{n}</span>
              </button>
            ))}
          </div>
        </td>
      </tr>
    );
  };
  return (
    <section className="rounded-md border border-border bg-card p-4">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-medium">Vagas por mês de referência · preenchidas × pendentes</h2>
        <div className="flex rounded-full border border-border p-0.5 text-xs" aria-label="Visão">
          {[['geral', 'Visão geral'], ['mod', 'Por modalidade']].map(([k, l]) => (
            <button key={k} onClick={() => setMode(k)} aria-pressed={mode === k} className={cn('h-7 rounded-full px-3', mode === k ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}>{l}</button>
          ))}
        </div>
      </div>
      <div className="max-h-96 overflow-auto rounded-md border border-border">
        <table className="w-full min-w-[420px] text-xs">
          <thead className="sticky top-0 bg-card text-muted-foreground">
            <tr><th rowSpan={2} className="px-2 py-1.5 text-left font-normal">Mês de referência</th>{cols.map((c) => <th key={c} colSpan={2} className="border-l border-border px-2 py-1.5 text-center font-medium">{c === '*' ? 'Total' : c}</th>)}</tr>
            <tr>{cols.map((c) => [<th key={`${c}p`} className="border-l border-border px-2 py-1 text-right font-normal">Preench.</th>, <th key={`${c}n`} className="px-2 py-1 text-right font-normal">Pend.</th>])}</tr>
          </thead>
          <tbody>
            {meses.map((m) => (
              <Fragment key={m}>
                <tr className="border-t border-border"><th scope="row" className="px-2 py-1.5 text-left font-normal">{m}</th>{cols.map((c) => <Num key={c} x={cell(m, c)} m={m} mod={c} />)}</tr>
                <Detail m={m} />
              </Fragment>
            ))}
            <tr className="border-t-2 border-border font-medium"><th scope="row" className="px-2 py-1.5 text-left">Total</th>{cols.map((c) => <Num key={c} x={tot(c)} m={null} mod={c} />)}</tr>
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-[11px] text-muted-foreground">Preenchida = vaga fechada (status Preenchida, data de preenchimento ou forma de preenchimento concluída). Pendente = demais, exceto canceladas. Clique em um número para ver os projetos daquele mês; clique num projeto para abrir as vagas.</p>
    </section>
  );
}
