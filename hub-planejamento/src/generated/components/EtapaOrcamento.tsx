import { Trash2, Plus } from 'lucide-react';
import { useHub } from '@generated/lib/estado';
import { totalOrc, totalPlan, encargo, type Orcamento, type LinhaEquipe, type LinhaInsumo } from '@generated/lib/gravar';
import { ROTULOS } from '@generated/lib/rotulos';
import { PainelQuadro } from '@generated/components/PainelQuadro';
import { Moldura, BarraGravar } from '@generated/components/Moldura';
import { Campo, Escolha, Aviso, Botao, Selo, Numero, BarraLista, ItemRecolhivel, useRecolher, moeda } from '@generated/components/ui';

const vazioNum = { qtd_orc: null, meses_orc: null, valor_orc: null, qtd_plan: null, meses_plan: null, valor_plan: null };
const n = (v: string) => (v.trim() === '' ? null : Number(v.replace(',', '.')));

/** Seis números (Qtd, Meses, Valor base) de Orç. e Plan. */
function Numeros({ l, onMudar }: { l: LinhaEquipe | LinhaInsumo; onMudar: (k: string, v: number | null) => void }) {
  const campo = (k: keyof typeof vazioNum, rotulo: string) => (
    <label className="text-[11.5px] text-muted-foreground flex flex-col gap-0.5">{rotulo}
      <Campo type="number" value={(l as any)[k] ?? ''} onChange={(e) => onMudar(k, n(e.target.value))} />
    </label>
  );
  return (
    <>
      <div className="col-span-6 grid grid-cols-3 gap-2 rounded-lg bg-muted/50 p-2">
        <div className="col-span-3 text-[12px] font-medium">Orçado (precificação)</div>
        {campo('qtd_orc', 'Qtd')}{campo('meses_orc', 'Meses')}{campo('valor_orc', 'Valor base')}
      </div>
      <div className="col-span-6 grid grid-cols-3 gap-2 rounded-lg bg-muted/50 p-2">
        <div className="col-span-3 text-[12px] font-medium">Planejado</div>
        {campo('qtd_plan', 'Qtd')}{campo('meses_plan', 'Meses')}{campo('valor_plan', 'Valor base')}
      </div>
    </>
  );
}

export function EtapaOrcamento() {
  const { run, etapa, gerar, editar, gravarQuadro } = useHub();
  const st = etapa('orcamento');
  const rcE = useRecolher();
  const rcI = useRecolher();
  if (!run) return null;
  const r = st.resultado as Orcamento | undefined;
  const temFonte = run.docs.some((d) => d.tipo === 'Orçamento' || d.tipo === 'Planejamento anterior');

  const mudar = (lista: 'equipe' | 'insumos', i: number, k: string, v: unknown) =>
    r && editar('orcamento', { ...r, [lista]: (r[lista] as any[]).map((x, j) => (j === i ? { ...x, [k]: v } : x)) });
  const remover = (lista: 'equipe' | 'insumos', i: number) => r && editar('orcamento', { ...r, [lista]: (r[lista] as any[]).filter((_, j) => j !== i) });
  const novaVaga = () => r && (rcE.alternar(r.equipe.length), editar('orcamento', { ...r, equipe: [...r.equipe, { nome: '', eixo: '', cargo: '', vinculo: 'CLT', local: '', ...vazioNum, inicio: null, fonte: 'Incluído manualmente' }] }));
  const novoInsumo = () => r && (rcI.alternar(r.insumos.length), editar('orcamento', { ...r, insumos: [...r.insumos, { nome: '', categoria: 'LOGÍSTICA INTERNA', ...vazioNum, fonte: 'Incluído manualmente' }] }));

  const ativos = <T extends { incluir?: boolean }>(xs: T[] = []) => xs.filter((x) => x.incluir !== false);
  const somaOrc = r ? [...ativos(r.equipe), ...ativos(r.insumos)].reduce((s, l) => s + totalOrc(l), 0) : 0;
  const somaPlan = r ? [...ativos(r.equipe), ...ativos(r.insumos)].reduce((s, l) => s + totalPlan(l), 0) : 0;

  return (
    <Moldura etapa="orcamento" titulo="8. Orçamento" st={st} onGerar={() => gerar('orcamento')} podeGerar={!!run.docs.length} motivo="Envie os documentos antes."
      descricao="Equipe e insumos lidos da planilha de orçamento (colunas Orç.) e do dimensionamento ou planejamento financeiro (colunas Plan.). Grava nos grupos Dimensionamento Equipe e Financeiro (Insumos); o valor base é sem encargos, o quadro aplica 2,0 para CLT e 1,25 para RPA.">
      {!r && !temFonte && <Aviso tom="info">Nenhum documento do tipo Orçamento ou Planejamento anterior nesta execução. Marque o tipo na aba Documentos para a IA saber de onde tirar os valores.</Aviso>}
      {r && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Numero rotulo="Total orçado (linhas)" valor={moeda(somaOrc)} />
            {r.checagem?.total_orcado != null && <Numero rotulo="Total orçado no documento" valor={moeda(r.checagem.total_orcado)} tom={Math.abs(somaOrc - r.checagem.total_orcado) > 1 ? 'aviso' : 'ok'} />}
            <Numero rotulo="Total planejado (linhas)" valor={moeda(somaPlan)} />
            {r.checagem?.total_planejado != null && <Numero rotulo="Total planejado no documento" valor={moeda(r.checagem.total_planejado)} tom={Math.abs(somaPlan - r.checagem.total_planejado) > 1 ? 'aviso' : 'ok'} />}
          </div>
          {!!r.checagem?.observacoes?.length && (
            <details className="rounded-xl border border-border/60"><summary className="cursor-pointer px-3 py-2 text-[13px] font-medium">Observações ({r.checagem.observacoes.length})</summary>
              <ul className="px-5 pb-3 list-disc text-[13px] space-y-1">{r.checagem.observacoes.map((o, i) => <li key={i}>{o}</li>)}</ul>
            </details>
          )}

          <BarraGravar onGravar={() => run.boardId && gravarQuadro('orcamento')} gravando={!!st.gravando} progresso={st.progressoGravacao ?? ''} erro={st.erroGravacao ?? ''} rotulo="Gravar orçamento no quadro" desabilitado={!run.boardId} />
          <PainelQuadro etapa="orcamento" />
          <div className="text-[13px] font-semibold pt-1">Equipe ({ativos(r.equipe).length})</div>
          <BarraLista total={r.equipe.length} abertos={rcE.qtd} onAbrir={() => rcE.abrirTodos(r.equipe.map((_, i) => i))} onRecolher={rcE.recolherTodos} oculto={rcE.oculto} onOcultar={rcE.alternarOculto} />
          {!rcE.oculto && r.equipe.map((l, i) => (
            <ItemRecolhivel key={i} aberto={rcE.aberto(i)} onAlternar={() => rcE.alternar(i)} inativo={l.incluir === false}
              cabecalho={<span className="text-[13px] font-medium truncate">{l.nome || 'Sem nome'}</span>}
              resumo={<>{l.cargo && <Selo>{l.cargo}</Selo>}{l.vinculo && <Selo>{l.vinculo}</Selo>}<span className="num text-[12.5px] w-32 text-right" title="Orçado / planejado, com encargos">{moeda(totalOrc(l) || totalPlan(l))}</span></>}>
              <div className="grid grid-cols-12 gap-2">
                <Campo className="col-span-5" value={l.nome} onChange={(e) => mudar('equipe', i, 'nome', e.target.value)} placeholder="Papel ou função" />
                <Escolha className="col-span-2" opcoes={ROTULOS.cargo} valor={l.cargo} onMudar={(v) => mudar('equipe', i, 'cargo', v)} vazio="Cargo" />
                <Escolha className="col-span-2" opcoes={ROTULOS.vinculo} valor={l.vinculo} onMudar={(v) => mudar('equipe', i, 'vinculo', v)} vazio="Vínculo" />
                <Escolha className="col-span-2" opcoes={ROTULOS.eixoEquipe} valor={l.eixo} onMudar={(v) => mudar('equipe', i, 'eixo', v)} vazio="Eixo" />
                <button className="col-span-1 justify-self-end text-muted-foreground hover:text-destructive" onClick={() => remover('equipe', i)} aria-label="Remover"><Trash2 className="h-4 w-4" /></button>
                <Numeros l={l} onMudar={(k, v) => mudar('equipe', i, k, v)} />
                <div className="col-span-12 flex flex-wrap items-center gap-3 text-[12px] text-muted-foreground">
                  <label className="flex items-center gap-1.5"><input type="checkbox" checked={l.incluir !== false} onChange={(e) => mudar('equipe', i, 'incluir', e.target.checked)} /> Incluir</label>
                  <Escolha opcoes={ROTULOS.local} valor={l.local} onMudar={(v) => mudar('equipe', i, 'local', v)} vazio="Local" />
                  <span>Entrada <Campo className="inline-block w-28" value={l.inicio ?? ''} placeholder="dd/mm/aaaa" onChange={(e) => mudar('equipe', i, 'inicio', e.target.value || null)} /></span>
                  <span>Encargos {encargo(l.vinculo).toLocaleString('pt-BR')}</span>
                  <span>Orç. {moeda(totalOrc(l))} · Plan. {moeda(totalPlan(l))}</span>
                  <span className="truncate">Fonte: {l.fonte}</span>
                </div>
              </div>
            </ItemRecolhivel>
          ))}
          <Botao variante="fantasma" onClick={novaVaga}><Plus className="h-4 w-4" /> Adicionar vaga</Botao>

          <div className="text-[13px] font-semibold pt-1">Insumos ({ativos(r.insumos).length})</div>
          <BarraLista total={r.insumos.length} abertos={rcI.qtd} onAbrir={() => rcI.abrirTodos(r.insumos.map((_, i) => i))} onRecolher={rcI.recolherTodos} oculto={rcI.oculto} onOcultar={rcI.alternarOculto} />
          {!rcI.oculto && r.insumos.map((l, i) => (
            <ItemRecolhivel key={i} aberto={rcI.aberto(i)} onAlternar={() => rcI.alternar(i)} inativo={l.incluir === false}
              cabecalho={<span className="text-[13px] font-medium truncate">{l.nome || 'Sem nome'}</span>}
              resumo={<><Selo>{l.categoria}</Selo><span className="num text-[12.5px] w-32 text-right">{moeda(totalOrc(l) || totalPlan(l))}</span></>}>
              <div className="grid grid-cols-12 gap-2">
                <Campo className="col-span-7" value={l.nome} onChange={(e) => mudar('insumos', i, 'nome', e.target.value)} placeholder="Insumo" />
                <Escolha className="col-span-4" opcoes={ROTULOS.insumo} valor={l.categoria} onMudar={(v) => mudar('insumos', i, 'categoria', v)} vazio="Categoria" />
                <button className="col-span-1 justify-self-end text-muted-foreground hover:text-destructive" onClick={() => remover('insumos', i)} aria-label="Remover"><Trash2 className="h-4 w-4" /></button>
                <Numeros l={l} onMudar={(k, v) => mudar('insumos', i, k, v)} />
                <div className="col-span-12 flex flex-wrap items-center gap-3 text-[12px] text-muted-foreground">
                  <label className="flex items-center gap-1.5"><input type="checkbox" checked={l.incluir !== false} onChange={(e) => mudar('insumos', i, 'incluir', e.target.checked)} /> Incluir</label>
                  <span>Orç. {moeda(totalOrc(l))} · Plan. {moeda(totalPlan(l))}</span>
                  <span className="truncate">Fonte: {l.fonte}</span>
                </div>
              </div>
            </ItemRecolhivel>
          ))}
          <Botao variante="fantasma" onClick={novoInsumo}><Plus className="h-4 w-4" /> Adicionar insumo</Botao>

        </div>
      )}
    </Moldura>
  );
}
