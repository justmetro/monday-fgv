import { Fragment, type RefObject, useMemo, useRef, useState } from 'react';
import { Copy, Download } from 'lucide-react';
import { cn } from '@lib/utils';
import type { Avanco } from '@generated/server/base-dados';
import { type Projeto, codigoDe, toDate, fmtBRL, fmtPct } from '@generated/lib/format';
import { parDe } from '@generated/lib/finance';
import { elegivelResAcumulado } from '@generated/lib/resAcumulado';
import { cancelado } from '@generated/lib/filtros';
import { useAlocacao } from '@generated/hooks/useAlocacao';
import { type AlocDados, type Temp, PAUSADA, SEM_TEMP, TEMP_ORDEM, tempCalculada } from '@generated/lib/alocacao';
import { Panel, EmptyState, InfoDica } from '@generated/components/ui-bits';

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const FORA = ['Finalizado (Plan + SGI)', 'Despriorizado', 'Sem planejamento [ANTIGOS]'];

const REGRA_RESULTADO = 'Projetos com Conclusão do Planejamento no mês escolhido, com a mesma regra da base Res. Acumulado (sem Novo Cadastro, Pausado, Despriorizado, Sem planejamento e planejamentos antigos). Valores das colunas de orçado, planejado e saldo do 02.01.';
const REGRA_ANDAMENTO = 'Projetos da esteira ainda não finalizados (sem Despriorizado e Sem planejamento). % = subitens Concluídos ÷ subitens do projeto (Despriorizados fora). Pendente = subitens que não estão Concluídos, na ordem do quadro. Contrato: Assinado pela temperatura (Status Prospecção ou data de assinatura) ou faixa de temperatura de pactuação, com o ajuste manual da Alocação quando houver.';

const mesAnterior = () => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
const rotuloMes = (m: string) => { const [a, n] = m.split('-').map(Number); return `${MESES[n - 1]} ${a}`; };
const titulo = (p: Projeto) => { const c = codigoDe(p); return c && !p.name.startsWith(c) ? `${c} ${p.name}` : p.name; };
const pct1 = (a: Avanco | undefined) => (a && a.total ? Math.round((a.concluidos / a.total) * 1000) / 10 : null);

function tempDe(p: Projeto, dados: AlocDados | null): Temp {
  const aj = dados?.ajustes.find((a) => a.data.tipo === 'temperatura' && a.data.alvoId === p.id);
  return aj && (TEMP_ORDEM as string[]).includes(aj.data.valor) ? (aj.data.valor as Temp) : tempCalculada(p);
}
const contratoTxt = (t: Temp) => (t === 'Assinado' ? 'Contrato assinado' : t === PAUSADA ? 'Negociação pausada' : t === SEM_TEMP ? 'Em pactuação (sem temperatura)' : t === 'Reforço imediato' || t === 'Mudança de gestão' ? `Em pactuação (${t})` : `Em pactuação: ${t}`);

/** Export cards use fixed colors so the PNG looks the same in light and dark mode. */
const CARD = 'rounded-[10px] border border-[#D1D5DB] bg-white p-4 text-[#1F2937]';

async function baixarPng(el: HTMLElement, nome: string) {
  const { toPng } = await import('html-to-image');
  const url = await toPng(el, { pixelRatio: 2, backgroundColor: '#ffffff', cacheBust: true, skipFonts: true });
  const a = document.createElement('a');
  a.href = url;
  a.download = `${nome.replace(/[^\p{L}\d \-_.]/gu, '').trim().slice(0, 80) || 'projeto'}.png`;
  a.click();
}

function Acoes({ alvo, nome, texto }: { alvo: RefObject<HTMLElement | null>; nome: string; texto: () => string }) {
  const [msg, setMsg] = useState<string | null>(null);
  const aviso = (m: string) => { setMsg(m); setTimeout(() => setMsg(null), 1800); };
  const btn = 'inline-flex h-11 items-center gap-1.5 rounded-[var(--radius-md)] border border-input px-2.5 text-[13px] text-foreground hover:bg-[hsl(var(--surface-3))] md:h-8';
  return (
    <span className="inline-flex items-center gap-2">
      {msg && <span className="text-xs text-muted-foreground">{msg}</span>}
      <button type="button" className={btn} onClick={async () => { try { await navigator.clipboard.writeText(texto()); aviso('Texto copiado'); } catch { aviso('Não foi possível copiar'); } }}>
        <Copy className="size-4" aria-hidden /> Copiar texto
      </button>
      <button type="button" className={btn} onClick={async () => { if (!alvo.current) return; try { await baixarPng(alvo.current, nome); } catch (e) { console.error(e); aviso('Falha ao gerar a imagem'); } }}>
        <Download className="size-4" aria-hidden /> Baixar imagem
      </button>
    </span>
  );
}

function Selecao({ id, sel, alternar }: { id: string; sel: Set<string>; alternar: (id: string) => void }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-2 text-xs text-muted-foreground md:min-h-0">
      <input type="checkbox" checked={sel.has(id)} onChange={() => alternar(id)} className="size-4 accent-[hsl(var(--primary))]" />
      Incluir
    </label>
  );
}

function useSelecao(ids: string[]) {
  const [fora, setFora] = useState<Set<string>>(new Set());
  const sel = useMemo(() => new Set(ids.filter((i) => !fora.has(i))), [ids, fora]);
  const alternar = (id: string) => setFora((f) => { const n = new Set(f); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  return { sel, alternar, todos: () => setFora(new Set()), nenhum: () => setFora(new Set(ids)) };
}

// ---------- Slide 8: resultado dos projetos do período ----------
function CardResultado({ p }: { p: Projeto }) {
  const eq = parDe(p, 'equipe');
  const ins = parDe(p, 'insumos');
  const tot = parDe(p, 'total');
  const linhas: [string, string][] = [
    ['Total Orçado', fmtBRL(p.oradoTotal)],
    ['Planejado Equipe', fmtBRL(p.equipePlan)],
    ['Planejamento Insumos (sem equipe)', fmtBRL(p.planejadoInsumos)],
    ['Saldo (Plan vs Orç)', tot.saldo !== null ? fmtBRL(tot.saldo) : tot.saldoRaw ?? '—'],
    ['Margem Equipe (Plan vs Orç)', eq.pct !== null ? fmtPct(eq.pct) : eq.pctRaw ?? '—'],
    ['Margem Insumos Totais (Plan vs Orç)', ins.pct !== null ? fmtPct(ins.pct) : ins.pctRaw ?? '—'],
  ];
  return (
    <div className={CARD}>
      <p className="text-[14px] font-semibold leading-5">{titulo(p)}</p>
      <dl className="mt-3 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-[13px]">
        {linhas.map(([k, v]) => (<Fragment key={k}><dt className="text-[#4B5563]">{k}</dt><dd className={cn('tnum text-right font-medium', v.startsWith('-') && 'text-[#A8382C]')}>{v}</dd></Fragment>))}
      </dl>
    </div>
  );
}

const textoResultado = (p: Projeto) => {
  const eq = parDe(p, 'equipe'); const ins = parDe(p, 'insumos'); const tot = parDe(p, 'total');
  return [titulo(p),
    `Total Orçado | ${fmtBRL(p.oradoTotal)}`,
    `Planejado Equipe | ${fmtBRL(p.equipePlan)}`,
    `Planejamento Insumos (sem equipe) | ${fmtBRL(p.planejadoInsumos)}`,
    `Saldo (Plan vs Orç) | ${tot.saldo !== null ? fmtBRL(tot.saldo) : tot.saldoRaw ?? '—'}`,
    `Margem Equipe (Plan vs Orç) | ${eq.pct !== null ? fmtPct(eq.pct) : eq.pctRaw ?? '—'}`,
    `Margem Insumos Totais (Plan vs Orç) | ${ins.pct !== null ? fmtPct(ins.pct) : ins.pctRaw ?? '—'}`].join('\n');
};

// ---------- Slide 9: projetos com planejamento em andamento ----------
interface LinhaAnd { p: Projeto; temp: Temp; a: Avanco | undefined; pct: number | null }

function CardAndamento({ l, carregando }: { l: LinhaAnd; carregando: boolean }) {
  const pend = l.a?.pendentes ?? [];
  return (
    <div className={CARD}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-[14px] font-semibold leading-5">{titulo(l.p)}</p>
        <span className="tnum shrink-0 text-[15px] font-semibold text-[#2F4A6D]">{l.pct !== null ? fmtPct(l.pct) : carregando ? '…' : '—'}</span>
      </div>
      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#E5E7EB]">
        <div className="h-full rounded-full bg-[#2F4A6D]" style={{ width: `${l.pct ?? 0}%` }} />
      </div>
      <p className="mt-2 text-[12px] text-[#4B5563]">{contratoTxt(l.temp)}{l.a?.total ? ` · ${l.a.concluidos} de ${l.a.total} subitens concluídos` : ''}</p>
      <p className="mt-2 text-[13px] leading-5">
        <span className="font-semibold">Pendente: </span>
        {carregando ? 'carregando…' : pend.length ? `${pend.join(', ')}.` : l.a?.total ? 'nada pendente.' : 'sem subitens no 02.01.'}
      </p>
    </div>
  );
}

const textoAndamento = (l: LinhaAnd) =>
  `${titulo(l.p)} | ${l.pct !== null ? fmtPct(l.pct) : '—'}\n${contratoTxt(l.temp)}\nPendente: ${(l.a?.pendentes ?? []).join(', ') || '—'}.`;

function Grupo({ titulo: t, linhas, sel, alternar, carregando, nomeArquivo }: { titulo: string; linhas: LinhaAnd[]; sel: Set<string>; alternar: (id: string) => void; carregando: boolean; nomeArquivo: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const escolhidas = linhas.filter((l) => sel.has(l.p.id));
  if (!linhas.length) return null;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t} <span className="tnum font-normal">({escolhidas.length}/{linhas.length})</span></h3>
        <Acoes alvo={ref} nome={nomeArquivo} texto={() => escolhidas.map(textoAndamento).join('\n\n')} />
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {linhas.map((l) => (
          <div key={l.p.id} className={cn('flex flex-col gap-1', !sel.has(l.p.id) && 'opacity-50')}>
            <Selecao id={l.p.id} sel={sel} alternar={alternar} />
            <CardAndamento l={l} carregando={carregando} />
          </div>
        ))}
      </div>
      {/* Off-screen frame with only the selected cards: this is what "Baixar imagem" captures. */}
      <div aria-hidden className="pointer-events-none fixed left-[-10000px] top-0">
        <div ref={ref} className="flex w-[1100px] flex-col gap-3 bg-white p-5">
          <p className="text-[13px] font-semibold uppercase tracking-wide text-[#2F4A6D]">{t}</p>
          <div className="grid grid-cols-2 gap-3">{escolhidas.map((l) => <CardAndamento key={l.p.id} l={l} carregando={false} />)}</div>
        </div>
      </div>
    </div>
  );
}

export function ResumoRelatorio({ esteira, concluidos, avanco }: { esteira: Projeto[]; concluidos: Projeto[]; avanco: Record<string, Avanco> | null }) {
  const [mes, setMes] = useState(mesAnterior);
  const { dados } = useAlocacao(true);
  const carregando = avanco === null;

  const doMes = useMemo(() => {
    const [a, m] = mes.split('-').map(Number);
    return concluidos
      .filter((p) => { const d = toDate(p.conclusoDoPlanejamento); return !!d && d.getFullYear() === a && d.getMonth() + 1 === m && elegivelResAcumulado(p) && !cancelado(p); })
      .sort((x, y) => titulo(x).localeCompare(titulo(y), 'pt-BR'));
  }, [concluidos, mes]);

  const andamento = useMemo<LinhaAnd[]>(() => esteira
    .filter((p) => !FORA.includes(p.statusPlanejamento ?? '') && !cancelado(p))
    .map((p) => { const a = avanco?.[String(p.id)]; return { p, temp: tempDe(p, dados), a, pct: pct1(a) }; })
    .sort((x, y) => (y.pct ?? -1) - (x.pct ?? -1) || titulo(x.p).localeCompare(titulo(y.p), 'pt-BR')), [esteira, avanco, dados]);

  const pausado = (l: LinhaAnd) => l.p.statusPlanejamento === 'Pausado' || l.temp === PAUSADA;
  const assinados = andamento.filter((l) => !pausado(l) && l.temp === 'Assinado');
  const pactuacao = andamento
    .filter((l) => !pausado(l) && l.temp !== 'Assinado')
    .sort((x, y) => TEMP_ORDEM.indexOf(x.temp) - TEMP_ORDEM.indexOf(y.temp) || (y.pct ?? -1) - (x.pct ?? -1));
  const pausados = andamento.filter(pausado);

  const selRes = useSelecao(useMemo(() => doMes.map((p) => p.id), [doMes]));
  const selAnd = useSelecao(useMemo(() => andamento.map((l) => l.p.id), [andamento]));
  const refRes = useRef<HTMLDivElement>(null);
  const escolhidosRes = doMes.filter((p) => selRes.sel.has(p.id));
  const link = 'text-xs text-primary hover:underline';

  return (
    <div className="flex flex-col gap-4">
      <Panel title={`Resultado dos projetos do período · ${rotuloMes(mes)}`} aside={
        <span className="flex flex-wrap items-center gap-2">
          <InfoDica texto={REGRA_RESULTADO} />
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground">Mês
            <input type="month" value={mes} onChange={(e) => e.target.value && setMes(e.target.value)}
              className="h-11 rounded-[var(--radius-md)] border border-input bg-[hsl(var(--surface-2))] px-2 text-[13px] text-foreground md:h-8" />
          </label>
          <Acoes alvo={refRes} nome={`resultado ${rotuloMes(mes)}`} texto={() => [`Detalhamento por projeto - ${escolhidosRes.length} ${escolhidosRes.length === 1 ? 'projeto' : 'projetos'} no período`, ...escolhidosRes.map(textoResultado)].join('\n\n')} />
        </span>}>
        <div className="flex flex-col gap-3 p-4">
          {doMes.length ? (
            <>
              <p className="text-xs text-muted-foreground">
                {escolhidosRes.length} de {doMes.length} selecionados · <button type="button" className={link} onClick={selRes.todos}>todos</button> · <button type="button" className={link} onClick={selRes.nenhum}>nenhum</button>
              </p>
              <div className="grid gap-3 md:grid-cols-2">
                {doMes.map((p) => (
                  <div key={p.id} className={cn('flex flex-col gap-1', !selRes.sel.has(p.id) && 'opacity-50')}>
                    <Selecao id={p.id} sel={selRes.sel} alternar={selRes.alternar} />
                    <CardResultado p={p} />
                  </div>
                ))}
              </div>
            </>
          ) : <EmptyState title="Nenhum projeto concluído no mês" hint="Escolha outro mês ou confira a Conclusão do Planejamento no 02.01." />}
        </div>
        <div aria-hidden className="pointer-events-none fixed left-[-10000px] top-0">
          <div ref={refRes} className="flex w-[1100px] flex-col gap-3 bg-white p-5">
            <p className="text-[13px] font-semibold uppercase tracking-wide text-[#2F4A6D]">Detalhamento por projeto · {escolhidosRes.length} {escolhidosRes.length === 1 ? 'projeto' : 'projetos'} no período</p>
            <div className="grid grid-cols-2 gap-3">{escolhidosRes.map((p) => <CardResultado key={p.id} p={p} />)}</div>
          </div>
        </div>
      </Panel>

      <Panel title="Projetos com planejamento em andamento" aside={
        <span className="flex items-center gap-2 text-xs text-muted-foreground">
          <InfoDica texto={REGRA_ANDAMENTO} />
          {selAnd.sel.size} de {andamento.length} selecionados · <button type="button" className={link} onClick={selAnd.todos}>todos</button> · <button type="button" className={link} onClick={selAnd.nenhum}>nenhum</button>
        </span>}>
        <div className="flex flex-col gap-5 p-4">
          {andamento.length ? (
            <>
              <Grupo titulo="Projetos assinados em planejamento" linhas={assinados} sel={selAnd.sel} alternar={selAnd.alternar} carregando={carregando} nomeArquivo="assinados em planejamento" />
              <Grupo titulo="Projetos em pactuação em planejamento" linhas={pactuacao} sel={selAnd.sel} alternar={selAnd.alternar} carregando={carregando} nomeArquivo="em pactuacao em planejamento" />
              <Grupo titulo="Projetos pausados no planejamento" linhas={pausados} sel={selAnd.sel} alternar={selAnd.alternar} carregando={carregando} nomeArquivo="pausados no planejamento" />
            </>
          ) : <EmptyState title="Nenhum projeto em andamento" hint="Ajuste os filtros do topo para ver os projetos da esteira." />}
        </div>
      </Panel>
    </div>
  );
}
