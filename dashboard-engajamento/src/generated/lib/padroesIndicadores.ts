// Padrões do Motor de Indicadores quando a Base de Indicadores deixa um campo em branco:
// fórmula de cálculo e forma de coleta pelo nome do indicador, texto da Descrição do KR/KPI e quantidade de medições.
// O servidor grava fórmula e forma de coleta em branco na Base a cada atualização da cópia; a Base pode ser editada à vontade.
const n = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const FORMULAS: [RegExp, string][] = [
  [/cursistas formados|servidores e tecnicos formados/, "(Nº de cursistas aprovados e certificados / Nº total de cursistas inscritos) x 100"],
  [/cursistas aprovados por modulo/, "(Nº de cursistas aprovados no módulo / Nº de cursistas matriculados no módulo) x 100"],
  [/atividades avaliativas no prazo/, "(Nº de atividades avaliativas entregues no prazo / Nº total de atividades avaliativas previstas) x 100"],
  [/atividades com nota esperada/, "(Nº de atividades com nota igual ou acima da esperada / Nº total de atividades avaliadas) x 100"],
  [/quantidade de inscritos/, "Nº de cursistas inscritos na formação"],
  [/frequencia minima no curso/, "(Nº de cursistas com frequência mínima no curso / Nº total de cursistas matriculados) x 100"],
  [/frequencia minima por modulo/, "(Nº de cursistas com frequência mínima no módulo / Nº de cursistas matriculados no módulo) x 100"],
  [/risco de abandono/, "(Nº de cursistas sinalizados em risco de abandono no farol / Nº total de cursistas ativos) x 100"],
  [/consumo minimo dos conteudos/, "(Nº de cursistas com consumo mínimo dos conteúdos no AVA / Nº total de cursistas matriculados) x 100"],
  [/nps do conteudo por modulo/, "NPS do módulo ou encontro = % de promotores (notas 9 e 10) − % de detratores (notas 0 a 6)"],
  [/nps do conteudo/, "Média dos NPS dos módulos ou encontros, com NPS = % de promotores (notas 9 e 10) − % de detratores (notas 0 a 6)"],
  [/duvidas/, "(Nº de dúvidas do fórum respondidas dentro do prazo definido / Nº total de dúvidas postadas no fórum) x 100"],
  [/relevancia para a pratica/, "(Nº de respostas positivas sobre a relevância para a prática / Nº total de respostas válidas) x 100"],
  [/satisfacao com a logistica/, "Soma das notas de satisfação com a logística / Nº total de respondentes"],
  [/positivamente a alimentacao/, "(Nº de respostas positivas sobre a alimentação / Nº total de respostas válidas) x 100"],
  [/positivamente a hospedagem/, "(Nº de respostas positivas sobre a hospedagem / Nº total de respostas válidas) x 100"],
  [/positivamente o transporte/, "(Nº de respostas positivas sobre o transporte / Nº total de respostas válidas) x 100"],
  [/amostra que aplicam/, "(Nº de cursistas da amostra com evidência de aplicação do conteúdo / Nº total de cursistas da amostra acompanhada) x 100"],
  [/acompanhada na amostra|amostra prevista acompanhada/, "(Nº de cursistas acompanhados na amostra / Nº de cursistas previstos na amostra) x 100"],
  [/visitas ou coletas/, "(Nº de visitas ou coletas realizadas / Nº de visitas ou coletas previstas) x 100"],
  [/planos ou evidencias/, "(Nº de planos ou evidências analisados / Nº de planos ou evidências recebidos) x 100"],
  [/juros por educacao/, "(Valor dos recursos do PROPAG executados conforme o planejado no período / Valor total planejado para o período) x 100"],
  [/regras do propag/, "(Valor dos recursos planejados em conformidade com as regras do PROPAG / Valor total dos recursos planejados) x 100"],
  [/plano estrategico plurianual/, "(Nº de ações do Plano Estratégico Plurianual com execução em dia / Nº total de ações previstas no período) x 100"],
  [/evidencia de execucao da oferta/, "(Nº de instituições parceiras com evidência de execução conforme o pactuado / Nº total de instituições parceiras) x 100"],
  [/instituicoes parceiras acompanhadas/, "(Nº de instituições parceiras acompanhadas / Nº total de instituições parceiras) x 100"],
  [/compartilharam o plano de trabalho/, "(Nº de instituições parceiras que compartilharam o plano de trabalho / Nº total de instituições parceiras) x 100"],
  [/meta de matriculas/, "(Nº de matrículas realizadas / Meta de matrículas pactuada) x 100"],
  [/vagas ofertadas/, "(Nº de vagas ocupadas / Nº de vagas ofertadas) x 100"],
  [/ofertam ept integrada/, "(Nº de escolas de ensino médio que ofertam EPT integrada / Nº total de escolas de ensino médio da rede) x 100"],
  [/combinacao de modelos/, "(Nº de regiões ou municípios com combinação de modelos de oferta definida / Nº total de regiões ou municípios do plano de expansão) x 100"],
  [/novos cursos prioritarios implantados/, "(Nº de novos cursos prioritários autorizados e com turma aberta / Nº total de novos cursos prioritários previstos) x 100"],
  [/demanda comprovada/, "(Nº de cursos prioritários ofertados com demanda comprovada no diagnóstico territorial / Nº total de cursos prioritários ofertados) x 100"],
  [/processo de autorizacao/, "(Nº de cursos prioritários com processo de autorização submetido / Nº total de cursos prioritários previstos) x 100"],
  [/cnap/, "(Nº de cursos de aprendizagem profissional cadastrados no CNAP / Nº total de cursos de aprendizagem das instituições habilitadas) x 100"],
  [/infraestrutura \(laboratorios/, "(Nº de unidades com infraestrutura no padrão técnico exigido / Nº total de unidades com oferta prevista no plano de expansão) x 100"],
  [/diagnostico de infraestrutura/, "(Nº de unidades com diagnóstico de infraestrutura realizado / Nº total de unidades com oferta prevista no plano de expansão) x 100"],
  [/aquisicoes realizadas/, "(Nº de aquisições realizadas conforme o plano de investimento / Nº total de aquisições previstas no plano) x 100"],
  [/pratica profissional/, "(Nº de estudantes concluintes com prática profissional realizada / Nº total de estudantes concluintes) x 100"],
  [/vagas de aprendizagem/, "(Nº de vagas de aprendizagem preenchidas / Nº de vagas de aprendizagem pactuadas) x 100"],
  [/estagio com acompanhamento/, "(Nº de estudantes em estágio com acompanhamento registrado / Nº total de estudantes em estágio) x 100"],
  [/parcerias realizadas com o mundo do trabalho/, "(Nº de escolas com parcerias com o mundo do trabalho / Nº total de escolas com oferta de EPT) x 100"],
  [/aprovacao dos estudantes matriculados/, "(Nº de estudantes de EPT aprovados / Nº total de estudantes matriculados em EPT) x 100"],
  [/busca ativa que retornaram/, "(Nº de estudantes alcançados pela busca ativa que retornaram / Nº total de estudantes alcançados pela busca ativa) x 100"],
  [/alcancados pela busca ativa/, "(Nº de estudantes infrequentes ou evadidos alcançados pela busca ativa / Nº total de estudantes infrequentes ou evadidos) x 100"],
  [/presenca inferior a 75/, "(Nº de estudantes de EPT com presença inferior a 75% / Nº total de estudantes de EPT matriculados) x 100"],
  [/frequencia media inferior a 90/, "(Nº de escolas com frequência média inferior a 90% / Nº total de escolas acompanhadas) x 100"],
  [/frequencia registrada no sistema/, "(Nº de escolas com frequência registrada no sistema no prazo / Nº total de escolas acompanhadas) x 100"],
  [/vagas da formacao preenchidas/, "(Nº de vagas da formação preenchidas / Nº total de vagas da formação ofertadas) x 100"],
  [/variacao da proficiencia media dos estudantes de ept/, "Proficiência média na avaliação regular do ciclo atual − proficiência média do ciclo anterior (LP e MT)"],
  [/participaram da avaliacao regular/, "(Nº de estudantes que participaram da avaliação regular / Nº de estudantes previstos) x 100"],
  [/plano de acao elaborado/, "(Nº de escolas com oferta de EPT com plano de ação elaborado / Nº total de escolas com oferta de EPT) x 100"],
  [/sinaept/, "(Nº de cursos técnicos com resultado satisfatório no Sinaept / Nº total de cursos técnicos avaliados) x 100"],
  [/ciclo da avaliacao nacional/, "(Nº de cursos e estudantes elegíveis que participaram do ciclo / Nº total de cursos e estudantes elegíveis) x 100"],
  [/proficiencia adequada/, "(Nº de estudantes com proficiência adequada na avaliação do projeto / Nº total de estudantes avaliados) x 100"],
  [/realizaram a avaliacao do projeto/, "(Nº de estudantes que realizaram a avaliação do projeto / Nº de estudantes previstos) x 100"],
  [/variacao da proficiencia media entre/, "Proficiência média na avaliação final − proficiência média na avaliação diagnóstica"],
  [/avanco da rede na proficiencia/, "(Proficiência média da rede no ciclo atual − proficiência média do ciclo anterior) / proficiência média do ciclo anterior x 100"],
  [/turmas com avanco/, "(Nº de turmas com avanço na proficiência entre a avaliação diagnóstica e a final / Nº total de turmas avaliadas) x 100"],
  [/avaliacao dos professores sobre os materiais/, "Soma das notas dos professores sobre os materiais didáticos / Nº total de respondentes"],
  [/material do professor/, "(Nº de respostas positivas sobre o material do professor / Nº total de respostas válidas) x 100"],
  [/material do estudante/, "(Nº de respostas positivas sobre o material do estudante / Nº total de respostas válidas) x 100"],
  [/aplicaveis em sala/, "(Nº de professores que consideram os materiais aplicáveis em sala de aula / Nº total de professores respondentes) x 100"],
  [/proficiencia media em lp/, "Proficiência média em Língua Portuguesa das etapas do projeto na avaliação estadual"],
  [/proficiencia media em mt/, "Proficiência média em Matemática das etapas do projeto na avaliação estadual"],
  [/abaixo do basico em lp/, "(Nº de estudantes abaixo do básico em LP / Nº total de estudantes avaliados em LP) x 100"],
  [/abaixo do basico em mt/, "(Nº de estudantes abaixo do básico em MT / Nº total de estudantes avaliados em MT) x 100"],
  [/leitores fluentes/, "(Nº de estudantes classificados como leitores fluentes / Nº total de estudantes avaliados na fluência leitora) x 100"],
  [/alfabetizados na idade certa/, "Indicador Criança Alfabetizada do CNCA: (Nº de estudantes do 2º ano alfabetizados / Nº total de estudantes do 2º ano avaliados) x 100"],
  [/plano estrategico com execucao em dia/, "(Nº de projetos e iniciativas com execução em dia / Nº total de projetos e iniciativas do plano estratégico) x 100"],
  [/ficha de projeto/, "(Nº de projetos priorizados com ficha formalizada / Nº total de projetos priorizados) x 100"],
  [/instancias de governanca/, "(Nº de fóruns e ritos de governança realizados conforme o calendário / Nº total previsto no calendário) x 100"],
  [/cronograma revisado no mes/, "(Nº de projetos com cronograma revisado no mês / Nº total de projetos ativos) x 100"],
  [/processos redesenhados implantados/, "(Nº de processos redesenhados implantados na rotina do parceiro / Nº total de processos redesenhados) x 100"],
  [/processos criticos mapeados/, "(Nº de processos críticos mapeados e validados / Nº total de processos críticos previstos) x 100"],
  [/tempo medio do processo/, "(Tempo médio do processo depois do redesenho − tempo médio antes) / tempo médio antes x 100"],
  [/ferramentas de gestao entregues em uso/, "(Nº de ferramentas entregues em uso regular, atualizadas no período / Nº total de ferramentas entregues) x 100"],
  [/ferramentas previstas entregues/, "(Nº de ferramentas entregues e validadas no cronograma / Nº total de ferramentas previstas) x 100"],
  [/base de dados estruturada/, "(Nº de indicadores das ferramentas com base de dados estruturada / Nº total de indicadores das ferramentas) x 100"],
  [/usuarios-chave/, "(Nº de usuários-chave treinados / Nº total de usuários-chave previstos) x 100"],
  [/metas do ciclo cumpridas/, "(Nº de projetos e iniciativas acompanhados com metas do ciclo cumpridas / Nº total de projetos e iniciativas acompanhados) x 100"],
  [/ritos de acompanhamento/, "(Nº de ritos de acompanhamento realizados no ciclo / Nº de ritos previstos no ciclo) x 100"],
  [/desvios identificados/, "(Nº de desvios com encaminhamento definido no ciclo / Nº total de desvios identificados no ciclo) x 100"],
  [/relatorios de ciclo/, "(Nº de relatórios de ciclo entregues no prazo / Nº total de relatórios de ciclo previstos) x 100"],
  [/recomendacoes de ajuste adotadas|recomendacoes da avaliacao adotadas/, "(Nº de recomendações adotadas pelo parceiro / Nº total de recomendações apresentadas) x 100"],
  [/recomendacoes apresentadas no prazo/, "(Nº de recomendações apresentadas no prazo do ciclo / Nº total de recomendações previstas no ciclo) x 100"],
  [/minutas normativas entregues/, "(Nº de minutas encaminhadas ou publicadas pelo parceiro / Nº total de minutas entregues) x 100"],
  [/minutas validadas/, "(Nº de minutas validadas pelas áreas técnica e jurídica / Nº total de minutas entregues) x 100"],
  [/nota tecnica/, "(Nº de minutas com nota técnica de viabilidade jurídica e de impacto financeiro / Nº total de minutas entregues) x 100"],
  [/atos normativos vigentes/, "(Nº de atos normativos levantados e classificados / Nº total de atos normativos vigentes no escopo) x 100"],
  [/achados prioritarios/, "(Nº de achados prioritários incorporados às decisões ou ao plano de ação / Nº total de achados prioritários) x 100"],
  [/atores-chave/, "(Nº de atores-chave consultados / Nº de atores-chave previstos) x 100"],
  [/etapas do diagnostico/, "(Nº de etapas do diagnóstico concluídas no cronograma / Nº total de etapas previstas) x 100"],
  [/produtos de diagnostico aceitos/, "(Nº de produtos de diagnóstico aceitos sem revisão estrutural / Nº total de produtos de diagnóstico entregues) x 100"],
  [/oportunidades e alternativas/, "(Nº de oportunidades e alternativas adotadas ou em implementação / Nº total de oportunidades e alternativas estruturadas no estudo) x 100"],
  [/bases de dados previstas/, "(Nº de bases de dados integradas e analisadas / Nº total de bases de dados previstas) x 100"],
  [/hipoteses e cenarios/, "(Nº de hipóteses e cenários testados ou simulados / Nº total de hipóteses e cenários previstos) x 100"],
  [/estudos aceitos/, "(Nº de estudos aceitos sem revisão estrutural / Nº total de estudos entregues) x 100"],
  [/taxa de adocao/, "(Nº de usuários-alvo que usam a solução com a frequência esperada / Nº total de usuários-alvo) x 100"],
  [/metricas de uso definidas/, "(Nº de métricas de uso com coleta disponível / Nº total de métricas de uso definidas) x 100"],
  [/metricas segmentadas/, "(Nº de perfis ou unidades com métricas segmentadas analisadas / Nº total de perfis ou unidades) x 100"],
  [/ajustes recomendados no relatorio/, "(Nº de ajustes recomendados implementados na solução / Nº total de ajustes recomendados no relatório avaliativo) x 100"],
  [/gargalos/, "(Nº de gargalos e pontos de abandono com recomendação de ajuste / Nº total de gargalos e pontos de abandono identificados) x 100"],
  [/funcionalidades e modulos/, "(Nº de funcionalidades e módulos validados e em produção / Nº total de funcionalidades e módulos previstos) x 100"],
  [/requisitos validados/, "(Nº de requisitos validados pela alta gestão / Nº total de requisitos levantados) x 100"],
  [/acuracia/, "(Nº de casos classificados corretamente nos testes de validação / Nº total de casos testados) x 100"],
  [/plano de sustentabilidade/, "100% quando o plano de sustentabilidade é aprovado pelo parceiro; 0% quando não é"],
  [/etapas da metodologia de avaliacao/, "(Nº de etapas da metodologia de avaliação implementadas / Nº total de etapas previstas) x 100"],
  [/unidades ou fontes previstas/, "(Nº de unidades ou fontes com coleta concluída / Nº total de unidades ou fontes previstas) x 100"],
  [/registros da base de avaliacao/, "(Nº de registros validados sem inconsistência / Nº total de registros da base de avaliação) x 100"],
  [/aplicam o conteudo na rotina/, "(Nº de cursistas da amostra com evidência de aplicação na rotina de trabalho / Nº total de cursistas da amostra acompanhada) x 100"],
  [/taxa de permanencia/, "(Nº de estudantes matriculados sem abandono até o fim da etapa ou ciclo / Nº total de estudantes matriculados) x 100"],
  [/registros de frequencia e de resultados/, "(Nº de turmas com registros de frequência e resultados sem pendência no sistema / Nº total de turmas) x 100"],
  [/turmas previstas formadas/, "(Nº de turmas formadas / Nº de turmas previstas) x 100"],
  [/turmas formadas em funcionamento/, "(Nº de turmas ativas / Nº de turmas formadas) x 100"],
];
const COLETAS: [RegExp, string][] = [
  [/nps|avaliam|satisfacao|nota media de avaliacao|consideram|relevancia/, "Formulário"],
  [/\britos\b|instancias de governanca/, "Registro em ata"],
  [/minutas|nota tecnica|atos normativos|planos ou evidencias|produtos de diagnostico|estudos aceitos|ficha de projeto|relatorios de ciclo|plano de sustentabilidade|plano de acao|recomendacoes|achados/, "Análise documental"],
];

export function formulaPadrao(nome: string): string {
  const k = n(nome);
  for (const [r, f] of FORMULAS) if (r.test(k)) return f;
  const p = nome.match(/^(?:%|percentual)\s+(d[aeo]s?)\s+(.+)$/i);
  return p ? `(Nº ${p[1]} ${p[2]} / Nº total de referência) x 100` : '';
}
export function coletaPadrao(nome: string): string {
  const k = n(nome);
  for (const [r, f] of COLETAS) if (r.test(k)) return f;
  return 'Relatório';
}

/** Texto da Descrição do KR/KPI. Usa o modelo da Base (com {meta}) quando houver. */
export function descricaoPadrao(nome: string, meta: string, unidade: string, polaridade: string, modelo = ''): string {
  const perc = unidade === 'Porcentagem' || /^(%|percentual|taxa)/i.test(nome.trim());
  const m = meta.trim() ? (perc ? `${meta.trim()}%` : meta.trim()) : '[meta a definir]';
  if (modelo.trim()) return modelo.replace(/\{meta\}/gi, m);
  const limpo = nome.replace(/\s*\((menor é melhor)\)\s*/i, ' ').trim();
  const p = limpo.match(/^(?:%|percentual)\s+(d[aeo]s?)\s+(.+)$/i);
  const q = limpo.match(/^quantidade\s+de\s+(.+)$/i);
  const menos = /menos/i.test(polaridade);
  if (p) return menos ? `Manter em até ${m} o percentual ${p[1]} ${p[2]} até o final do projeto` : `Alcançar ${m} ${p[1]} ${p[2]} até o final do projeto`;
  if (q) return `Alcançar ${m} ${q[1]} até o final do projeto`;
  const t = /^[A-ZÀ-Ú]{2}/.test(limpo) ? limpo : limpo.charAt(0).toLowerCase() + limpo.slice(1);
  return menos ? `Manter ${t} em até ${m} até o final do projeto` : `Alcançar ${m} em ${t} até o final do projeto`;
}

const MESES: Record<string, number> = { Mensal: 1, Bimestral: 2, Trimestral: 3, Semestral: 6, Anual: 12 };
/** Quantidade de medições no projeto pela temporalidade e pelos meses de execução (vazio se faltar um dos dois). */
export function qtdMedicoes(temporalidade: string, meses: number | null): number | null {
  const p = MESES[temporalidade];
  if (!p || !meses || meses <= 0) return null;
  return Math.max(1, Math.floor(meses / p));
}

/** Prazos das medições: a cada período da temporalidade, contados do início da execução (AAAA-MM-DD). */
export function prazosPadrao(inicio: string, temporalidade: string, meses: number | null): string[] {
  const p = MESES[temporalidade];
  const n = qtdMedicoes(temporalidade, meses);
  if (!p || !n || !/^\d{4}-\d{2}-\d{2}$/.test(inicio)) return [];
  const [a, m, d] = inicio.split('-').map(Number);
  const out: string[] = [];
  for (let k = 1; k <= n; k++) {
    const x = new Date(Date.UTC(a, m - 1 + k * p, d));
    if (x.getUTCDate() !== d) x.setUTCDate(0); // fim do mês quando o dia não existe
    out.push(x.toISOString().slice(0, 10));
  }
  return out;
}
