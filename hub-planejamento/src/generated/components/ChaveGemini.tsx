// "Minha chave do Gemini": cada pessoa cadastra, testa e apaga a própria chave. A chave não volta para a tela.
import { useEffect, useState } from 'react';
import { KeyRound, X } from 'lucide-react';
import { mondayClient } from '@/context/MondayContextProvider';
import { minhasChaves, salvarChaveGemini, testarChaveGemini, excluirChaveGemini } from '@generated/server/chaves';
import { errorMessage } from '@generated/lib/monday';
import { fonteModelo } from '@generated/lib/modelos';
import { Botao, Aviso, Campo, Cartao, cx } from '@generated/components/ui';

interface Situacao { gemini: { final: string; salvaEm: string } | null }

export function ChaveGemini({ modelos }: { modelos: (string | undefined)[] }) {
  const [sit, setSit] = useState<Situacao | null>(null);
  const [aberto, setAberto] = useState(false);
  const [valor, setValor] = useState('');
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState<{ tom: 'ok' | 'erro' | 'info'; texto: string } | null>(null);
  const [confirmaExcluir, setConfirmaExcluir] = useState(false);

  useEffect(() => { minhasChaves().then((x) => setSit(x as Situacao)).catch(() => null); }, []);
  const usaGemini = modelos.some((m) => m && fonteModelo(m) === 'google');
  const falta = sit !== null && !sit.gemini && usaGemini;

  const fazer = async (k: string, fn: () => Promise<void>) => {
    setBusy(k); setMsg(null);
    try { await fn(); } catch (e) { setMsg({ tom: 'erro', texto: errorMessage(e) }); } finally { setBusy(''); }
  };
  const salvar = () => fazer('salvar', async () => {
    setSit((await salvarChaveGemini({ data: { chave: valor } })) as Situacao);
    setValor('');
    setMsg({ tom: 'ok', texto: 'Chave testada e salva. As gerações com Gemini que você iniciar passam a usar esta chave.' });
  });
  const testar = () => fazer('testar', async () => {
    const r = (await testarChaveGemini()) as { ok: boolean; motivo?: string };
    setMsg(r.ok ? { tom: 'ok', texto: 'A chave está funcionando.' } : { tom: 'erro', texto: `A chave não funcionou (${r.motivo}).` });
  });
  const excluir = () => fazer('excluir', async () => {
    setSit((await excluirChaveGemini()) as Situacao);
    setConfirmaExcluir(false);
    setMsg({ tom: 'info', texto: 'Chave apagada do hub. Para usar o Gemini de novo, cadastre outra.' });
  });
  const abrirStudio = () => {
    const url = 'https://aistudio.google.com/apikey';
    mondayClient.execute('openLinkInTab', { url }).catch(() => window.open(url, '_blank'));
  };

  return (
    <>
      <Botao variante="fantasma" onClick={() => { setAberto(true); setMsg(null); }} title="Cadastrar, testar ou apagar a sua chave pessoal do Gemini">
        <KeyRound className={cx('h-4 w-4', falta && 'text-destructive')} /> Gemini{sit?.gemini ? ` …${sit.gemini.final}` : falta ? ' (sem chave)' : ''}
      </Botao>
      {aberto && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/30 p-4 pt-20" onClick={() => setAberto(false)}>
          <div className="w-full max-w-lg" onClick={(e) => e.stopPropagation()}>
          <Cartao className="p-5 space-y-3">
            <div className="flex items-start gap-2">
              <div className="flex-1">
                <div className="text-[15px] font-semibold">Minha chave do Gemini</div>
                <p className="mt-1 text-[12.5px] text-muted-foreground">
                  Para usar os modelos Gemini, cada pessoa usa a própria chave do Google AI Studio. Ela fica criptografada no servidor do hub, ligada ao seu usuário da monday, e só é usada nas gerações que você iniciar. O hub não mostra a chave de volta.
                </p>
              </div>
              <button onClick={() => setAberto(false)} className="text-muted-foreground hover:text-foreground" aria-label="Fechar"><X className="h-4 w-4" /></button>
            </div>
            {sit?.gemini ? (
              <Aviso tom="ok">Chave salva, termina em …{sit.gemini.final} (desde {new Date(sit.gemini.salvaEm).toLocaleDateString('pt-BR')}).</Aviso>
            ) : (
              <Aviso tom={falta ? 'erro' : 'info'}>Nenhuma chave salva.{falta ? ' A IA escolhida nesta execução é Gemini: sem chave, a geração não roda.' : ''}</Aviso>
            )}
            <div className="flex gap-2">
              <Campo type="password" autoComplete="off" placeholder={sit?.gemini ? 'Colar uma chave nova para trocar' : 'Colar a chave (começa com AIza…)'} value={valor} onChange={(e) => setValor(e.target.value)} />
              <Botao variante="primario" onClick={salvar} carregando={busy === 'salvar'} disabled={valor.trim().length < 20}>Testar e salvar</Botao>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button className="text-[12.5px] underline text-muted-foreground hover:text-foreground" onClick={abrirStudio}>Criar uma chave no Google AI Studio</button>
              <div className="flex-1" />
              {sit?.gemini && <Botao variante="fantasma" onClick={testar} carregando={busy === 'testar'}>Testar a chave salva</Botao>}
              {sit?.gemini && !confirmaExcluir && <Botao variante="fantasma" onClick={() => setConfirmaExcluir(true)}>Excluir chave</Botao>}
              {sit?.gemini && confirmaExcluir && <Botao variante="perigo" onClick={excluir} carregando={busy === 'excluir'}>Confirmar exclusão</Botao>}
            </div>
            <p className="text-[12px] text-muted-foreground">No plano grátis da API do Gemini, o Google pode usar o conteúdo enviado para melhorar os produtos dele. Confira os termos antes de usar com documentos do cliente.</p>
            {msg && <Aviso tom={msg.tom}>{msg.texto}</Aviso>}
          </Cartao>
          </div>
        </div>
      )}
    </>
  );
}
