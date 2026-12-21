import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ExternalLink } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@components/ui/dialog';
import { Spinner } from '@components/ui/spinner';
import { criarProjeto } from '@generated/server/projetos';
import { STATUS_POR_TEMP } from '@generated/lib/status';
import { btnNeutro } from '@generated/components/alocacao/cards';
import type { AlocCtx } from '@generated/components/alocacao/ctx';

const ABRANGENCIAS = ['Nacional', 'Estadual', 'Municipal', 'Internacional'] as const;
type Abrangencia = (typeof ABRANGENCIAS)[number];
const UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO', 'BR', 'INT'];
const SGI_BUSCA = 'https://sgi.dgpe.fgv.br/prospeccao/gestao';

export interface PendenteCadastro { id: string; nomeRelatorio: string; temp: string }

/** "[BA | SEC BA] ..." → BA; "[BR | ...]" → BR. */
export const ufDoNome = (nome: string) => {
  const m = nome.match(/^\s*\[\s*([A-Za-z]{2,3})\s*\|/);
  const uf = m?.[1].toUpperCase() ?? '';
  return UFS.includes(uf) ? uf : '';
};
/** Municipal agencies: SME, SEME, SEMED, SEMEC, SMEC, SMED, Prefeitura. */
export const abrangenciaPadrao = (uf: string, nome: string): Abrangencia =>
  (uf === 'BR' ? 'Nacional' : uf === 'INT' ? 'Internacional' : /\b(SME|SEME|SEMED|SEMEC|SMEC|SMED|PREFEITURA)\b/i.test(nome.match(/\[[^\]]*\]/)?.[0] ?? '') ? 'Municipal' : 'Estadual');
/** "R$ 1.741.920,00" / "1741920" → number; empty → null; invalid → NaN. */
const lerValor = (s: string) => {
  const t = s.replace(/R\$|\s/g, '');
  if (!t) return null;
  const n = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t);
  return Number.isFinite(n) && n >= 0 ? n : NaN;
};

const inputCls = 'h-11 w-full rounded-[var(--radius-sm)] border border-input bg-background px-2 text-[13px] md:h-8';
const labelCls = 'flex flex-col gap-1 text-xs text-muted-foreground';

/**
 * Registers a report line without a 02.01 match as a new esteira project. The SGI name is the reference;
 * projects not registered in the SGI yet go in as CODSGI.
 */
export function CadastrarProjetoDialog({ ctx, pendente, onClose }: { ctx: AlocCtx; pendente: PendenteCadastro | null; onClose: () => void }) {
  const [codigo, setCodigo] = useState('');
  const [semSgi, setSemSgi] = useState(false);
  const [nome, setNome] = useState('');
  const [link, setLink] = useState('');
  const [valor, setValor] = useState('');
  const [uf, setUf] = useState('');
  const [abrangencia, setAbrangencia] = useState<Abrangencia>('Estadual');
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!pendente) return;
    const u = ufDoNome(pendente.nomeRelatorio);
    setCodigo(''); setSemSgi(false); setNome(pendente.nomeRelatorio.trim()); setLink(''); setValor('');
    setUf(u); setAbrangencia(abrangenciaPadrao(u, pendente.nomeRelatorio));
  }, [pendente]);

  const status = pendente ? STATUS_POR_TEMP[pendente.temp] : undefined;
  const cod = semSgi ? 'CODSGI' : codigo.trim();
  const v = lerValor(valor);
  const erro = !nome.trim() ? 'Informe o nome.'
    : !semSgi && !/^\d{4}\/\d{3}$/.test(cod) ? 'Código do SGI no formato 2026/082 (ou marque “Ainda não cadastrado no SGI”).'
    : !semSgi && !/^https:\/\/sgi\.dgpe\.fgv\.br\//.test(link.trim()) ? 'Cole o link da ficha técnica no SGI.'
    : Number.isNaN(v) ? 'Valor inválido.'
    : !uf ? 'Escolha a UF.'
    : !status ? `A temperatura “${pendente?.temp || 'sem cor'}” não tem status de cadastro.`
    : null;

  const salvar = async () => {
    if (!pendente || erro) return;
    setSalvando(true);
    try {
      const res = await criarProjeto({ data: {
        codigo: cod, nome: nome.trim(), linkSgi: semSgi ? (link.trim() || null) : link.trim(),
        valor: v as number | null, abrangencia, uf, temp: pendente.temp,
      } });
      if (res?.item) ctx.onItem(res.item);
      await ctx.api.descartarPendente(pendente.id);
      const renomeado = nome.trim() !== pendente.nomeRelatorio.trim();
      toast.success(`Cadastrado no 02.01: ${cod} ${nome.trim()}`, {
        description: renomeado ? `Nome do relatório era “${pendente.nomeRelatorio}”. Avise Negócios para ajustar o material.` : `Status Planejamento: ${status}`,
        duration: renomeado ? 12000 : 5000,
      });
      onClose();
    } catch (e) {
      console.error('Falha ao cadastrar no 02.01', e);
      toast.error('Não foi possível cadastrar no 02.01', { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Dialog open={!!pendente} onOpenChange={(o) => !o && !salvando && onClose()}>
      <DialogContent className="w-[calc(100vw-24px)] max-w-lg rounded-[var(--radius-lg)] border-border bg-popover shadow-none">
        <DialogHeader>
          <DialogTitle>Cadastrar na esteira (02.01)</DialogTitle>
          <DialogDescription>
            No relatório: {pendente?.nomeRelatorio}. Busque o nome em Negócios → Prospecções no SGI e use o código e o nome de lá.
          </DialogDescription>
        </DialogHeader>
        <a href={SGI_BUSCA} target="_blank" rel="noreferrer" className="inline-flex w-fit items-center gap-1 text-xs text-primary underline underline-offset-2">
          Abrir Prospecções no SGI <ExternalLink className="size-3" aria-hidden />
        </a>
        <div className="grid gap-3 sm:grid-cols-[9rem_1fr]">
          <label className={labelCls}>Código SGI
            <input className={inputCls} value={semSgi ? 'CODSGI' : codigo} disabled={semSgi} placeholder="2026/082" onChange={(e) => setCodigo(e.target.value)} />
          </label>
          <label className={labelCls}>Nome (como está no SGI)
            <input className={inputCls} value={nome} onChange={(e) => setNome(e.target.value)} />
          </label>
        </div>
        <label className="flex items-center gap-2 text-xs text-foreground">
          <input type="checkbox" checked={semSgi} onChange={(e) => setSemSgi(e.target.checked)} /> Ainda não cadastrado no SGI (entra como CODSGI)
        </label>
        <label className={labelCls}>Link do SGI (ficha técnica){semSgi ? ' — opcional' : ''}
          <input className={inputCls} value={link} placeholder="https://sgi.dgpe.fgv.br/prospeccao/detalhamento/…/ficha-tecnica" onChange={(e) => setLink(e.target.value)} />
        </label>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className={labelCls}>Valor do contrato
            <input className={inputCls} value={valor} placeholder="R$ 0,00" inputMode="decimal" onChange={(e) => setValor(e.target.value)} />
          </label>
          <label className={labelCls}>Abrangência
            <select className={inputCls} value={abrangencia} onChange={(e) => setAbrangencia(e.target.value as Abrangencia)}>
              {ABRANGENCIAS.map((a) => <option key={a}>{a}</option>)}
            </select>
          </label>
          <label className={labelCls}>UF
            <select className={inputCls} value={uf} onChange={(e) => setUf(e.target.value)}>
              <option value="">—</option>
              {UFS.map((u) => <option key={u}>{u}</option>)}
            </select>
          </label>
        </div>
        <p className="text-xs text-muted-foreground">
          Temperatura {pendente?.temp || '—'} → Status Planejamento <span className="text-foreground">{status ?? '—'}</span> · Status Prospecção {pendente?.temp === 'Assinado' ? 'Assinada' : 'Em negociação'}
        </p>
        {erro && <p className="text-xs text-[hsl(var(--farol-red))]">{erro}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={salvando} className={btnNeutro}>Cancelar</button>
          <button type="button" onClick={() => void salvar()} disabled={!!erro || salvando}
            className="inline-flex h-11 items-center gap-2 rounded-[var(--radius-md)] bg-primary px-3 text-[13px] font-medium text-primary-foreground disabled:opacity-50 md:h-8">
            {salvando && <Spinner className="size-3.5" />} Cadastrar no 02.01
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
