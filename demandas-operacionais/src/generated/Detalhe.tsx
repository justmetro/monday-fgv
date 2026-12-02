import { useEffect, useMemo, useState } from 'react';
import DOMPurify from 'dompurify';
import { ExternalLink, MessageSquare, Paperclip, Reply, Send, Sparkles, X } from 'lucide-react';
import { SECOES } from './config';
import { carregarDetalhe, comentar, mudarResponsaveis, mudarStatus, type Arquivo, type Comentario, type Demanda, type Meta } from './api';
import { Avatar, Card, StatusPill, cx, fmtData, fmtDataHora } from './ui';

const limpar = (html: string) => DOMPurify.sanitize(html, { ADD_ATTR: ['target'] });

function Valor({ tipo, text, value }: { tipo: string; text: string; value: any }) {
  if (tipo === 'link') {
    const url = value?.url;
    if (url) return <a href={url} target="_blank" rel="noreferrer" className="break-all text-primary underline">{value?.text || url}</a>;
  }
  if (tipo === 'date') return <>{fmtData(text)}</>;
  if (tipo === 'timeline' && value?.from) return <>{fmtData(value.from)} a {fmtData(value.to)}</>;
  if (tipo === 'long_text') return <div className="whitespace-pre-wrap">{text}</div>;
  return <>{text}</>;
}

function Bloco({ c, onResponder }: { c: Comentario; onResponder: (texto: string) => Promise<void> }) {
  const [aberto, setAberto] = useState(false);
  const [txt, setTxt] = useState('');
  const [env, setEnv] = useState(false);
  return (
    <div className="anim-entrar rounded-2xl bg-card p-3.5 shadow-sm dark:ring-1 dark:ring-white/[0.06]">
      <div className="flex items-center gap-2">
        <Avatar nome={c.autor} foto={c.foto} />
        <span className="text-sm font-medium">{c.autor}</span>
        <span className="text-xs text-muted-foreground">{fmtDataHora(c.created_at)}</span>
      </div>
      <div className="rich mt-2 text-sm leading-relaxed" dangerouslySetInnerHTML={{ __html: limpar(c.body) }} />
      {c.respostas.length > 0 && (
        <div className="mt-3 space-y-2 border-l-2 border-border pl-3">
          {c.respostas.map((r) => (
            <div key={r.id}>
              <div className="flex items-center gap-2">
                <Avatar nome={r.autor} foto={r.foto} size={18} />
                <span className="text-xs font-medium">{r.autor}</span>
                <span className="text-xs text-muted-foreground">{fmtDataHora(r.created_at)}</span>
              </div>
              <div className="rich mt-1 text-sm" dangerouslySetInnerHTML={{ __html: limpar(r.body) }} />
            </div>
          ))}
        </div>
      )}
      {aberto ? (
        <div className="mt-3 flex gap-2">
          <textarea value={txt} onChange={(e) => setTxt(e.target.value)} rows={2} placeholder="Responder" className="flex-1 resize-y rounded-xl bg-muted px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/40" />
          <button
            disabled={!txt.trim() || env}
            onClick={async () => { setEnv(true); try { await onResponder(txt); setTxt(''); setAberto(false); } finally { setEnv(false); } }}
            className="self-end rounded-md bg-foreground px-3 py-1.5 text-sm font-medium text-background disabled:opacity-50"
          >{env ? '...' : 'Enviar'}</button>
        </div>
      ) : (
        <button onClick={() => setAberto(true)} className="mt-2 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-primary"><Reply className="h-3.5 w-3.5" /> Responder</button>
      )}
    </div>
  );
}

const paraHtml = (t: string) => t.split(/\n/).map((l) => `<p>${l.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>`).join('');

export function Detalhe({ d, meta, boardId, conta, onFechar, onAlterado }: {
  d: Demanda; meta: Meta; boardId: number; conta: string; onFechar: () => void; onAlterado: (parcial: Partial<Demanda>) => void;
}) {
  const [comentarios, setComentarios] = useState<Comentario[] | null>(null);
  const [arquivos, setArquivos] = useState<Arquivo[]>([]);
  const [erro, setErro] = useState('');
  const [novo, setNovo] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [salvando, setSalvando] = useState('');

  const recarregar = async () => {
    try {
      const r = await carregarDetalhe(d.id);
      setComentarios(r.comentarios);
      setArquivos(r.arquivos);
      onAlterado({ comentarios: r.comentarios.map((c) => ({ id: c.id, created_at: c.created_at, text_body: c.body.replace(/<[^>]+>/g, ' '), autor: c.autor })) });
    } catch (e) { setErro((e as Error).message); }
  };
  useEffect(() => { setComentarios(null); setErro(''); void recarregar(); }, [d.id]);

  const statusLabels = meta.colunas['color_mm5p5n76']?.labels ?? [];
  const nomes = useMemo(() => new Map(meta.usuarios.map((u) => [u.id, u])), [meta.usuarios]);

  const salvar = async (o: string, fn: () => Promise<void>) => {
    setSalvando(o); setErro('');
    try { await fn(); } catch (e) { setErro((e as Error).message); } finally { setSalvando(''); }
  };

  const secoes = SECOES.map((s) => ({
    ...s,
    campos: s.cols.map((id) => ({ id, col: meta.colunas[id], c: d.campos[id] })).filter((x) => x.col && x.c && x.c.text.trim() && x.c.type !== 'file'),
  })).filter((s) => s.campos.length);

  const resumo = d.campos['long_text_mm8gme0q']?.text?.trim();
  const url = conta ? `https://${conta}.monday.com/boards/${boardId}/pulses/${d.id}` : '';

  return (
    <div className="anim-aparecer fixed inset-0 z-40 flex justify-end bg-black/30 backdrop-blur-[2px]" onClick={onFechar}>
      <aside className="anim-deslizar flex h-full w-full max-w-[720px] flex-col bg-background shadow-2xl dark:ring-1 dark:ring-white/10" onClick={(e) => e.stopPropagation()}>
        <header className="border-b border-border/70 bg-card px-5 py-4">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <div className="text-xs text-muted-foreground">{d.area || 'Sem área'}{d.tipo ? ` · ${d.tipo}` : ''}{d.historico ? ' · Histórico' : ''}</div>
              <h2 className="mt-0.5 text-lg font-semibold leading-snug">{d.colaborador ? `${d.colaborador} · ` : ''}{d.nome}</h2>
              {d.projeto && <div className="mt-1 truncate text-sm text-muted-foreground" title={d.projeto}>{d.projeto}</div>}
            </div>
            {url && <a href={url} target="_blank" rel="noreferrer" title="Abrir no monday" className="rounded-md p-1.5 text-muted-foreground hover:bg-muted"><ExternalLink className="h-4 w-4" /></a>}
            <button onClick={onFechar} className="rounded-md p-1.5 text-muted-foreground hover:bg-muted"><X className="h-4 w-4" /></button>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <label className="text-xs text-muted-foreground">Status
              <select
                value={d.status}
                disabled={!!salvando}
                onChange={(e) => { const v = e.target.value; void salvar('status', async () => { await mudarStatus(boardId, d.id, v); onAlterado({ status: v }); }); }}
                className="mt-1 block w-full rounded-xl bg-muted px-2.5 py-2 text-sm text-foreground outline-none"
              >
                {!d.status && <option value="">Sem status</option>}
                {statusLabels.map((l) => <option key={l}>{l}</option>)}
              </select>
            </label>
            <div className="text-xs text-muted-foreground">Responsável pelo atendimento
              <div className="mt-1 flex min-h-[36px] flex-wrap items-center gap-1 rounded-xl bg-muted px-1.5 py-1">
                {d.responsaveis.map((id) => (
                  <span key={id} className="inline-flex items-center gap-1 rounded-full bg-card py-0.5 pl-0.5 pr-1.5 text-xs text-foreground">
                    <Avatar nome={nomes.get(id)?.name ?? id} foto={nomes.get(id)?.photo} size={18} />{nomes.get(id)?.name ?? id}
                    <button disabled={!!salvando} onClick={() => { const ids = d.responsaveis.filter((x) => x !== id); void salvar('resp', async () => { await mudarResponsaveis(boardId, d.id, ids); onAlterado({ responsaveis: ids }); }); }}><X className="h-3 w-3" /></button>
                  </span>
                ))}
                <select
                  value=""
                  disabled={!!salvando}
                  onChange={(e) => { const ids = [...d.responsaveis, e.target.value]; void salvar('resp', async () => { await mudarResponsaveis(boardId, d.id, ids); onAlterado({ responsaveis: ids }); }); }}
                  className="min-w-[90px] flex-1 bg-transparent text-xs text-muted-foreground outline-none"
                >
                  <option value="">+ adicionar</option>
                  {meta.usuarios.filter((u) => !d.responsaveis.includes(u.id)).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                </select>
              </div>
            </div>
          </div>
          {salvando && <div className="mt-2 text-xs text-muted-foreground">Salvando...</div>}
          {erro && <div className="mt-2 rounded-lg bg-danger/10 px-2 py-1 text-xs text-danger">{erro}</div>}
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {resumo && (
            <Card className="bg-accent p-4 dark:ring-primary/20">
              <div className="mb-1 flex items-center gap-1.5 text-xs font-medium text-primary"><Sparkles className="h-3.5 w-3.5" /> Resumo da demanda (IA)</div>
              <div className="whitespace-pre-wrap text-sm">{resumo}</div>
            </Card>
          )}

          <section>
            <div className="mb-2 flex items-center gap-2 px-1 font-mono text-[11px] uppercase tracking-wider text-muted-foreground"><MessageSquare className="h-4 w-4" /> Comentários {comentarios ? `(${comentarios.length})` : ''}</div>
            <div className="flex gap-2">
              <textarea value={novo} onChange={(e) => setNovo(e.target.value)} rows={2} placeholder="Escrever um comentário" className="flex-1 resize-y rounded-xl bg-card px-3 py-2 text-sm shadow-sm outline-none focus:ring-2 focus:ring-primary/40 dark:ring-1 dark:ring-white/[0.06]" />
              <button
                disabled={!novo.trim() || enviando}
                onClick={async () => { setEnviando(true); setErro(''); try { await comentar(d.id, paraHtml(novo)); setNovo(''); await recarregar(); } catch (e) { setErro((e as Error).message); } finally { setEnviando(false); } }}
                className="inline-flex items-center gap-1 self-end rounded-md bg-foreground px-3.5 py-2 text-sm font-medium text-background disabled:opacity-50"
              ><Send className="h-3.5 w-3.5" />{enviando ? '...' : 'Enviar'}</button>
            </div>
            <div className="mt-3 space-y-2">
              {comentarios === null && <div className="text-sm text-muted-foreground">Carregando comentários...</div>}
              {comentarios?.length === 0 && <div className="text-sm text-muted-foreground">Nenhum comentário ainda.</div>}
              {comentarios?.map((c) => (
                <Bloco key={c.id} c={c} onResponder={async (t) => { await comentar(d.id, paraHtml(t), c.id); await recarregar(); }} />
              ))}
            </div>
          </section>

          {secoes.map((s) => (
            <section key={s.titulo}>
              <div className="mb-2 px-1 font-mono text-[11px] uppercase tracking-wider text-muted-foreground">{s.titulo}</div>
              <Card className="divide-y divide-border">
                {s.campos.map(({ id, col, c }) => (
                  <div key={id} className={cx('grid gap-1 px-4 py-2.5 text-sm', c!.type === 'long_text' ? 'grid-cols-1' : 'grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3')}>
                    <div className="text-muted-foreground">{col!.title}</div>
                    <div className="break-words">{id === 'color_mm5p5n76' ? <StatusPill status={c!.text} /> : <Valor tipo={c!.type} text={c!.text} value={c!.value} />}</div>
                  </div>
                ))}
              </Card>
            </section>
          ))}

          {arquivos.length > 0 && (
            <section>
              <div className="mb-2 flex items-center gap-1.5 px-1 font-mono text-[11px] uppercase tracking-wider text-muted-foreground"><Paperclip className="h-4 w-4" /> Arquivos</div>
              <Card className="divide-y divide-border">
                {arquivos.map((a) => (
                  <a key={a.id} href={a.url} target="_blank" rel="noreferrer" className="block truncate px-4 py-2.5 text-sm text-primary hover:bg-muted">{a.name}</a>
                ))}
              </Card>
            </section>
          )}
        </div>
      </aside>
    </div>
  );
}
