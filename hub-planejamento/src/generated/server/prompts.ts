// Prompts e formatos de saída de cada etapa do Hub de Planejamento.
import { mascarar } from '@generated/lib/privacidade';
import { EIXOS, TIPOLOGIAS, TIPOLOGIAS_MANUAL, TIPOS_RISCO, PARTES_INTERESSADAS, OKR, INDICADORES_PADRAO, EAP, REGRAS_GERAIS } from './conhecimento';
import { CARDAPIO } from './cardapio';

export interface DocTexto { nome: string; tipo: string; texto: string }

import { ROTULOS } from '@generated/lib/rotulos';
export { ROTULOS };

const lista = (xs: readonly string[]) => xs.map((x) => `"${x}"`).join(', ');

/** Documentos do projeto, com CPF, CNPJ, e-mail e telefone mascarados. */
export function blocoDocumentos(docs: DocTexto[]): string {
  return docs
    .map((d) => `===== DOCUMENTO: ${d.nome} (tipo: ${d.tipo}) =====\n${mascarar(d.texto.trim()).texto}\n===== FIM DE ${d.nome} =====`)
    .join('\n\n');
}

const PAPEL = `Você é analista da Coordenação de Planejamento de Projetos da FGV DGPE. A partir dos documentos de pactuação de UM projeto, você produz o pré-preenchimento dos instrumentos de planejamento, no padrão da DGPE, para gravar no quadro [PLAN] do projeto na monday. Quem revisa é o Ponto Focal de Planejamento. Siga exatamente os campos, os valores permitidos e os formatos pedidos.`;

const SAIDA = `Responda SOMENTE com um objeto JSON válido, sem texto antes ou depois e sem blocos de código. Use exatamente as chaves pedidas. Textos em português.`;

/** `documentos` vai na frente do pedido, igual em todas as etapas, para a IA reaproveitar o início repetido (cache). */
export interface Prompt { system: string; user: string; maxTokens: number; documentos?: string }

function base(extra: string): string {
  return [PAPEL, REGRAS_GERAIS, extra, SAIDA].join('\n\n');
}

export interface ContextoProjeto {
  nomeItem: string; codigo: string; eixo02?: string; valor02?: number | null; cliente02?: string; inicioExecucao?: string | null; diasVigencia?: number | null;
  /** Planejamento de termo aditivo (prorrogação com valor e produtos novos). */
  aditivo?: boolean;
}

type EtapaPrompt = 'analise' | 'produtos' | 'eap' | 'riscos' | 'partes' | 'indicadores' | 'orcamento';

const ADITIVO_GERAL = `ESTE PLANEJAMENTO É DE UM TERMO ADITIVO. Aditivo é a prorrogação do contrato: o projeto continua por mais tempo, com mais produtos e mais valor. O escopo, a estrutura de trabalho e a forma de faturamento do contrato original continuam valendo, salvo o que o termo aditivo mudar expressamente.
Fontes, em ordem: o documento "Termo Aditivo" define vigência, valor, reajuste e o que muda; o contrato original e o TR definem escopo e regra de faturamento; o "Planejamento anterior" (planilha ou quadro do ciclo anterior) mostra como o projeto está estruturado hoje (EAP, produtos, equipe, indicadores). Use a proposta ou ficha mais recente só para o que o aditivo e o contrato não cobrirem.
Planeje só o período do aditivo. O dia 1 é o início da vigência do aditivo. Nunca repita datas, valores ou produtos de ciclos anteriores como se fossem deste período.`;

const ADITIVO: Record<EtapaPrompt, string> = {
  analise: `No TAP: nome do projeto igual ao 02.01; data de início e vigência são as do aditivo; valor total é o valor do aditivo (não o acumulado do contrato). A justificativa diz que é a continuidade do contrato de origem (número e objeto), por quanto tempo segue e o que o aditivo muda (prorrogação, reajuste, cláusulas novas). Experiência institucional: a execução do contrato original pela FGV desde o início, com os resultados que os documentos trouxerem. Resultados esperados: os do novo período. Nas pendências, registre o que o aditivo não definiu (ex.: cronograma de produtos, quantitativos por período).`,
  produtos: `PRODUTOS DO ADITIVO: no aditivo não há "Produto 1, 2, 3" de escopo novo. Os produtos são os relatórios ou parcelas por período de avanço que o contrato usa para faturar (ex.: "Relatório 1 - Trimestral (2027)", "Relatório 2 - Trimestral (2027)", "Relatório de Impacto Social (2027)"), com a mesma periodicidade e o mesmo nome do contrato original ou do planejamento anterior, distribuídos dentro da vigência do aditivo.
Valores e prazos: procure nos documentos (termo aditivo, planejamento anterior, planilha financeira do novo ciclo). Se houver valor por período, use. Se só houver o valor total, reparta pela regra de faturamento do contrato (ex.: matrículas x preço por período) ou pela proporção entre relatórios do ciclo anterior, e explique a conta em "observacoes" da checagem. Reajustes, retroativos e apostilamentos citados no aditivo entram como linhas próprias quando forem faturados à parte. Código: R01, R02... na ordem cronológica, salvo numeração própria do documento.`,
  eap: `EAP DO ADITIVO: reaproveite a estrutura do planejamento anterior. Para cada relatório de período, os entregáveis (Nível 2) são as frentes do contrato com o que é executado naquele período (ex.: "Material didático do 1º bimestre", "Encontros formativos do 1º bimestre", "Avaliação processual do 1º bimestre"); marcos e atividades seguem os do planejamento anterior, com as datas do aditivo e o que o termo mudar.`,
  riscos: `RISCOS DO ADITIVO: se o termo aditivo trouxer matriz de riscos, cada risco dela entra na lista com o ID do termo no início do título (ex.: "R01 – Variação do número de matrículas acima da reserva"), com a probabilidade, o impacto e a resposta do termo. Inclua os riscos próprios da prorrogação que os documentos sustentarem: encerramento antecipado por nova contratação, reajuste e retroativos, transição de equipe e de contrato.`,
  partes: `No aditivo, mantenha as partes do contrato original que seguem atuando e inclua as que o termo aditivo trouxer (ex.: novas áreas signatárias ou de controle).`,
  indicadores: `INDICADORES DO ADITIVO: os indicadores são os mesmos do ciclo anterior. Se o "Planejamento anterior" (planilha ou quadro) trouxer indicadores, copie nome, descrição, forma de cálculo, unidade, polaridade, temporalidade e coleta sem mudar a redação, e mantenha os mesmos objetivos e a mesma ligação entre KR e KPI. Só ajuste: metas que o termo aditivo ou os documentos do novo ciclo fixarem, prazos da descrição e as medições, que passam a cair dentro da vigência do aditivo. Indicador novo só quando o termo aditivo exigir. Em "referencia" use "Ciclo anterior: nome do indicador".`,
  orcamento: `No aditivo, o orçamento e o dimensionamento são os do novo ciclo (ex.: aba "Dimensionamento Aditivo" ou "Financeiro" do ano do aditivo). Não use a equipe nem os custos de ciclos anteriores.`,
};

function cabecalho(p: ContextoProjeto, etapa?: EtapaPrompt) {
  const base = `PROJETO NO 02.01: ${p.nomeItem} (código ${p.codigo || 'não informado'}).${p.eixo02 ? ` Eixo cadastrado: ${p.eixo02}.` : ''}${p.valor02 ? ` Valor cadastrado: ${p.valor02}.` : ''}${p.inicioExecucao ? ` Início de execução considerado: ${p.inicioExecucao}.` : ''}${p.diasVigencia ? ` Vigência considerada: ${p.diasVigencia} dias.` : ''}`;
  return p.aditivo ? `${base}\n\n${ADITIVO_GERAL}${etapa ? `\n${ADITIVO[etapa]}` : ''}` : base;
}

// 1. Ficha, TAP, características da calculadora e pendências
export function promptAnalise(p: ContextoProjeto, docs: DocTexto[]): Prompt {
  const formato = `FORMATO DA RESPOSTA:
{
 "ficha": {
  "codigo_nome": string, "cliente": string, "uf_abrangencia": string, "instrumento": string,
  "data_assinatura": string (dd/mm/aaaa ou "Não identificado nos documentos"),
  "vigencia": string (ex.: "180 dias a contar da assinatura"), "vigencia_dias": number|null (dias corridos),
  "prazo_execucao": string, "valor_global": number|null, "modalidade": um de [${lista(ROTULOS.modalidade)}],
  "eixo": um de [${lista(ROTULOS.eixo)}] (compare o objeto com o que cada eixo faz; não invente; não deixe vazio),
  "eixo_justificativa": string (uma frase),
  "tipologias": [string] (código e modalidade do Manual, ex.: "7D-AE Normativo e Regulatório"),
  "documentos": [{"nome": string, "data": string}]
 },
 "tap": {
  "nome_projeto": string (exatamente o nome do projeto no 02.01),
  "data_inicio_contrato": string (data dd/mm/aaaa ou a regra, ex.: "A contar da assinatura do contrato (não assinado até a análise)"),
  "vigencia_contratual": string (ex.: "180 dias a contar da assinatura do contrato"; sem citar leis ou artigos),
  "valor_total": number|null,
  "natureza_cliente": um de [${lista(ROTULOS.natureza)}],
  "modalidade": um de [${lista(ROTULOS.modalidade)}],
  "experiencia_institucional": string (experiência anterior da FGV DGPE com este cliente ou objeto citada nos documentos; se não houver, "Não identificado nos documentos"),
  "justificativa": string (1 ou 2 parágrafos corridos: quem contratou e com que finalidade pública; problema ou contexto evidenciado; síntese do escopo. Sem tópicos. Não diga por qual lei ou decreto o cliente foi criado nem cite leis, artigos ou a modalidade de contratação; sem prazo de execução e sem contagem de produtos),
  "resultado_principal": string (começa com "O resultado principal esperado é"),
  "como_chega": string (parágrafo curto: arranjo de ações, produtos e governança; sem contagem de produtos, fases ou dias),
  "resultados_quantitativos": [string] (resultados esperados, um por linha, começando por substantivo de ação: "Construção do Regimento Interno", "Diagnóstico do sistema de gestão", "Formação da equipe interna da SUFOTUR para o monitoramento". Número só quando for meta real de público ou cobertura dos documentos (ex.: "Formação de até 10 servidores"). Nunca prazo ou dias de execução, fases, contagem de produtos ou frentes, lote, item, quantitativo de licitação, nem "1 X". Se não houver resultado assim, lista vazia),
  "total_produtos": number,
  "tipos_entrega": [string] (códigos das modalidades do Manual de Tipologias de Serviço presentes nos produtos, entre [${lista(TIPOLOGIAS_MANUAL.map((t) => t.codigo))}], ex.: ["6A-DE", "7A-AE", "7D-AE"]),
  "processo_entrega": [string] (linhas: quem recebe, recebimento provisório e definitivo com prazos, OS e NE, garantia, condições de pagamento, documentos para faturamento; cada linha termina com a fonte entre parênteses),
  "fora_escopo": [string] (cada item começa com "Não contempla" e termina com a fonte entre parênteses; só limites explícitos ou claramente implícitos),
  "necessidades": [string] (requisitos e condicionantes críticos priorizados: qualidade, critérios de aceite, normas, premissas, dependências do cliente, indicadores de medição de resultado),
  "modelo_tap": "cnca" se for projeto do Compromisso Nacional Criança Alfabetizada; "ga" se o eixo for Gestão para a Aprendizagem; senão "padrao"
 },
 "calculadora": {
  "c1_fat": um de [${lista(ROTULOS.calc.c1_fat)}] (faturamento médio por ano: valor global dividido pela vigência em anos; 0 = Pró-bono),
  "c2_tipofat": um de [${lista(ROTULOS.calc.c2_tipofat)}],
  "c3_vig": um de [${lista(ROTULOS.calc.c3_vig)}],
  "c4_cli": um de [${lista(ROTULOS.calc.c4_cli)}],
  "c5_mod": um de [${lista(ROTULOS.calc.c5_mod)}],
  "c6_prod": um de [${lista(ROTULOS.calc.c6_prod)}] (pico de produtos entregues no mesmo mês),
  "c7_tipo": [um ou mais de ${lista(ROTULOS.calc.c7_tipo)}],
  "c8_equipe": um de [${lista(ROTULOS.calc.c8_equipe)}] (nunca null: se os documentos não trouxerem o tamanho da equipe, estime pelos perfis, horas, produtos e valor, e comece a justificativa com "Estimado:"),
  "c8_gr85": boolean (outros vínculos como RPA ou temporários superam os efetivos),
  "justificativas": {"c1_fat": string, "c2_tipofat": string, "c3_vig": string, "c4_cli": string, "c5_mod": string, "c6_prod": string, "c7_tipo": string, "c8_equipe": string} (uma linha com a fonte)
 },
 "pendencias": [{"instrumento": string, "pendencia": string, "fontes": string, "pergunta": string}] (tudo que ficou "Não identificado", toda divergência entre documentos e toda inconsistência)
}`;
  return {
    system: base([EIXOS, TIPOLOGIAS, formato].join('\n\n')),
    user: `${cabecalho(p, 'analise')}\n\nLeia todos os documentos (enviados antes destas instruções) antes de responder. Se faltar o TR ou o contrato, registre nas pendências e siga com o que houver.`,
    documentos: blocoDocumentos(docs),
    maxTokens: 16000,
  };
}

// 2. Cronograma de Produtos (grupo Produtos)
export function promptProdutos(p: ContextoProjeto, docs: DocTexto[]): Prompt {
  const formato = `CRONOGRAMA DE PRODUTOS (grupo "Produtos" do quadro [PLAN]):
Uma linha por produto faturável ou entrega contratual. Produtos com parcelas ou entregas repetidas viram uma linha por parcela, com sufixo "(1/4)" ou "– Encontro 1/4". Se o TR ou o contrato numerar os produtos, use essa numeração (P01, P02...). Se não numerar, ordene cronologicamente pela entrega prevista. Inclua produtos sem valor próprio (plano de trabalho, relatório final) quando o TR ou a proposta os descreverem como etapa ou entrega. Todas as linhas sempre completas, nunca "mesmas condições do Pxx".

FORMATO DA RESPOSTA:
{
 "produtos": [{
  "codigo": string (ex.: "P01"),
  "nome": string (nome como aparece no TR/contrato, sem o código),
  "descricao": string (1 a 3 frases específicas e verificáveis: o que é, para quem, quantitativos, evidência de entrega exigida; sem valor próprio termina com "Sem valor próprio na composição de preço."),
  "objetivo": string (uma frase iniciada por verbo no infinitivo com a finalidade do produto),
  "mes_inicio": number (mês contratual de início, 1 = primeiro mês), "mes_fim": number (mês contratual da entrega),
  "dia_inicio": number|null, "dia_fim": number|null (quando o TR trouxer prazos em dias a partir do início, use-os; senão null),
  "valor": number (0 se não tiver valor próprio),
  "fase": "Fase 1" | "Fase 2" | "Fase 3" | "Fase 4" (fase ou etapa do TR à qual o produto pertence; se o TR não tiver fases, agrupe em ordem cronológica em até 4),
  "tipologia": string (código e modalidade do Manual, ex.: "6A-DE Diagnóstico Operacional e Situacional"),
  "tipo_entrega": um de [${lista(ROTULOS.tipoEntrega)}],
  "fonte": string (documento e item)
 }],
 "checagem": {
  "soma_valores": number, "valor_global": number|null, "diferenca": number|null, "diferenca_pct": number|null,
  "fora_da_vigencia": [string], "max_produtos_mes": number, "media_produtos_mes": number,
  "observacoes": [string] (inconsistências; vazio se não houver)
 }
}`;
  return {
    system: base([TIPOLOGIAS, formato].join('\n\n')),
    user: `${cabecalho(p, 'produtos')}`,
    documentos: blocoDocumentos(docs),
    maxTokens: 16000,
  };
}

export interface ProdutoResumo { codigo: string; nome: string; descricao: string; dia_inicio?: number | null; dia_fim?: number | null; mes_inicio?: number; mes_fim?: number; valor?: number; ordem: number }

const fmtProdutos = (ps: ProdutoResumo[]) =>
  ps.map((x) => `${x.ordem}. ${x.codigo} - ${x.nome} | prazo: ${x.dia_inicio != null && x.dia_fim != null ? `dia ${x.dia_inicio} a ${x.dia_fim}` : `M${x.mes_inicio ?? '?'} a M${x.mes_fim ?? '?'}`} | ${x.descricao}`).join('\n');

// 3. EAP e cronograma (níveis 2 a 4) para um lote de produtos
export function promptEap(p: ContextoProjeto, docs: DocTexto[], lote: ProdutoResumo[], todos: ProdutoResumo[]): Prompt {
  const formato = `FORMATO DA RESPOSTA:
{
 "produtos": [{
  "codigo": string (igual ao da lista),
  "entregaveis": [{
   "nome": string (Nível 2, substantivo curto, sem a palavra "Entregável", ex.: "Diagnóstico institucional"),
   "dia_inicio": number, "dia_fim": number,
   "marcos": [{
    "nome": string (Nível 3, resultado verificável no particípio, sem a palavra "Marco", ex.: "Diagnóstico validado pela SUFOTUR (até o dia 45)"),
    "dia_inicio": number, "dia_fim": number,
    "atividades": [{"nome": string (Nível 4, subitem do marco, começa com verbo no infinitivo), "dia_inicio": number, "dia_fim": number, "frente": um de [${lista(ROTULOS.frentes)}]}]
   }]
  }]
 }]
}
Os dias contam a partir do início da execução (dia 1). Dia de fim nunca menor que o de início. Atividades dentro do intervalo do marco, marcos dentro do intervalo do entregável e entregáveis dentro do prazo do produto (com folga para o fluxo de aceite quando o documento previr).`;
  return {
    system: base([EAP, formato].join('\n\n')),
    user: `${cabecalho(p, 'eap')}\n\nTODOS OS PRODUTOS DO PROJETO (para contexto de dependências):\n${fmtProdutos(todos)}\n\nGERE A EAP SÓ PARA ESTES PRODUTOS:\n${fmtProdutos(lote)}`,
    documentos: blocoDocumentos(docs),
    maxTokens: 20000,
  };
}

// 4. Riscos específicos
export function promptRiscos(p: ContextoProjeto, docs: DocTexto[], produtos: ProdutoResumo[]): Prompt {
  const formato = `MATRIZ DE RISCOS ESPECÍFICOS (grupo "Riscos" do quadro [PLAN]):
Gere de 10 a 20 riscos ESPECÍFICOS deste projeto, que só fazem sentido com estes documentos. Os riscos genéricos do Cardápio de Riscos são gerados à parte pela Calculadora de Riscos; não os repita. Cada causa cita um elemento concreto dos documentos: prazo, cláusula, volume, local, dependência do cliente, ator, cadeia de produtos ou condição de pagamento. Cubra só as categorias que os documentos sustentarem.
Tema segue a categoria: Operacional, Técnico e de Gerenciamento = "Gestão"; Conformidade Legal/Normativo, Tributário e Político = "Jurídico"; Institucional/Reputacional = "Imagem"; Financeiro = "Financeiro".

FORMATO DA RESPOSTA:
{
 "riscos": [{
  "id": string ("RISCO 01", "RISCO 02"...),
  "titulo": string (até 12 palavras, nomeia o risco),
  "categoria": um de [${lista(ROTULOS.categoria)}],
  "tema": "Gestão" | "Jurídico" | "Imagem" | "Financeiro",
  "impactado": ["Cliente"] | ["FGV DGPE"] | ["Cliente", "FGV DGPE"],
  "causa": string (o gerador, contextualizado),
  "efeito": string (impactos em cadeia, sem dramatizar; cite produtos e dependências, ex.: P01 -> P02),
  "probabilidade": um de [${lista(ROTULOS.probabilidade)}],
  "impacto": um de [${lista(ROTULOS.impacto)}],
  "estrategia": um de [${lista(ROTULOS.estrategia)}],
  "resposta": string (2 a 4 ações objetivas e verificáveis, com momento ou gatilho; não prometa recursos fora do contrato; evite "monitorar" sem ação concreta),
  "cargo_responsavel": string (cargo ou instância, nunca nome),
  "frente": um de [${lista(ROTULOS.frentes)}] (área de execução que responde pelo risco),
  "dia_inicio": number, "dia_fim": number (período em que o risco pode ocorrer, em dias desde o início da execução),
  "produtos": [string] (códigos ligados)
 }]
}`;
  return {
    system: base([TIPOS_RISCO, formato].join('\n\n')),
    user: `${cabecalho(p, 'riscos')}\n\nPRODUTOS:\n${fmtProdutos(produtos)}`,
    documentos: blocoDocumentos(docs),
    maxTokens: 16000,
  };
}

// 5. Partes interessadas (nível institucional)
export function promptPartes(p: ContextoProjeto, docs: DocTexto[], riscos: { id: string; titulo: string }[]): Prompt {
  const formato = `FORMATO DA RESPOSTA:
{
 "partes": [{
  "nome": string ("SIGLA – Nome da instituição ou área", ex.: "CEE/RJ – Conselho Estadual de Educação"),
  "cargo_cliente": string (cargo ou função de quem representa a parte, sem nomes),
  "area": string (posição no arranjo: "Órgão Contratante", "Área Requisitante", "Financiador", "Órgão de controle", "Público beneficiário direto", "Cadeia de fornecimento"...),
  "classe": "Contratante e decisão" | "Execução e validação técnica" | "Público beneficiário" | "Controle e conformidade" | "Parceiros e rede" | "Fornecedores críticos",
  "papel": [um ou mais de ${lista(ROTULOS.papel)}],
  "interesse": um de [${lista(ROTULOS.nivel)}],
  "poder": um de [${lista(ROTULOS.nivel)}],
  "expectativas": string (parágrafo corrido que começa pelo papel da parte no projeto e segue com o que ela espera; sem números, valores ou datas),
  "riscos_associados": string (IDs da lista de riscos ligados a essa parte, ex.: "RISCO 03; RISCO 05", seguidos de uma frase sobre como a atuação ou omissão dela pode afetar o projeto)
 }]
}
Antes de fechar, releia o TR e a proposta procurando toda instituição citada; cada uma entra ou é descartada por falta de influência real. A FGV DGPE e qualquer área dela nunca entram.`;
  return {
    system: base([PARTES_INTERESSADAS, formato].join('\n\n')),
    user: `${cabecalho(p, 'partes')}\n\nRISCOS JÁ MAPEADOS:\n${riscos.map((r) => `${r.id} - ${r.titulo}`).join('\n') || '(nenhum)'}`,
    documentos: blocoDocumentos(docs),
    maxTokens: 10000,
  };
}

// 6. Painel de indicadores (OKRs)
export function promptIndicadores(p: ContextoProjeto, docs: DocTexto[], produtos: ProdutoResumo[], referencias = '', mapa = ''): Prompt {
  const formato = `FORMATO DA RESPOSTA:
{
 "objetivos": [{
  "objetivo": string (qualitativo; começa com "O projeto será bem-sucedido se"),
  "krs": [{
   "nome": string (nome no padrão de redação, de preferência um indicador do cardápio, ex.: "Percentual de processos mapeados"),
   "descricao": string ("Ao final, [resultado] comprovado por [critério], até [prazo]"),
   "formula": string (forma de cálculo),
   "meta": number (meta padrão do tipo, salvo meta fixada nos documentos), "unidade": um de [${lista(ROTULOS.unidade)}], "polaridade": um de [${lista(ROTULOS.polaridade)}],
   "temporalidade": um de [${lista(ROTULOS.temporalidade)}], "coleta": um de [${lista(ROTULOS.coleta)}],
   "medicoes": [number] (dias, desde o início da execução, em que cada medição acontece; coerente com a temporalidade e a vigência),
   "produtos": [string] (códigos),
   "referencia": string (código do mapa estratégico, no formato "Mapa: FC-KR1"; ou indicador do cardápio, "Cardápio: nome"; ou da base de projetos anteriores, "Projeto: nome do indicador"; vazio se não houver),
   "kpis": [{"nome": string, "descricao": string, "formula": string, "meta": number, "unidade": um de [${lista(ROTULOS.unidade)}], "polaridade": um de [${lista(ROTULOS.polaridade)}], "temporalidade": um de [${lista(ROTULOS.temporalidade)}], "coleta": um de [${lista(ROTULOS.coleta)}], "medicoes": [number], "produtos": [string]}]
  }]
 }]
}
Até 3 objetivos, até 5 KRs por objetivo e até 3 KPIs por KR, proporcional ao escopo. Indicadores de medição de resultado exigidos pelo TR ou contrato entram obrigatoriamente.
${mapa ? `MAPA ESTRATÉGICO (prioridade): escolha o eixo do projeto e, dentro dele, os objetivos do mapa que o projeto entrega. Use o texto do objetivo do mapa (preencha o modelo editável com os dados dos documentos, sem colchetes) no lugar do texto livre. Para cada objetivo, use os KRs e KPIs do mapa com o nome exato, a ligação KR > KPI do mapa, a fórmula e a meta padrão (salvo meta fixada nos documentos) e respeite a modalidade (indicador "Presencial" só com formação presencial; "EaD" só com EaD). Não inclua indicador do mapa que não se aplica ao escopo (ex.: AVA, fórum ou farol sem curso EaD; hospedagem sem hospedagem). Entregas do contrato que nenhum indicador do mapa mede (ex.: produção e entrega de material, provimento de logística, carga horária) entram como KRs ou KPIs novos no padrão de redação, com "referencia" vazia. Em "referencia" use "Mapa: código".` : ''}
CARDÁPIO: ${mapa ? 'só para indicadores fora do mapa, ' : ''}procure no cardápio da tipologia do produto um indicador que meça a mesma coisa e use o nome dele sem mudar. Só crie um nome novo quando nenhum couber, seguindo o padrão de redação.
BASE DE PROJETOS ANTERIORES: a mensagem traz indicadores já usados em outros planejamentos da FGV DGPE, primeiro os do mesmo eixo. Use-os como referência de redação, forma de cálculo, unidade, temporalidade, coleta e ordem de grandeza de metas. Adapte ao escopo deste projeto: nunca copie nomes de clientes, públicos, quantidades ou datas de outros projetos.`;
  return {
    system: base([OKR, INDICADORES_PADRAO, mapa, CARDAPIO_TXT, formato].filter(Boolean).join('\n\n')),
    user: `${cabecalho(p, 'indicadores')}\n\nPRODUTOS:\n${fmtProdutos(produtos)}${referencias ? `\n\nINDICADORES DE PROJETOS ANTERIORES (referência):\n${referencias}` : ''}`,
    documentos: blocoDocumentos(docs),
    maxTokens: 12000,
  };
}

const CARDAPIO_TXT = `CARDÁPIO DE INDICADORES POR TIPOLOGIA DE SERVIÇO (nomes padronizados, do mais usado para o menos usado):\n${Object.entries(CARDAPIO).map(([t, xs]) => `${t}:\n${xs.map((x) => `- ${x}`).join('\n')}`).join('\n')}`;

export interface RiscoQuadro { id: string; nome: string; causa: string; efeito: string; categoria: string; estrategia: string; resposta: string }

// 7. Complemento dos riscos gerados pela Calculadora (Período, Frente, Estratégia e Resposta)
export function promptComplemento(p: ContextoProjeto, produtos: ProdutoResumo[], riscos: RiscoQuadro[], resumoProjeto: string): Prompt {
  const formato = `Para cada risco abaixo (vindos do Cardápio de Riscos pela Calculadora), complete os campos para ESTE projeto. Não mude causa nem efeito. Use o resumo do projeto e os produtos para situar o período em que o risco pode ocorrer e a área responsável.

FORMATO DA RESPOSTA:
{
 "riscos": [{
  "id": string (o id recebido),
  "dia_inicio": number, "dia_fim": number (período do risco em dias desde o início da execução),
  "frente": um de [${lista(ROTULOS.frentes)}],
  "estrategia": um de [${lista(ROTULOS.estrategia)}],
  "resposta": string (2 a 4 ações objetivas e verificáveis para este projeto, com momento ou gatilho; se já houver resposta adequada, adapte ao projeto em vez de repetir)
 }]
}`;
  return {
    system: base([TIPOS_RISCO, formato].join('\n\n')),
    user: `${cabecalho(p)}\n\nRESUMO DO PROJETO:\n${resumoProjeto}\n\nPRODUTOS:\n${fmtProdutos(produtos)}\n\nRISCOS:\n${riscos.map((r) => JSON.stringify(r)).join('\n')}`,
    maxTokens: 14000,
  };
}

// 8. Orçamento (grupos Dimensionamento Equipe e Financeiro (Insumos))
export function promptOrcamento(p: ContextoProjeto, docs: DocTexto[]): Prompt {
  const formato = `ORÇAMENTO DO PROJETO (grupos "Dimensionamento Equipe" e "Financeiro (Insumos)" do quadro [PLAN]).
Há dois conjuntos de colunas e eles vêm de fontes diferentes:
- Orç. (orçado): o que a Superintendência de Negócios precificou. Fonte: documento do tipo "Orçamento" (planilha de precificação, ex.: "Resumo de contratação equipe", "Custo logístico").
- Plan. (planejado): o que o planejamento do projeto prevê. Fonte: dimensionamento de equipe ou planejamento financeiro do projeto (ex.: aba "Dimensionamento", "Financeiro" do planejamento anterior ou do novo ciclo).
Quando só houver orçamento, preencha Orç. e repita os mesmos números em Plan. como ponto de partida. Quando só houver planejamento, deixe Orç. como null e preencha Plan. Nunca invente valores: campo sem fonte fica null.

EQUIPE: uma linha por perfil ou vaga da tabela (se a linha tiver quantidade maior que 1, mantenha uma linha com a quantidade). "valor" é o salário ou valor mensal BRUTO, sem encargos: o quadro aplica sozinho 2,0 para CLT, 1,25 para RPA e 1,0 para PJ e bolsas. Se a planilha trouxer só o valor com encargos, divida pelo fator. Sem informação do vínculo, use o fator de encargos da planilha (2,0 = CLT; 1,25 = RPA; 1,0 = PJ) ou CLT.
INSUMOS: logística da equipe interna (passagens, hospedagem, alimentação, deslocamentos), logística de formação e eventos, insumos estratégicos, outras despesas e infraestrutura FGV. "qtd" é a quantidade de unidades (ex.: 40 passagens), "meses" é 1 quando o valor não for mensal, "valor" é o valor unitário. Não repita como insumo o que já está na equipe. Preço de venda, margem, custo operacional, desconto e impostos sobre o faturamento não são insumos: registre-os só nas observações.

FORMATO DA RESPOSTA:
{
 "equipe": [{
  "nome": string (papel ou função na equipe, ex.: "Gerente do Projeto", "Consultor(a) de Monitoramento"; nome de pessoa só se o documento trouxer, depois de " | "),
  "eixo": um de [${lista(ROTULOS.eixoEquipe)}] ou "" (frente de atuação),
  "cargo": um de [${lista(ROTULOS.cargo)}] (nível de senioridade; "Consultor Sênior I" = "08. Sênior I", "Gerente II" = "13. Gerente II", especialista = "19. Especialista", RPA sem nível = "21. RPA"),
  "vinculo": um de [${lista(ROTULOS.vinculo)}],
  "local": um de [${lista(ROTULOS.local)}] ou "",
  "qtd_orc": number|null, "meses_orc": number|null, "valor_orc": number|null,
  "qtd_plan": number|null, "meses_plan": number|null, "valor_plan": number|null,
  "inicio": string|null (dd/mm/aaaa da entrada prevista, se houver),
  "fonte": string (documento e aba ou linha)
 }],
 "insumos": [{
  "nome": string (ex.: "Passagens aéreas", "Hospedagem", "Alimentação (diárias)", "Deslocamento aeroportos", "Kit cursista"),
  "categoria": um de [${lista(ROTULOS.insumo)}],
  "qtd_orc": number|null, "meses_orc": number|null, "valor_orc": number|null,
  "qtd_plan": number|null, "meses_plan": number|null, "valor_plan": number|null,
  "fonte": string
 }],
 "checagem": {
  "total_orcado": number|null (total de custos que o documento de orçamento declara, sem preço de venda),
  "total_planejado": number|null (total que o planejamento declara),
  "observacoes": [string] (diferenças entre o total declarado e a soma das linhas, preço de venda, descontos, linhas sem valor)
 }
}`;
  return {
    system: base(formato),
    user: `${cabecalho(p, 'orcamento')}\n\nLeia todos os documentos. Se nenhum trouxer orçamento ou dimensionamento, devolva listas vazias e explique nas observações.`,
    documentos: blocoDocumentos(docs),
    maxTokens: 16000,
  };
}
