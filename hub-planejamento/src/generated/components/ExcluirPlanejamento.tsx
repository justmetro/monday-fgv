import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { previaExclusao, excluirPlanejamento } from '@generated/server/acoes';
import { errorMessage } from '@generated/lib/monday';
import type { Projeto } from '@generated/lib/quadros';
import { Botao, Cartao, Campo, Aviso, Rotulo } from '@generated/components/ui';

type Previa = Awaited<ReturnType<typeof previaExclusao>>;

/** Exclui o planejamento inteiro (hub, quadro [PLAN], pasta, calculadora e link no 02.01) para recomeçar do zero. */
export function ExcluirPlanejamento({ projeto, onFechar, onExcluido }: { projeto: Projeto; onFechar: () => void; onExcluido: (r: { feito: string[]; falhas: string[] }) => void }) {
  const [previa, setPrevia] = useState<Previa | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [excluindo, setExcluindo] = useState(false);
  const [confirma, setConfirma] = useState('');
  const [erro, setErro] = useState('');

  const ver = async () => {
    setCarregando(true); setErro('');
    try { setPrevia((await previaExclusao({ data: { itemId: projeto.id } })) as Previa); } catch (e) { setErro(errorMessage(e)); } finally { setCarregando(false); }
  };
  useEffect(() => { ver(); }, [projeto.id]);

  const excluir = async () => {
    setExcluindo(true); setErro('');
    try { onExcluido((await excluirPlanejamento({ data: { itemId: projeto.id, confirmacao: confirma } })) as { feito: string[]; falhas: string[] }); } catch (e) { setErro(errorMessage(e)); } finally { setExcluindo(false); }
  };

  const p = previa;
  return (
    <Cartao className="p-4 entra border-destructive/40">
      <div className="text-[15px] font-semibold">Excluir planejamento e recomeçar do zero</div>
      <p className="mt-1 text-[12.5px] text-muted-foreground">Quadros e pastas vão para a lixeira da monday (dá para recuperar por 30 dias). Execuções e documentos do hub são apagados de vez. Os anexos do item no 02.01 ficam.</p>
      {carregando && <div className="mt-3 text-[13px] text-muted-foreground">Levantando o que será excluído…</div>}
      {erro && <div className="mt-3"><Aviso tom="erro">{erro}</Aviso></div>}
      {p && (
        <ul className="mt-3 space-y-1 text-[13px] list-disc pl-5">
          {p.pasta ? (
            <li>Pasta "{p.pasta.nome}"{p.pasta.subpastas.length ? ` e ${p.pasta.subpastas.length} subpastas` : ''}, com {p.pasta.quadros.length} quadros: {p.pasta.quadros.map((q) => q.nome).join(', ')}</li>
          ) : p.quadro ? <li>Quadro "{p.quadro.nome}"</li> : <li>Nenhum quadro [PLAN] vinculado</li>}
          {p.calculadora && <li>Calculadora de Riscos: projeto "{p.calculadora.nome}" no 09.1 e {p.calculadora.riscos.length} riscos no 09.4</li>}
          <li>Link "Quadro do Planejamento" no 02.01 (depois é só clicar de novo em Criar quadro de planejamento)</li>
          <li>{p.registrosHub.length} registro(s) no 09.0, {p.execucoes.length} execução(ões) e {p.documentos} conjunto(s) de documentos do hub</li>
        </ul>
      )}
      {p?.avisos.map((a) => <div key={a} className="mt-2"><Aviso tom="aviso">{a}</Aviso></div>)}
      {p?.bloqueio && <div className="mt-2"><Aviso tom="erro">{p.bloqueio}</Aviso></div>}
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <div><Rotulo>Digite EXCLUIR para confirmar</Rotulo><Campo value={confirma} onChange={(e) => setConfirma(e.target.value)} placeholder="EXCLUIR" /></div>
        <Botao variante="perigo" onClick={excluir} carregando={excluindo} disabled={!p || !!p.bloqueio || confirma.trim() !== 'EXCLUIR'}><Trash2 className="h-4 w-4" /> Excluir tudo</Botao>
        <Botao variante="fantasma" onClick={onFechar} disabled={excluindo}>Cancelar</Botao>
      </div>
    </Cartao>
  );
}
