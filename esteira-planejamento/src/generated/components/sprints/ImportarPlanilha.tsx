import { useMemo, useState } from 'react';
import type { Projeto } from '@generated/lib/format';
import { tituloDe } from '@generated/lib/format';
import type { CamposSprint } from '@generated/hooks/useSprints';
import { casarProjeto, lerColagem, lerTabela, sprint } from '@generated/lib/sprints';
import { FileSpreadsheet } from 'lucide-react';
import { GROUP_ESTEIRA } from '@generated/lib/grupos';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@components/ui/select';
import { Textarea } from '@components/ui/textarea';
import { Button } from '@components/ui/button';

const IGNORAR = '_';

/**
 * Colagem da aba Alocação da planilha. Casa cada linha com o 02.01 pelo nome (sem código);
 * as que não casam podem ser ligadas à mão ou ignoradas. Grava só no banco do app.
 */
export function ImportarPlanilha({ base, importar, onClose }: {
  base: Projeto[]; importar: (l: CamposSprint[]) => Promise<boolean>; onClose: () => void;
}) {
  const [texto, setTexto] = useState('');
  const [tabela, setTabela] = useState<{ nome: string; linhas: string[][] } | null>(null);
  const [erroArq, setErroArq] = useState<string | null>(null);
  const [manual, setManual] = useState<Record<number, string>>({});
  const [gravando, setGravando] = useState(false);
  const linhas = useMemo(
    () => (tabela ? lerTabela(tabela.linhas) : lerColagem(texto)).map((l) => ({ l, p: casarProjeto(l.nome, base, GROUP_ESTEIRA) })),
    [texto, tabela, base],
  );
  /** .xlsx (aba "Alocação" ou a primeira), .csv ou .tsv. */
  const abrirArquivo = async (f: File | undefined) => {
    setErroArq(null);
    setManual({});
    if (!f) return;
    try {
      if (/\.(csv|tsv|txt)$/i.test(f.name)) {
        setTabela(null);
        setTexto(await f.text());
        return;
      }
      const { default: lerXlsx, readSheetNames } = await import('read-excel-file');
      const abas = await readSheetNames(f);
      const aba = abas.find((a) => a.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().includes('alocacao')) ?? abas[0];
      const rows = await lerXlsx(f, { sheet: aba });
      const cel = (v: unknown) => (v instanceof Date ? `${String(v.getUTCDate()).padStart(2, '0')}/${String(v.getUTCMonth() + 1).padStart(2, '0')}/${v.getUTCFullYear()}` : v == null ? '' : String(v));
      setTabela({ nome: `${f.name} · aba ${aba}`, linhas: rows.map((r) => r.map(cel)) });
    } catch (e) {
      console.error('Falha ao ler a planilha', e);
      setTabela(null);
      setErroArq('Não foi possível ler o arquivo. Use .xlsx, .csv ou cole o texto.');
    }
  };
  const esteira = useMemo(() => base.filter((p) => p.group?.id === GROUP_ESTEIRA).sort((a, b) => tituloDe(a).localeCompare(tituloDe(b), 'pt-BR')), [base]);
  const finais = linhas.map((x, i) => ({ ...x, id: x.p?.id ?? (manual[i] && manual[i] !== IGNORAR ? manual[i] : null) }));
  const prontos = finais.filter((x) => x.id);
  const naoCasados = linhas.map((x, i) => ({ ...x, i })).filter((x) => !x.p);

  const ok = async () => {
    setGravando(true);
    const porId = new Map<string, CamposSprint>();
    for (const x of prontos) porId.set(x.id!, { itemId: x.id!, sprintInicio: x.l.sprintInicio ?? '', sprintFim: x.l.sprintFim ?? '', especialista: x.l.especialista, observacao: x.l.observacao });
    const r = await importar([...porId.values()]);
    setGravando(false);
    if (r) onClose();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-base">Importar da planilha</DialogTitle>
          <DialogDescription>
            Envie a planilha (.xlsx ou .csv) ou, na aba Alocação, selecione tudo (Ctrl+A), copie (Ctrl+C) e cole aqui. Entram sprint início, sprint fim, especialista e replanejamentos. Status, prioridade, ponto focal e gerente continuam vindo do 02.01, que não é alterado.
          </DialogDescription>
        </DialogHeader>
        <label className="flex cursor-pointer items-center gap-3 rounded-[var(--radius-lg)] border border-dashed border-input px-4 py-3 text-[13px] hover:border-[hsl(var(--primary)/0.6)]">
          <FileSpreadsheet className="size-5 text-primary" aria-hidden />
          <span className="flex min-w-0 flex-col">
            <span className="font-medium text-foreground">{tabela ? tabela.nome : 'Enviar planilha'}</span>
            <span className="text-xs text-muted-foreground">{tabela ? 'Clique para trocar o arquivo' : '.xlsx (aba Alocação), .csv ou .tsv'}</span>
          </span>
          <input type="file" accept=".xlsx,.csv,.tsv,.txt" className="sr-only" onChange={(e) => void abrirArquivo(e.target.files?.[0])} />
        </label>
        {erroArq && <p className="text-xs text-[hsl(var(--danger))]">{erroArq}</p>}
        <Textarea value={texto} onChange={(e) => { setTexto(e.target.value); setTabela(null); setManual({}); }} rows={4} placeholder="…ou cole aqui as linhas da aba Alocação" className="font-mono text-xs" />
        {linhas.length > 0 && (
          <div className="flex max-h-72 flex-col gap-2 overflow-y-auto text-[13px]">
            <p className="text-muted-foreground">{linhas.length} linha(s) lidas · {linhas.length - naoCasados.length} casadas com o 02.01 · {naoCasados.length} sem correspondência</p>
            {naoCasados.map((x) => (
              <div key={x.i} className="grid gap-1 rounded-[var(--radius-md)] border border-border p-2">
                <span className="text-foreground">{x.l.nome}</span>
                <span className="text-xs text-muted-foreground">{x.l.sprintInicio ? sprint(x.l.sprintInicio).curto : 'sem sprint'}{x.l.sprintFim ? ` → ${sprint(x.l.sprintFim).curto}` : ''}</span>
                <Select value={manual[x.i] ?? IGNORAR} onValueChange={(v) => setManual((m) => ({ ...m, [x.i]: v }))}>
                  <SelectTrigger aria-label={`Projeto do 02.01 para ${x.l.nome}`} className="h-11 text-xs md:h-8"><SelectValue /></SelectTrigger>
                  <SelectContent className="max-h-72">
                    <SelectItem value={IGNORAR} className="text-xs">Ignorar esta linha</SelectItem>
                    {esteira.map((p) => <SelectItem key={p.id} value={p.id} className="text-xs">{tituloDe(p)}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            ))}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button onClick={ok} disabled={gravando || !prontos.length}>{gravando ? 'Importando…' : `Importar ${prontos.length} projeto(s)`}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
