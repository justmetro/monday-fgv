import { useMemo, useState } from 'react';
import { withPreset } from '@generated/lib/modules';
import { canon, clean } from '@generated/lib/normalize';
import { desalocInfo } from '@generated/lib/esteira';
import { EMPTY } from '@generated/lib/engine';
import { vagaArea, perfilArea, familiaLabels } from '@generated/lib/compatibilidadeArea';
import { cn } from '@lib/utils';
import { vinculoVaga, vinculoPerfil } from '@generated/lib/vinculo';

const isOpen = (v) => String(v?.vagaEmAberto ?? '').trim() === '1';
const listOf = (x) => { const c = clean(x); const a = Array.isArray(c) ? c : c ? [c] : []; const u = [...new Set(a.map(canon).filter(Boolean))]; return u.length ? u : [EMPTY]; };

const DIMS = {
  familia: { label: 'Família de área', vaga: (v) => listOf(familiaLabels(vagaArea(v).fams)), pessoa: (p) => listOf(familiaLabels(perfilArea(p).fams)), vf: 'familiaArea', pf: 'familiaArea' },
  vinculo: { label: 'Vínculo', vaga: (v) => [vinculoVaga(v)], pessoa: (p) => [vinculoPerfil(p)], vf: 'modalidadeDeContratao', pf: 'vnculo' },
  uf: { label: 'UF', vaga: (v) => listOf(v.ufDeAtuao), pessoa: (p) => listOf(p.ufDeResidncia), vf: 'ufDeAtuao', pf: 'ufDeResidncia' },
};

// Vagas em aberto × vagas abertas sem match × pessoas disponíveis sem match, lado a lado por família de área ou UF.
export default function OfertaDemanda({ data, go }) {
  const [dim, setDim] = useState('familia');
  const D = DIMS[dim];
  const rows = useMemo(() => {
    const m = new Map();
    const row = (k) => { if (!m.has(k)) m.set(k, { k, abertas: 0, semMatch: 0, comMatch: 0, pessoas: 0, pessoasMatch: 0 }); return m.get(k); };
    data.vagas.filter(isOpen).forEach((v) => D.vaga(v).forEach((k) => { const r = row(k); r.abertas += 1; if (!v._matches.length) r.semMatch += 1; else r.comMatch += 1; }));
    data.perfis.filter((p) => p._emRodada).forEach((p) => D.pessoa(p).forEach((k) => { row(k).pessoasMatch += 1; }));
    data.perfis.filter((p) => desalocInfo(p) && !p._matches.length).forEach((p) => D.pessoa(p).forEach((k) => { row(k).pessoas += 1; }));
    return [...m.values()].sort((a, b) => (a.k === EMPTY) - (b.k === EMPTY) || (b.semMatch + b.pessoas) - (a.semMatch + a.pessoas) || a.k.localeCompare(b.k, 'pt'));
  }, [data, D]);
  const tot = useMemo(() => {
    const ab = data.vagas.filter(isOpen);
    return { abertas: ab.length, semMatch: ab.filter((v) => !v._matches.length).length, comMatch: ab.filter((v) => v._matches.length).length, pessoasMatch: data.perfis.filter((p) => p._emRodada).length, pessoas: data.perfis.filter((p) => desalocInfo(p) && !p._matches.length).length };
  }, [data]);
  const max = Math.max(1, ...rows.map((r) => Math.max(r.abertas, r.pessoas)));

  const openVagas = (k, sem) => go('vagas', withPreset('vagas', 'todas', { filters: { emAberto: ['Sim'], ...(sem === true ? { comMatch: ['Não'] } : sem === 'com' ? { comMatch: ['Sim'] } : {}), ...(k ? { [D.vf]: [k] } : {}) } }));
  const openPessoas = (k) => go('perfis', withPreset('perfis', 'perfis', { filters: { dispSemMatch: ['Sim'], ...(k ? { [D.pf]: [k] } : {}) }, groupBy: [] }));
  const openPessoasMatch = (k) => go('perfis', withPreset('perfis', 'perfis', { filters: { emRodada: ['Sim'], ...(k ? { [D.pf]: [k] } : {}) }, groupBy: [] }));
  const Cell = ({ n, onClick, tone }) => (
    <td className="px-2 py-1.5 text-right tabular-nums">
      <button disabled={!n} onClick={onClick} className={cn(n ? 'hover:underline' : 'text-muted-foreground', n && tone)}>{n || '—'}</button>
    </td>
  );

  return (
    <section className="rounded-md border border-border bg-card p-4">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-sm font-medium">Vagas × pessoas</h2>
          <p className="text-[11px] text-muted-foreground">Vagas em aberto com e sem match, pessoas em match e pessoas disponíveis sem match, lado a lado.</p>
        </div>
        <div className="flex rounded-full border border-border p-0.5 text-xs" aria-label="Agrupar por">
          {Object.entries(DIMS).map(([k, d]) => (
            <button key={k} onClick={() => setDim(k)} aria-pressed={dim === k} className={cn('h-7 rounded-full px-3', dim === k ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}>{d.label}</button>
          ))}
        </div>
      </div>
      <div className="max-h-96 overflow-auto rounded-md border border-border">
        <table className="w-full min-w-[720px] text-xs">
          <thead className="sticky top-0 bg-card text-muted-foreground">
            <tr>
              <th className="px-2 py-1.5 text-left font-normal">{D.label}</th>
              <th className="px-2 py-1.5 text-right font-normal">Vagas em aberto</th>
              <th className="px-2 py-1.5 text-right font-normal">Abertas com match</th>
              <th className="px-2 py-1.5 text-right font-normal">Pessoas em match</th>
              <th className="px-2 py-1.5 text-right font-normal">Abertas sem match</th>
              <th className="px-2 py-1.5 text-right font-normal">Pessoas disponíveis sem match</th>
              <th className="w-[30%] px-2 py-1.5 text-left font-normal">Vagas × pessoas</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.k} className="border-t border-border">
                <th scope="row" className={cn('px-2 py-1.5 text-left font-normal', r.k === EMPTY && 'text-muted-foreground')}>{r.k === EMPTY ? `Sem ${D.label.toLowerCase()} preenchida` : r.k}</th>
                <Cell n={r.abertas} onClick={() => openVagas(r.k, false)} />
                <Cell n={r.comMatch} onClick={() => openVagas(r.k, 'com')} />
                <Cell n={r.pessoasMatch} onClick={() => openPessoasMatch(r.k)} />
                <Cell n={r.semMatch} onClick={() => openVagas(r.k, true)} tone="font-medium text-destructive" />
                <Cell n={r.pessoas} onClick={() => openPessoas(r.k)} tone="font-medium text-primary" />
                <td className="px-2 py-1.5">
                  <div className="flex flex-col gap-0.5" title={`${r.abertas} vagas em aberto · ${r.pessoas} pessoas sem match`}>
                    <span className="h-1.5 rounded-full bg-[hsl(var(--chart-1))]" style={{ width: `${(r.abertas / max) * 100}%` }} />
                    <span className="h-1.5 rounded-full bg-primary" style={{ width: `${(r.pessoas / max) * 100}%` }} />
                  </div>
                </td>
              </tr>
            ))}
            <tr className="border-t-2 border-border font-medium">
              <th scope="row" className="px-2 py-1.5 text-left">Total</th>
              <Cell n={tot.abertas} onClick={() => openVagas(null, false)} />
              <Cell n={tot.comMatch} onClick={() => openVagas(null, 'com')} />
              <Cell n={tot.pessoasMatch} onClick={() => openPessoasMatch(null)} />
              <Cell n={tot.semMatch} onClick={() => openVagas(null, true)} tone="text-destructive" />
              <Cell n={tot.pessoas} onClick={() => openPessoas(null)} tone="text-primary" />
              <td />
            </tr>
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-[11px] text-muted-foreground">{dim === 'familia' && 'Família de área: a do campo no quadro ou, se vazio, a inferida pela Frente de Atuação e o título da vaga, ou pelas Áreas de Atuação e o Papel de Origem da pessoa (mesma regra do Match Automático). '}Pessoa disponível = tem data de disponibilidade e o processo não foi encerrado. Uma vaga ou pessoa com mais de uma {D.label.toLowerCase()} conta em cada uma, por isso as linhas podem somar mais que o total. Clique num número para abrir a lista.</p>
    </section>
  );
}
