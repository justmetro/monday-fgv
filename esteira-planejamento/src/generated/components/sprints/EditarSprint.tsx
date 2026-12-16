import { useMemo, useState } from 'react';
import type { Projeto } from '@generated/lib/format';
import { tituloDe } from '@generated/lib/format';
import type { CamposSprint } from '@generated/hooks/useSprints';
import { sprint, sprintAtual, somarSprints } from '@generated/lib/sprints';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@components/ui/select';
import { Input } from '@components/ui/input';
import { Textarea } from '@components/ui/textarea';
import { Button } from '@components/ui/button';

const NENHUMA = '_';

/** Edita os campos da planilha (só no app). */
export function EditarSprint({ projeto, atual, salvar, onClose }: {
  projeto: Projeto; atual: CamposSprint | null; salvar: (c: CamposSprint) => Promise<boolean>; onClose: () => void;
}) {
  const [ini, setIni] = useState(atual?.sprintInicio ?? '');
  const [fim, setFim] = useState(atual?.sprintFim ?? '');
  const [esp, setEsp] = useState(atual?.especialista ?? '');
  const [obs, setObs] = useState(atual?.observacao ?? '');
  const [salvando, setSalvando] = useState(false);
  const opcoes = useMemo(() => {
    const base = Array.from({ length: 41 }, (_, i) => somarSprints(sprintAtual(), i - 8));
    return [...new Set([...base, ...[atual?.sprintInicio, atual?.sprintFim].filter((x): x is string => !!x)])].sort();
  }, [atual]);
  const fimInvalido = !!ini && !!fim && fim < ini;
  const seletor = (v: string, set: (x: string) => void, rot: string) => (
    <Select value={v || NENHUMA} onValueChange={(x) => set(x === NENHUMA ? '' : x)}>
      <SelectTrigger aria-label={rot} className="h-11 text-[13px] md:h-9"><SelectValue /></SelectTrigger>
      <SelectContent className="max-h-72">
        <SelectItem value={NENHUMA} className="text-[13px]">Sem sprint</SelectItem>
        {opcoes.map((o) => <SelectItem key={o} value={o} className="text-[13px]">{sprint(o).rotulo}</SelectItem>)}
      </SelectContent>
    </Select>
  );
  const ok = async () => {
    setSalvando(true);
    const r = await salvar({ itemId: projeto.id, sprintInicio: ini, sprintFim: fim, especialista: esp, observacao: obs });
    setSalvando(false);
    if (r) onClose();
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-base">{tituloDe(projeto)}</DialogTitle>
          <DialogDescription>Esses campos ficam só no app. O 02.01 não é alterado.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 text-[13px]">
          <label className="grid gap-1"><span className="text-muted-foreground">Sprint início</span>{seletor(ini, setIni, 'Sprint início')}</label>
          <label className="grid gap-1"><span className="text-muted-foreground">Sprint fim</span>{seletor(fim, setFim, 'Sprint fim')}</label>
          {fimInvalido && <p className="text-xs text-[hsl(var(--danger))]">A sprint fim é anterior à sprint início.</p>}
          <label className="grid gap-1"><span className="text-muted-foreground">Especialista</span><Input value={esp} onChange={(e) => setEsp(e.target.value)} maxLength={300} /></label>
          <label className="grid gap-1"><span className="text-muted-foreground">Observação (replanejamentos)</span><Textarea value={obs} onChange={(e) => setObs(e.target.value)} maxLength={2000} rows={3} /></label>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button onClick={ok} disabled={salvando || fimInvalido}>{salvando ? 'Salvando…' : 'Salvar'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
