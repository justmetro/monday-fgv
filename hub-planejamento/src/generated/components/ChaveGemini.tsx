// "Minha chave do Gemini": cada pessoa cadastra, testa e apaga a própria chave. A chave não volta para a tela.
import { useEffect, useState } from 'react';
import { KeyRound, X } from 'lucide-react';
import { mondayClient } from '@/context/MondayContextProvider';
import { minhasChaves, salvarChaveGemini, testarChaveGemini, excluirChaveGemini, salvarPrefsIA } from '@generated/server/chaves';
import { errorMessage } from '@generated/lib/monday';
import { fonteModelo, MODELOS } from '@generated/lib/modelos';
import { Botao, Aviso, Campo, Cartao, cx } from '@generated/components/ui';

interface Situacao { gemini: { final: string; salvaEm: string } | null; teste: { em: string; ok: boolean; motivo?: string } | null; prefs: { modelo?: string; reserva?: string } }

export function ChaveGemini({ modelos }: { modelos: (string | undefined)[] }) {
  const [sit, setSit] = useState<Situacao | null>(null);
  const [aberto, setAberto] = useState(false);
  const [valor, setValor] = useState('');
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState<{ tom: 'ok' | 'erro' | 'info'; texto: string } | null>(null);
  const [confirmaExcluir, setConfirmaExcluir] = useState(false);

  // Ao abrir, carrega a situação e testa a chave em silêncio se o último teste tiver mais de um dia.
  useEffect(() => {
    minhasChaves().then(async (x) => {
      const s0 = x as Situacao;
      setSit(s0);
      if (s0.gemini && (!s0.teste || Date.now() - Date.parse(s0.teste.em) > 24 * 3600_000)) {
        await testarChaveGemini().catch(() => null);
        setSit((await minhasChaves()) as Situacao);
      }
    }).catch(() => null);
  }, []);
  const efetivos = [sit?.prefs?.modelo || modelos[0], sit?.prefs?.reserva || modelos[1]];
  const usaGemini = efetivos.some((m) => m && fonteModelo(m) === 'google');
  const falta = sit !== null && !sit.gemini && usaGemini;
  const quebrada = !!sit?.gemini && sit.teste?.ok === false;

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
    setSit((await minhasChaves()) as Situacao);
    setMsg(r.ok ? { tom: 'ok', texto: 'A chave está funcionando.' } : { tom: 'erro', texto: `A chave não funcionou (${r.motivo}).` });
  });
  const excluir = () => fazer('excluir', async () => {
    setSit((await excluirChaveGemini()) as Situacao);
    setConfirmaExcluir(false);
    setMsg({ tom: 'info', texto: 'Chave apagada do hub. Para usar o Gemini de novo, cadastre outra.' });
  });
  const mudarPref = (campo: 'modelo' | 'reserva', v: string) => fazer('prefs', async () => {
    setSit((await salvarPrefsIA({ data: { ...(sit?.prefs ?? {}), [campo]: v } })) as Situacao);
  });
  const abrirStudio = () => {
    const url = 'https://aistudio.google.com/apikey';
    mondayClient.execute('openLinkInTab', { url }).catch(() => window.open(url, '_blank'));
  };

  return (
    <>
      <Botao className="whitespace-nowrap" variante="fantasma" onClick={() => { setAberto(true); setMsg(null); }} title="Sua chave pessoal do Gemini e a sua IA padrão e de reserva">
        <KeyRound className={cx('h-4 w-4', (falta || quebrada) && 'text-destructive')} /> Minhas IAs{quebrada ? ' · chave com problema' : falta ? ' · sem chave Gemini' : ''}
      </Botao>
      {aberto && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/30 p-4 pt-20" onClick={() => setAberto(false)}>
          <div className="w-full max-w-lg" onClick={(e) => e.stopPropagation()}>
          <Cartao className="p-5 space-y-3">
            <div className="flex items-start gap-2">
              <div className="flex-1">
                <div className="text-[15px] font-semibold">Minhas IAs</div>
                <p className="mt-1 text-[12.5px] text-muted-foreground">
                  Para usar os modelos Gemini, cada pessoa usa a própria chave do Google AI Studio. Ela fica criptografada no servidor do hub, ligada ao seu usuário da monday, e só é usada nas gerações que você iniciar. O hub não mostra a chave de volta.
                </p>
              </div>
              <button onClick={() => setAberto(false)} className="text-muted-foreground hover:text-foreground" aria-label="Fechar"><X className="h-4 w-4" /></button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-[12px] text-muted-foreground">Minha IA padrão
                <select className="mt-1 w-full rounded-lg border border-input bg-background/60 px-2 h-8 text-[12.5px] text-foreground" value={sit?.prefs?.modelo ?? ''} onChange={(e) => mudarPref('modelo', e.target.value)}>
                  <option value="">A da execução</option>
                  {MODELOS.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
                </select>
              </label>
              <label className="text-[12px] text-muted-foreground">Minha reserva
                <select className="mt-1 w-full rounded-lg border border-input bg-background/60 px-2 h-8 text-[12.5px] text-foreground" value={sit?.prefs?.reserva ?? ''} onChange={(e) => mudarPref('reserva', e.target.value)}>
                  <option value="">A da execução</option>
                  {MODELOS.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
                </select>
              </label>
            </div>
            <p className="text-[12px] text-muted-foreground">Valem nas gerações que você iniciar, em qualquer projeto. Com Gemini, se um modelo bater a cota grátis, o hub tenta os outros modelos Gemini com a sua chave antes de ir para a reserva.</p>
            <div className="text-[13px] font-medium pt-1">Chave do Gemini</div>
            {sit?.gemini ? (
              <Aviso tom={quebrada ? 'erro' : 'ok'}>
                Chave salva, termina em …{sit.gemini.final} (desde {new Date(sit.gemini.salvaEm).toLocaleDateString('pt-BR')}).
                {sit.teste && (sit.teste.ok ? ` Testada em ${new Date(sit.teste.em).toLocaleString('pt-BR')}.` : ` No último teste (${new Date(sit.teste.em).toLocaleString('pt-BR')}) o Google recusou: ${sit.teste.motivo ?? ''}. Cadastre uma chave nova.`)}
              </Aviso>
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
            <p className="text-[12px] text-muted-foreground">Antes de ir para qualquer IA, o hub troca CPF, CNPJ, e-mail e telefone dos documentos por marcadores. No plano grátis da API do Gemini, o Google pode usar o conteúdo enviado para melhorar os produtos dele. Confira os termos antes de usar com documentos do cliente.</p>
            {msg && <Aviso tom={msg.tom}>{msg.texto}</Aviso>}
          </Cartao>
          </div>
        </div>
      )}
    </>
  );
}
