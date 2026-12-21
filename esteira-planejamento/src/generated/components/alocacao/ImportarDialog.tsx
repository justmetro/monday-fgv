import { useMemo, useState, type ClipboardEvent } from 'react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@components/ui/dialog';
import { Checkbox } from '@components/ui/checkbox';
import { Spinner } from '@components/ui/spinner';
import { cn } from '@lib/utils';
import { codigoDe } from '@generated/lib/format';
import { TEMPS, TEMP_COR, tempCalculada, type Temp } from '@generated/lib/alocacao';
import { lerImagensPrioridades } from '@generated/lib/importarImagem';
import { criarProjeto, updateProjeto, type Changes } from '@generated/server/projetos';
import type { Projeto } from '@generated/lib/format';
import { TriangleAlert } from 'lucide-react';
import { doMesmoOrgao, lerPdfPrioridades, melhorCorrespondencia, mesmoProjeto, vincularLinhas, type FontePdf, type LinhaPdf } from '@generated/lib/importar';
import { STATUS_POR_TEMP } from '@generated/lib/status';
import { abrangenciaPadrao, ufDoNome } from '@generated/components/alocacao/CadastrarProjetoDialog';
import { BuscaCombo, Chip } from '@generated/components/alocacao/bits';
import { btnNeutro, tabelaCls, theadCls, thCls, trCls } from '@generated/components/alocacao/cards';
import type { AlocCtx } from '@generated/components/alocacao/ctx';

interface Linha { key: string; nome: string; etapa: string; responsavel: string; fonte: FontePdf; cor: string; pagina: number; projetoId: string | null; aviso: string | null; temp: Temp | ''; incluir: boolean;
  /** Stages of the same project in "Demandas da semana" / "Status demandas". */
  demandas: string[];
  /** Create it in the 02.01 on confirm (only without a linked project); empty code = CODSGI. */
  criar: boolean; codigo: string;
  /** Not in the 02.01, but similar to these projects (same agency or cancelled). */
  parecidos: string[] }

const FONTE_LABEL: Record<FontePdf, string> = { negociacoes: 'Status Negociações', prospeccoes: 'Lista de Prospecções', demandas: 'Demandas' };
const RE_CODIGO = /^\d{4}\/\d{3}$/;

/** Color sample of the PDF row (SVG fill — the color is data read from the file). */
const Amostra = ({ cor }: { cor: string }) => (
  <svg width="18" height="18" viewBox="0 0 18 18" aria-label={`Cor da linha ${cor}`} className="shrink-0">
    <title>{cor}</title>
    <rect x="0.5" y="0.5" width="17" height="17" rx="3" fill={cor} stroke="hsl(var(--border))" />
  </svg>
);

const NOVO: Partial<Record<Temp, string>> = { '30 a 45 dias': 'Temp. 30 a 45 dias', '45 a 60 dias': 'Temp. 45 a 60 dias' };
const sem = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();

/**
 * What the import writes on the 02.01 (only columns that drive the calculated temperature):
 * "Contrato assinado" → Status Prospecção Assinada; 30 a 45 / 45 a 60 on a project still in a "Temp." band or "Pausado"
 * → matching "Temp." label (and Prospecção Pausado → Em negociação); 15 a 30 on a "Temp." project → Em andamento.
 * Any other Status Planejamento (Em andamento etc.) is kept.
 */
function mudancas0201(p: Projeto, temp: Temp): Changes {
  const prosp = (p.statusProspeco ?? []).map(sem);
  const c: Changes = {};
  if (temp === 'Assinado') {
    if (!prosp.some((x) => x.startsWith('assinad'))) c.statusProspeco = ['Assinada'];
    return c;
  }
  const sp = p.statusPlanejamento ?? '';
  // 15 a 30 enters planning: a project still in a "Temp." band goes to Em andamento (other statuses are kept).
  if (temp === '15 a 30 dias') {
    if (Object.values(NOVO).includes(sp)) c.statusPlanejamento = 'Em andamento';
    return c;
  }
  const rotulo = NOVO[temp];
  if (!rotulo) return c;
  if ([...Object.values(NOVO), 'Pausado'].includes(sp) && sp !== rotulo) c.statusPlanejamento = rotulo;
  if (prosp.includes('pausado')) c.statusProspeco = ['Em negociação'];
  return c;
}

/** Import of the weekly PDF or slide images: temperature from the row background color → review screen → apply on confirm. */
export function ImportarDialog({ ctx, open, onOpenChange }: { ctx: AlocCtx; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { modelo, api } = ctx;
  const [lendo, setLendo] = useState(false);
  const [aplicando, setAplicando] = useState(false);
  const [linhas, setLinhas] = useState<Linha[] | null>(null);
  const [progresso, setProgresso] = useState('');
  const [no0201, setNo0201] = useState(true);
  const porId = useMemo(() => new Map(modelo.todos.map((d) => [d.p.id, d])), [modelo.todos]);
  const opcoesProjeto = useMemo(() => modelo.todos.map((d) => ({ id: d.p.id, label: d.p.name, sub: codigoDe(d.p) ?? undefined })), [modelo.todos]);

  const ler = async (arquivos: File[]) => {
    const pdf = arquivos.find((f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name));
    const imagens = arquivos.filter((f) => f.type.startsWith('image/'));
    if (!pdf && !imagens.length) { toast.error('Envie o PDF ou as imagens (PNG/JPG) dos slides.'); return; }
    setLendo(true);
    try {
      let lidas: LinhaPdf[];
      if (pdf) {
        setProgresso('Lendo cores e tabelas do PDF…');
        lidas = await lerPdfPrioridades(pdf);
      } else {
        setProgresso(`Lendo ${imagens.length} imagem(ns)… (a primeira leitura baixa o leitor de texto)`);
        const r = await lerImagensPrioridades(imagens, (feitas, total) => setProgresso(`Lendo imagem ${Math.min(feitas + 1, total)} de ${total}…`));
        lidas = r.linhas;
        for (const a of r.avisos) toast.warning(a);
      }
      if (!lidas.length) {
        toast.error(pdf ? 'Nenhuma tabela encontrada no PDF' : 'Nenhuma tabela encontrada nas imagens', { description: 'Esperado: slides “STATUS NEGOCIAÇÕES” (no PDF, também “DEMANDAS” e “LISTA DE PROSPECÇÕES”).' });
        return;
      }
      // Linked separately: a project in both lists keeps the Status Negociações temperature.
      const neg = lidas.filter((l) => l.fonte === 'negociacoes');
      const pros = lidas.filter((l) => l.fonte === 'prospeccoes');
      const vNeg = vincularLinhas(neg.map((l) => l.nome), modelo.todos);
      const vPros = vincularLinhas(pros.map((l) => l.nome), modelo.todos);
      // "Demandas" slides: a project already listed only gets the stage; the others become one line per project.
      const dem = lidas.filter((l) => l.fonte === 'demandas').map((l) => ({ l, projetoId: melhorCorrespondencia(l.nome, modelo.todos)?.d.p.id ?? null }));
      const idsNeg = new Set(vNeg.map((v) => v.projetoId).filter(Boolean));
      const montar = (l: LinhaPdf, v: { projetoId: string | null; aviso: string | null } | undefined, i: number): Linha => {
        const repetido = l.fonte === 'prospeccoes' && !!v?.projetoId && idsNeg.has(v.projetoId);
        const aviso = [l.aviso, v?.aviso, repetido ? 'Projeto também em Status Negociações: vale a temperatura de lá.' : null].filter(Boolean).join(' ') || null;
        return {
          key: `${l.fonte}-${l.pagina}-${i}`, nome: l.nome, etapa: l.etapa, responsavel: l.responsavel, cor: l.cor, pagina: l.pagina, fonte: l.fonte,
          projetoId: v?.projetoId ?? null, aviso, temp: l.temp ?? '', incluir: !!l.temp && !repetido,
          demandas: [], criar: false, codigo: '', parecidos: [],
        };
      };
      const todas = [...neg.map((l, i) => montar(l, vNeg[i], i)), ...pros.map((l, i) => montar(l, vPros[i], i))];
      dem.forEach(({ l, projetoId }, i) => {
        const alvo = todas.find((t) => (projetoId ? t.projetoId === projetoId : !t.projetoId && mesmoProjeto(t.nome, l.nome)));
        if (!alvo) { todas.push(montar(l, { projetoId, aviso: null }, i)); return; }
        alvo.demandas.push(`${mesmoProjeto(alvo.nome, l.nome) ? '' : `${l.nome}: `}${l.etapa}`);
        if (l.temp === 'Assinado' && !alvo.temp) { alvo.temp = l.temp; alvo.incluir = true; }
      });
      const cancelados = ctx.base.filter((p) => !porId.has(p.id));
      for (const t of todas) {
        if (t.projetoId) continue;
        const cancelado = melhorCorrespondencia(t.nome, cancelados.map((p) => ({ p }) as (typeof modelo.todos)[number]))?.d.p.name;
        t.parecidos = [...new Set([...(cancelado ? [`${cancelado} (cancelado)`] : []), ...doMesmoOrgao(t.nome, modelo.todos.map((d) => d.p))])];
      }
      setLinhas(todas);
    } catch (e) {
      console.error('Erro ao ler o arquivo', e);
      toast.error(pdf ? 'Não foi possível ler o PDF' : 'Não foi possível ler as imagens', { description: 'Confira se são os slides semanais de prioridades de Negócios.' });
    } finally {
      setLendo(false);
      setProgresso('');
    }
  };

  // Screenshots can be pasted straight into the dialog (Ctrl+V).
  const colar = (e: ClipboardEvent) => {
    if (linhas || lendo) return;
    const fs = [...e.clipboardData.files].filter((f) => f.type.startsWith('image/'));
    if (fs.length) { e.preventDefault(); void ler(fs); }
  };

  const set = (key: string, p: Partial<Linha>) => setLinhas((ls) => ls?.map((l) => (l.key === key ? { ...l, ...p } : l)) ?? null);
  const incluidas = (linhas ?? []).filter((l) => l.incluir && l.temp);
  const porProjeto = new Map(incluidas.filter((l) => l.projetoId).map((l) => [l.projetoId as string, l.temp as Temp]));
  /** 02.01 writes (when switched on), per project. */
  const quadro = no0201
    ? [...porProjeto.entries()].flatMap(([projetoId, temp]) => {
        const d = porId.get(projetoId);
        const c = d ? mudancas0201(d.p, temp) : {};
        return d && Object.keys(c).length ? [{ projetoId, nome: d.p.name, changes: c }] : [];
      })
    : [];
  // App revision only where the value shown after the 02.01 writes would still differ (an older revision is replaced).
  const atualizar = [...porProjeto.entries()].filter(([projetoId, temp]) => {
    const d = porId.get(projetoId);
    if (!d) return false;
    if (d.temp.ajuste) return d.temp.ajuste.data.valor !== temp;
    const c = quadro.find((q) => q.projetoId === projetoId)?.changes;
    const depois = c ? tempCalculada({ ...d.p, ...(c.statusPlanejamento ? { statusPlanejamento: c.statusPlanejamento } : {}), ...(c.statusProspeco ? { statusProspeco: c.statusProspeco } : {}) }) : d.temp.valor;
    return depois !== temp;
  }).map(([projetoId, temp]) => ({ projetoId, temp }));
  /** Why a line can't be created yet, or null. */
  const erroCriar = (l: Linha): string | null => {
    const cod = l.codigo.trim();
    if (!STATUS_POR_TEMP[l.temp]) return l.temp ? `“${l.temp}” não tem status de cadastro.` : 'Escolha a temperatura.';
    if (!ufDoNome(l.nome)) return 'UF não reconhecida: deixe nos pendentes e cadastre por lá.';
    if (cod && !RE_CODIGO.test(cod)) return 'Código no formato 2026/082, ou deixe vazio para CODSGI.';
    if (cod && ctx.base.some((p) => codigoDe(p) === cod || p.name.includes(cod))) return `O código ${cod} já está no 02.01.`;
    if (cod && linhas?.some((o) => o !== l && !o.projetoId && o.criar && o.codigo.trim() === cod)) return 'Código repetido em outra linha.';
    return null;
  };
  const semProjeto = (linhas ?? []).filter((l) => !l.projetoId);
  const criar = semProjeto.filter((l) => l.incluir && l.criar);
  const criarComErro = criar.some((l) => erroCriar(l));
  const podeCriar = semProjeto.filter((l) => l.temp && !l.criar && !l.parecidos.length && !erroCriar(l));
  const paraPendente = (l: Linha) => ({ nomeRelatorio: l.nome.slice(0, 400), etapa: l.etapa.slice(0, 200), temp: l.temp });
  const pendentes = incluidas.filter((l) => !l.projetoId && !l.criar).map(paraPendente);
  const todasMarcadas = !!linhas?.length && linhas.every((l) => l.incluir);

  const aplicar = async () => {
    setAplicando(true);
    const falhas: string[] = [];
    for (const q of quadro) {
      try {
        const res = await updateProjeto({ data: { id: q.projetoId, changes: q.changes } });
        if (res?.item) ctx.onItem(res.item);
      } catch (e) {
        console.error('Falha ao gravar no 02.01', q.nome, e);
        falhas.push(q.nome);
      }
    }
    // New projects; a failed one goes to the pending list, so nothing from the report is lost.
    const revisoes = [...atualizar];
    const sobra = [...pendentes];
    const naoCriados: string[] = [];
    for (const l of criar) {
      const cod = l.codigo.trim() || 'CODSGI';
      const uf = ufDoNome(l.nome);
      try {
        const res = await criarProjeto({ data: { codigo: cod, nome: l.nome.trim(), linkSgi: null, valor: null, abrangencia: abrangenciaPadrao(uf, l.nome), uf, temp: l.temp } });
        if (res?.item) {
          ctx.onItem(res.item);
          if (l.temp && tempCalculada(res.item) !== l.temp) revisoes.push({ projetoId: res.item.id, temp: l.temp });
        }
      } catch (e) {
        console.error('Falha ao criar no 02.01', l.nome, e);
        naoCriados.push(l.nome);
        sobra.push(paraPendente(l));
      }
    }
    const ok = revisoes.length || sobra.length ? await api.importar(revisoes, sobra) : true;
    setAplicando(false);
    if (falhas.length) toast.error(`${falhas.length} projeto(s) não gravado(s) no 02.01`, { description: falhas.join('; ').slice(0, 400), duration: 9000 });
    if (naoCriados.length) toast.error(`${naoCriados.length} projeto(s) não criado(s) no 02.01`, { description: `Confira no quadro antes de tentar de novo: ${naoCriados.join('; ')}`.slice(0, 400), duration: 12000 });
    if (ok) {
      toast.success(`${criar.length - naoCriados.length} criado(s) e ${quadro.length - falhas.length} atualizado(s) no 02.01 · ${revisoes.length} revisão(ões) de temperatura no app`, { description: `${sobra.length} não encontrado(s) foram para os pendentes.` });
      setLinhas(null);
      onOpenChange(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !aplicando && onOpenChange(o)}>
      <DialogContent onPaste={colar} className="max-h-[92dvh] w-[calc(100vw-24px)] max-w-6xl sm:max-w-6xl overflow-y-auto rounded-[var(--radius-lg)] border-border bg-popover shadow-none">
        <DialogHeader>
          <DialogTitle className="text-base">Importar prioridades de Negócios</DialogTitle>
          <DialogDescription className="text-[13px]">
            PDF inteiro da Reunião Semanal ou imagens dos slides “STATUS NEGOCIAÇÕES” (pode enviar várias ou colar com Ctrl+V). No PDF, as páginas de Demandas também são lidas: a etapa aparece junto do projeto. Quem não está no 02.01 pode ser criado aqui mesmo. A temperatura vem da cor de fundo da linha, comparada com a legenda do rodapé; linha verde ou “CONTRATO ASSINADO” = Assinado. No PDF, a “LISTA DE PROSPECÇÕES” com etapa “PAUSADO” marca o projeto como pausado. Nada é aplicado antes da sua confirmação.
          </DialogDescription>
        </DialogHeader>

        {!linhas ? (
          <label className="flex min-h-40 cursor-pointer flex-col items-center justify-center gap-2 rounded-[var(--radius-lg)] border border-dashed border-input bg-[hsl(var(--surface-2)/0.5)] p-6 text-center text-[13px] text-muted-foreground hover:border-[hsl(var(--primary)/0.6)]">
            {lendo ? <Spinner className="size-4" /> : null}
            {lendo ? progresso : 'Clique para enviar o PDF ou as imagens dos slides (ou cole com Ctrl+V)'}
            <span className="text-[11px] text-[hsl(var(--fg-subtle))]">verde = Assinado · rosa = 15 a 30 dias · pêssego = 30 a 45 · amarelo claro = 45 a 60 · PAUSADO = Negociação pausada</span>
            <input type="file" accept="application/pdf,.pdf,image/png,image/jpeg,image/webp" multiple className="sr-only" disabled={lendo}
              onChange={(e) => { const fs = [...(e.target.files ?? [])]; e.target.value = ''; void ler(fs); }} />
          </label>
        ) : (
          <div className="flex min-w-0 flex-col gap-3">
            <p className="text-xs text-muted-foreground">
              {linhas.filter((l) => l.fonte === 'negociacoes').length} em Status Negociações
              {' ('}{(['Assinado', '15 a 30 dias', '30 a 45 dias', '45 a 60 dias'] as const).map((t) => `${linhas.filter((l) => l.fonte === 'negociacoes' && l.temp === t).length} em ${t}`).join(', ')}
              {linhas.some((l) => l.fonte === 'negociacoes' && !l.temp) ? `, ${linhas.filter((l) => l.fonte === 'negociacoes' && !l.temp).length} sem cor reconhecida` : ''}{') · '}{linhas.filter((l) => l.fonte === 'prospeccoes').length} pausado(s) na Lista de Prospecções · {linhas.filter((l) => l.fonte === 'demandas').length} só em Demandas · <span className="text-foreground">{criar.length} a criar · {quadro.length} no 02.01 · {atualizar.length} revisão(ões) no app</span> · {pendentes.length} não encontrado(s) → pendentes · {linhas.length - incluidas.length} fora
              {linhas.some((l) => l.aviso) && <span className="text-[hsl(var(--warning))]"> · {linhas.filter((l) => l.aviso).length} com possível duplicidade</span>}
            </p>
            {podeCriar.length > 0 && (
              <button type="button" className={cn(btnNeutro, 'self-start')}
                onClick={() => { const ks = new Set(podeCriar.map((l) => l.key)); setLinhas((ls) => ls?.map((l) => (ks.has(l.key) ? { ...l, criar: true, incluir: true } : l)) ?? null); }}>
                Criar na esteira os {podeCriar.length} não encontrados
              </button>
            )}
            <div className="overflow-x-auto rounded-[var(--radius-md)] border border-border">
              <table className={tabelaCls}>
                <thead className={theadCls}>
                  <tr>
                    <th scope="col" className="w-10 px-3 py-2">
                      <Checkbox checked={todasMarcadas} onCheckedChange={() => setLinhas((ls) => ls?.map((l) => ({ ...l, incluir: !todasMarcadas })) ?? null)} aria-label="Incluir todos" />
                    </th>
                    <th scope="col" className={thCls}>Cor</th><th scope="col" className={thCls}>Nome no PDF</th><th scope="col" className={thCls}>Projeto associado</th>
                    <th scope="col" className={thCls}>Temperatura</th><th scope="col" className={thCls}>Etapa</th><th scope="col" className={thCls}>Responsável</th>
                  </tr>
                </thead>
                <tbody>
                  {linhas.map((l) => {
                    const d = l.projetoId ? porId.get(l.projetoId) : undefined;
                    return (
                      <tr key={l.key} className={cn(trCls, !l.incluir && 'opacity-50')}>
                        <td className="px-3 py-2"><Checkbox checked={l.incluir} onCheckedChange={() => set(l.key, { incluir: !l.incluir })} aria-label={`Incluir ${l.nome}`} /></td>
                        <td className="px-3 py-2">{l.cor ? <Amostra cor={l.cor} /> : <span className="text-xs text-[hsl(var(--fg-subtle))]">—</span>}</td>
                        <td className="max-w-[280px] px-3 py-2 text-foreground">
                          {l.nome}
                          <span className="block text-[10px] text-[hsl(var(--fg-subtle))]">pág. {l.pagina} · {FONTE_LABEL[l.fonte]}</span>
                        </td>
                        <td className="max-w-[300px] px-3 py-2">
                          <BuscaCombo itens={opcoesProjeto} placeholder="Buscar projeto do 02.01…" onPick={(i) => set(l.key, { projetoId: i.id, criar: false })}
                            gatilho={
                              <button type="button" className="min-h-11 w-full rounded-[var(--radius-sm)] px-1 text-left text-[13px] hover:bg-[hsl(var(--surface-2))] md:min-h-0">
                                {d ? <span className="text-foreground">{d.p.name}</span> : <span className="italic text-[hsl(var(--fg-subtle))]">não encontrado · vincular…</span>}
                              </button>
                            } />
                          {l.aviso && (
                            <span className="mt-1 flex items-start gap-1 text-[11px] text-[hsl(var(--warning))]">
                              <TriangleAlert className="mt-px size-3 shrink-0" aria-hidden="true" />{l.aviso}
                            </span>
                          )}
                          {d && <button type="button" onClick={() => set(l.key, { projetoId: null })} className="h-11 text-[11px] text-muted-foreground underline underline-offset-2 hover:text-foreground md:h-6">desvincular</button>}
                          {!d && (
                            <div className="mt-1 flex flex-col gap-1 text-[11px]">
                              <label className="flex min-h-11 items-center gap-1.5 text-foreground md:min-h-0">
                                <Checkbox checked={l.criar} onCheckedChange={(v) => set(l.key, v === true ? { criar: true, incluir: true } : { criar: false, incluir: l.incluir && !!l.temp })} aria-label={`Criar ${l.nome} na esteira`} />
                                Criar na esteira
                              </label>
                              {l.criar && (
                                <input value={l.codigo} onChange={(e) => set(l.key, { codigo: e.target.value })} placeholder="Código SGI (vazio = CODSGI)" aria-label={`Código SGI de ${l.nome}`}
                                  className="h-11 w-48 rounded-[var(--radius-sm)] border border-input bg-background px-2 text-xs text-foreground md:h-7" />
                              )}
                              {l.criar && l.incluir && erroCriar(l) && <span className="text-[hsl(var(--warning))]">{erroCriar(l)}</span>}
                              {l.parecidos.length > 0 && (
                                <span className="text-[hsl(var(--warning))]" title={l.parecidos.join('\n')}>
                                  Confira antes de criar, já existe do mesmo órgão: {l.parecidos.slice(0, 3).join('; ')}{l.parecidos.length > 3 ? ` e mais ${l.parecidos.length - 3}` : ''}
                                </span>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2">
                          <label className="sr-only" htmlFor={`imp-t-${l.key}`}>Temperatura de {l.nome}</label>
                          <select id={`imp-t-${l.key}`} value={l.temp} onChange={(e) => { const temp = e.target.value as Temp | ''; set(l.key, { temp, ...(temp && !l.temp ? { incluir: true } : {}) }); }}
                            className="h-11 rounded-[var(--radius-sm)] border border-input bg-[hsl(var(--surface-2))] px-1.5 text-xs text-foreground md:h-7">
                            <option value="">— não detectada</option>
                            {TEMPS.map((t) => <option key={t} value={t}>{t}</option>)}
                          </select>
                          {d && <span className="mt-1 block text-[10px] text-[hsl(var(--fg-subtle))]">atual: <Chip corVar={TEMP_COR[d.temp.valor]} className="h-5">{d.temp.valor}</Chip></span>}
                        </td>
                        <td className="max-w-[200px] px-3 py-2 text-xs text-muted-foreground">{l.etapa || '—'}
                          {l.demandas.map((x) => <span key={x} className="mt-1 block text-[11px] text-[hsl(var(--fg-subtle))]">Demanda: {x}</span>)}
                        </td>
                        <td className="max-w-[160px] px-3 py-2 text-xs text-muted-foreground">{l.responsavel || '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {quadro.length > 0 && (
              <details className="rounded-[var(--radius-md)] border border-border px-3 py-2 text-xs text-muted-foreground">
                <summary className="cursor-pointer text-foreground">O que muda no 02.01 ({quadro.length})</summary>
                <ul className="mt-1.5 flex flex-col gap-1">
                  {quadro.map((q) => (
                    <li key={q.projetoId}>
                      <span className="text-foreground">{q.nome}</span>
                      {q.changes.statusPlanejamento && <> · Status Planejamento → {q.changes.statusPlanejamento}</>}
                      {q.changes.statusProspeco && <> · Status Prospecção → {q.changes.statusProspeco.join(', ')}</>}
                    </li>
                  ))}
                </ul>
              </details>
            )}
            <div className="flex flex-wrap items-center justify-end gap-2">
              <label className="mr-auto flex min-h-11 items-center gap-2 text-xs text-muted-foreground md:min-h-0">
                <Checkbox checked={no0201} onCheckedChange={(v) => setNo0201(v === true)} aria-label="Atualizar também o 02.01" />
                Atualizar também o 02.01 (Temp. 30 a 45 / 45 a 60, 15 a 30 → Em andamento e Prospecção Assinada)
              </label>
              <button type="button" onClick={() => setLinhas(null)} disabled={aplicando} className={btnNeutro}>Enviar outro arquivo</button>
              <button type="button" onClick={() => void aplicar()} disabled={aplicando || criarComErro || (!criar.length && !atualizar.length && !pendentes.length && !quadro.length)} className={btnNeutro}>
                {aplicando && <Spinner className="size-3.5" />} Confirmar ({criar.length} a criar, {quadro.length} no 02.01, {atualizar.length} revisão(ões), {pendentes.length} pendente(s))
              </button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
