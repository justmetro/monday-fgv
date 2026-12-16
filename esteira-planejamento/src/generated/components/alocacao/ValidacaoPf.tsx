import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { ArrowRight } from 'lucide-react';
import { cn } from '@lib/utils';
import { codigoDe } from '@generated/lib/format';
import { updateProjeto } from '@generated/server/projetos';
import { curtoPf, pfFinal } from '@generated/lib/pontosFocais';
import { casa } from '@generated/lib/alocacao';
import { Spinner } from '@components/ui/spinner';
import { NomeLink } from '@generated/components/NomeLink';
import { Secao } from '@generated/components/alocacao/cards';
import type { AlocCtx } from '@generated/components/alocacao/ctx';

/**
 * Pontos focais projetados: ao validar, a coluna Ponto Focal do 02.01 recebe a pessoa (trocar substitui,
 * adicionar soma aos atuais). Até lá nada muda no quadro.
 */
export function ValidacaoPf({ ctx }: { ctx: AlocCtx }) {
  const { pf, modelo, api, q } = ctx;
  const linhas = useMemo(() => pf.pendentes.flatMap((x) => {
    const p = modelo.porId.get(x.data.projetoId);
    return p && casa(q, p.name, p.cdigoProjeto, x.data.pessoaNome) ? [{ x, p }] : [];
  }), [pf.pendentes, modelo.porId, q]);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [rodando, setRodando] = useState(false);
  if (!linhas.length) return null;
  const marcadas = linhas.filter((l) => sel.has(l.x.id));

  const validar = async () => {
    setRodando(true);
    let ok = 0;
    const falhas: string[] = [];
    for (const { x, p } of marcadas) {
      try {
        const ids = pfFinal(p, x.data);
        const r = await updateProjeto({ data: { id: p.id, changes: { pontoFocal: ids.map((id) => ({ id })) } } });
        if (r?.item) ctx.onItem(r.item);
        const gravou = await api.mudarStatusPf([x.id], 'Validada', true);
        if (!gravou) throw new Error('gravado no 02.01, mas continua Pendente no app — valide de novo');
        ok++;
      } catch (e) {
        console.error('Falha ao validar ponto focal', p.id, e);
        falhas.push(`${codigoDe(p) ?? p.name}: ${e instanceof Error ? e.message : 'erro'}`);
      }
    }
    setRodando(false);
    setSel(new Set());
    if (falhas.length) toast.error(`${ok} validado(s) · ${falhas.length} com falha`, { description: falhas.join('\n'), duration: 15000 });
    else toast.success(`${ok} ponto(s) focal(is) gravado(s) no 02.01`);
  };

  return (
    <Secao titulo={`Pontos focais pendentes (${linhas.length})`} aside={
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <button type="button" onClick={() => setSel(new Set(linhas.map((l) => l.x.id)))} className="h-11 rounded-full bg-[hsl(var(--surface-2))] px-3 hover:bg-[hsl(var(--surface-3))] md:h-8">Selecionar todos</button>
        <button type="button" onClick={() => void validar()} disabled={!marcadas.length || rodando}
          className="inline-flex h-11 items-center gap-1.5 rounded-full bg-primary px-3 font-medium text-primary-foreground hover:bg-[hsl(var(--primary)/0.88)] disabled:opacity-50 md:h-8">
          {rodando && <Spinner className="size-3.5" />} Validar e gravar no 02.01{marcadas.length ? ` (${marcadas.length})` : ''}
        </button>
      </div>
    }>
      <ul className="divide-y divide-border">
        {linhas.map(({ x, p }) => {
          const atuais = (p.pontoFocal ?? []).map((a) => curtoPf(String(a.id), a.name));
          const final = pfFinal(p, x.data).map((id) => curtoPf(id, id === x.data.pessoaId ? x.data.pessoaNome : (p.pontoFocal ?? []).find((a) => String(a.id) === id)?.name));
          return (
            <li key={x.id} className={cn('flex flex-wrap items-center gap-3 px-4 py-2 text-[13px]', sel.has(x.id) && 'bg-[hsl(var(--accent-soft))]')}>
              <input type="checkbox" checked={sel.has(x.id)} aria-label={`Selecionar ${p.name}`} className="size-4"
                onChange={() => setSel((s) => { const n = new Set(s); if (n.has(x.id)) n.delete(x.id); else n.add(x.id); return n; })} />
              <span className="min-w-0 flex-1 basis-60"><NomeLink p={p} /></span>
              <span className="flex items-center gap-1.5 text-muted-foreground">
                {atuais.length ? atuais.join(', ') : 'Sem ponto focal'}<ArrowRight className="size-3.5" aria-hidden /><span className="font-medium text-foreground">{final.join(', ')}</span>
              </span>
              <span className="text-[11px] text-[hsl(var(--fg-subtle))]">{x.data.modo === 'trocar' ? 'troca' : 'adicionar'} · {x.data.autor.split(' ')[0]}</span>
            </li>
          );
        })}
      </ul>
    </Secao>
  );
}
