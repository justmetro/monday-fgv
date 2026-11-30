import { useMemo, useState } from 'react';
import { FileUp, Loader2, X } from 'lucide-react';
import type { AbsenceDoc } from '@generated/models';
import { saveAbsence } from '@generated/server/storage';
import { buildAbsenceImport, voltaOf, type AbsenceImportRow, type ImportPerson } from '@generated/lib/absenceImport';

interface Props {
  people: ImportPerson[];
  absences: (AbsenceDoc & { id: string })[];
  clientClaim: { email: string; id: string; name: string; isAdmin?: boolean } | undefined;
  onClose: () => void;
  onDone: () => void;
}

type Row = AbsenceImportRow & { include: boolean; result?: 'ok' | string };

const br = (iso: string) => (iso ? iso.split('-').reverse().join('/') : '—');
const field = 'h-8 rounded border border-input bg-background px-2 text-xs';
const MATCH_CLS: Record<AbsenceImportRow['match'], string> = {
  exato: 'bg-muted text-foreground',
  provável: 'bg-amber-100 text-amber-900',
  ambíguo: 'bg-amber-100 text-amber-900',
  'não encontrado': 'bg-destructive/10 text-destructive',
};

/** Registro de afastamentos em lote: lê o arquivo ou texto, mostra nomes e datas para conferência e grava só o que for confirmado. */
export function AbsenceImportModal({ people, absences, clientClaim, onClose, onDone }: Props) {
  const [text, setText] = useState('');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const sortedPeople = useMemo(() => [...people].sort((a, b) => a.name.localeCompare(b.name)), [people]);
  const existingKey = useMemo(() => new Set(absences.filter((a) => !a.removido).map((a) => `${a.email.toLowerCase().trim()}|${a.inicio}`)), [absences]);
  const isDup = (r: Row) => existingKey.has(`${r.email.toLowerCase()}|${r.inicio}`);
  const valid = (r: Row) => Boolean(r.email && r.inicio && (!r.fim || r.fim >= r.inicio));

  const analyze = (content: string) => {
    setMsg(null);
    const built = buildAbsenceImport(content, people, new Date().getFullYear());
    if (built.length === 0) { setRows(null); return setMsg('Nenhuma linha com nome e datas foi encontrada.'); }
    setRows(built.map((r) => {
      const row: Row = { ...r, include: false };
      row.include = valid(row) && row.match === 'exato' && !existingKey.has(`${row.email.toLowerCase()}|${row.inicio}`);
      return row;
    }));
  };

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    const content = await f.text();
    setText(content);
    analyze(content);
  };

  const set = (id: string, patch: Partial<Row>) => setRows((list) => (list ?? []).map((r) => {
    if (r.id !== id) return r;
    const next = { ...r, ...patch, result: undefined };
    if (!('include' in patch)) next.include = valid(next) && !isDup(next);
    return next;
  }));

  const chosen = (rows ?? []).filter((r) => r.include && valid(r) && r.result !== 'ok');

  const confirm = async () => {
    if (chosen.length === 0) return;
    setBusy(true);
    setMsg(null);
    let ok = 0, fail = 0;
    for (const r of chosen) {
      try {
        await saveAbsence({ data: { email: r.email, tipo: r.tipo, inicio: r.inicio, volta: r.fim ? voltaOf(r.fim) : null, origem: 'geral', clientClaim } });
        ok++;
        setRows((list) => (list ?? []).map((x) => (x.id === r.id ? { ...x, result: 'ok', include: false } : x)));
      } catch (e) {
        fail++;
        setRows((list) => (list ?? []).map((x) => (x.id === r.id ? { ...x, result: (e as Error).message || 'Erro ao gravar' } : x)));
      }
    }
    setBusy(false);
    setMsg(`${ok} afastamento(s) registrado(s)${fail ? `; ${fail} com erro (veja na tabela)` : ''}.`);
    if (ok) onDone();
  };

  const counts = useMemo(() => {
    const c = { total: rows?.length ?? 0, revisar: 0, dup: 0 };
    (rows ?? []).forEach((r) => { if (r.match !== 'exato' || r.problem) c.revisar++; if (isDup(r)) c.dup++; });
    return c;
  }, [rows, existingKey]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-label="Importar afastamentos">
      <div className="w-full max-w-6xl rounded-3xl bg-card border border-border p-6 space-y-4 shadow-xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold text-foreground">Importar afastamentos</h3>
            <p className="text-xs text-muted-foreground mt-1">
              Envie um CSV ou TXT, ou cole a lista (uma pessoa por linha, ex.: “Ana Oyafuço (04 a 23/11)”). As datas do arquivo são o primeiro e o último dia fora; a volta é o dia seguinte. Nada é gravado antes da sua confirmação.
            </p>
          </div>
          <button type="button" onClick={onClose} disabled={busy} aria-label="Fechar" className="p-2 rounded-full hover:bg-muted"><X className="w-4 h-4" /></button>
        </div>

        {!rows && (
          <div className="space-y-3">
            <label className="inline-flex items-center gap-2 h-9 px-4 rounded-full border border-border text-xs font-medium hover:bg-muted cursor-pointer">
              <FileUp className="w-3.5 h-3.5" /> Escolher arquivo (.csv, .txt)
              <input type="file" accept=".csv,.txt,text/csv,text/plain" className="hidden" onChange={(e) => void onFile(e.target.files?.[0])} />
            </label>
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={10} placeholder="Ou cole a lista aqui"
              className="w-full rounded border border-input bg-background p-2 text-xs font-mono" />
            <button type="button" onClick={() => analyze(text)} disabled={!text.trim()} className="h-9 px-5 rounded-full bg-primary text-primary-foreground text-xs font-medium disabled:opacity-50">
              Analisar
            </button>
          </div>
        )}

        {rows && (
          <>
            <p className="text-xs text-muted-foreground">
              {counts.total} período(s) lido(s) · {counts.revisar} para conferir (nome não exato ou datas não entendidas) · {counts.dup} já registrado(s), desmarcado(s).
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="text-muted-foreground">
                  <tr className="text-left">
                    <th className="px-2 py-2">Gravar</th>
                    <th className="px-2 py-2">No arquivo</th>
                    <th className="px-2 py-2">Pessoa</th>
                    <th className="px-2 py-2">Tipo</th>
                    <th className="px-2 py-2">Primeiro dia fora</th>
                    <th className="px-2 py-2">Último dia fora</th>
                    <th className="px-2 py-2">Volta</th>
                    <th className="px-2 py-2">Situação</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const others = sortedPeople.filter((p) => !r.candidates.some((c) => c.email === p.email));
                    return (
                      <tr key={r.id} className="border-t border-border align-top">
                        <td className="px-2 py-2">
                          <input type="checkbox" aria-label="Gravar esta linha" checked={r.include} disabled={busy || !valid(r) || r.result === 'ok'}
                            onChange={(e) => set(r.id, { include: e.target.checked })} />
                        </td>
                        <td className="px-2 py-2 max-w-[220px] text-muted-foreground break-words" title={r.source}>{r.source}</td>
                        <td className="px-2 py-2 min-w-[220px]">
                          <select aria-label="Pessoa" className={`${field} w-full`} value={r.email} disabled={busy}
                            onChange={(e) => set(r.id, { email: e.target.value, match: e.target.value ? 'exato' : 'não encontrado' })}>
                            <option value="">— escolher —</option>
                            {r.candidates.length > 0 && (
                              <optgroup label="Sugestões">
                                {r.candidates.map((p) => <option key={p.email} value={p.email}>{p.name} · {p.email}</option>)}
                              </optgroup>
                            )}
                            <optgroup label="Todas as pessoas">
                              {others.map((p) => <option key={p.email} value={p.email}>{p.name} · {p.email}</option>)}
                            </optgroup>
                          </select>
                        </td>
                        <td className="px-2 py-2">
                          <select aria-label="Tipo" className={field} value={r.tipo} disabled={busy} onChange={(e) => set(r.id, { tipo: e.target.value as Row['tipo'] })}>
                            <option value="Férias">Férias</option>
                            <option value="Licença">Licença</option>
                          </select>
                        </td>
                        <td className="px-2 py-2"><input type="date" aria-label="Primeiro dia fora" className={field} value={r.inicio} disabled={busy} onChange={(e) => set(r.id, { inicio: e.target.value, problem: null })} /></td>
                        <td className="px-2 py-2"><input type="date" aria-label="Último dia fora" className={field} value={r.fim} disabled={busy} onChange={(e) => set(r.id, { fim: e.target.value, problem: null })} /></td>
                        <td className="px-2 py-2 whitespace-nowrap tabular-nums">{br(voltaOf(r.fim))}</td>
                        <td className="px-2 py-2 space-y-1">
                          <span className={`inline-block rounded-full px-2 py-0.5 ${MATCH_CLS[r.match]}`}>{r.match}</span>
                          {r.problem && <p className="text-destructive">{r.problem}</p>}
                          {r.fim && r.inicio && r.fim < r.inicio && <p className="text-destructive">Último dia antes do início</p>}
                          {isDup(r) && r.result !== 'ok' && <p className="text-muted-foreground">Já registrado com esse início</p>}
                          {r.result === 'ok' && <p className="text-foreground font-medium">Gravado</p>}
                          {r.result && r.result !== 'ok' && <p className="text-destructive">{r.result}</p>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        {msg && <output className="block text-xs text-foreground bg-muted rounded-lg p-2.5">{msg}</output>}

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
          {rows && <button type="button" onClick={() => { setRows(null); setMsg(null); }} disabled={busy} className="h-11 px-4 rounded-full border border-border text-xs hover:bg-muted disabled:opacity-50">Voltar</button>}
          <button type="button" onClick={onClose} disabled={busy} className="h-11 px-4 rounded-full border border-border text-xs hover:bg-muted disabled:opacity-50">Fechar</button>
          {rows && (
            <button type="button" onClick={() => void confirm()} disabled={busy || chosen.length === 0}
              className="h-11 px-5 rounded-full bg-primary text-primary-foreground text-xs font-medium hover:opacity-90 disabled:opacity-50 inline-flex items-center justify-center gap-2">
              {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Confirmar e gravar {chosen.length}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
