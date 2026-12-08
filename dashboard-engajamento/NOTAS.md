# Dashboard de Engajamento (app 12685411)

Origem: Vibe 10555564. Servidor: https://fe29b-service-29669755-e1dd88e7.us.monday.app (Document DB do monday code).

Variáveis no monday code: CLIENT_SECRET, MONDAY_API_TOKEN, CRON_KEY.
Agendamentos: consolidacaosemanal (segunda 14h10 de Brasília, cron 10 17 * * 1, /mndy-cronjob/weekly) e acessosdiarios (sem efeito desde 13/11/2026).

Visualização (aba do app): "Dashboard de Engajamento", view 294294344 no quadro Relatórios dos projetos - Monday (18420326098), feature 128993330. Desde 27/11/2026; antes ficava no quadro 18439727709.

Abas: Engajamento (só pessoas em equipe de projeto), DGPE (todos, por departamento), Painel do Gerente, Comunicação, Meu Perfil, Base, Atualizar Painel.

Nomenclatura semanal: Engajado (desde 01/12/2026: último acesso nos 7 dias antes do dia da atualização, a Date do grupo, contando o próprio dia; antes era acesso dentro da semana), Desengajado (mais de 7 dias sem acesso), Inativo (mais de 30 dias ou nunca acessou), Afastado. Dia padrão da análise: segunda à tarde, sobre a semana anterior (domingo a sábado).

APUS, atualizações e % de usuários engajados por projeto e semana: lidos do quadro Relatórios dos projetos (18420326098), grupo Equipes - Por Semana (histórico completo), semana pela coluna Semana de referência (lista suspensa dropdown_mm9ke0jf, desde a semana 40; a antiga de status fica como reserva), com Mínimo esperado de atualizações e GAP de atualizações (fórmulas do quadro), todos os projetos (o recorte de ativos é feito no navegador pelo status de cada semana); cache de 30 min na coleção apus_cache, documento v6 (server/apus.ts). O gráfico Engajamento geral por gerente usa esse histórico. APUS = fórmula do quadro, (atualizações acumuladas ÷ usuários) ÷ semanas na plataforma; mínimo esperado 1, máximo 2. Aparece na aba Comunicação e, filtrado pelos projetos do gerente, no Painel do Gerente.

Comunicação: semana de domingo a sábado, com o número "Semana N" dos grupos do quadro Análise de Engajamento (18436474473), lido de base_week_status. Linhas na coleção comm_weeks_v2 e no quadro 18439727709, um grupo por semana. Código em server/communication.ts e src/generated/server/communication.ts.

OAuth: o servidor usa o token OAuth do app guardado no banco (coleção app_oauth), autorizado uma vez por um admin em https://live1-service-29669755-e1dd88e7.us.monday.app/oauth/start; redirect URL cadastrada no Developer Center: https://live1-service-29669755-e1dd88e7.us.monday.app/oauth/callback. Situação em .../oauth/status. Versão v2 (20379920) criada em 18/11/2026 com os escopos do OAuth (v1 20036795 ficou bloqueada); publicar com -i 20379920. MONDAY_API_TOKEN fica só como reserva enquanto o app não estiver autorizado.

Gravações: toda mutation pedida por uma função chamada pela tela é executada no navegador de quem usa o app (server/relay.ts + src/shims/react-start-client.ts, coleção app_mutacoes), então fica no nome dessa pessoa e ninguém precisa de token. Agendamentos e rotinas que continuam depois da resposta gravam com o token OAuth do app.


Ajustes de 01/12/2026:
- Status e gerente por semana (server/projectHistory.ts, lib/projectWeekStatus.ts): a cada atualização semanal (applyWeekToBase) o app grava em project_week_snapshots o status e o Gerente atual de cada projeto do Histórico de Projetos (18399249920). Semana sem registro: status pela última data de status até o sábado da semana (colunas Em execução, Em encerramento, Pausado etc. do Histórico) e gerente pela coluna Gerente Real do quadro Relatórios dos projetos naquela semana. O engajamento por gerente (gráfico da aba Engajamento e Painel do Gerente) só conta projetos-semana Em execução, para o gerente daquela semana.
- Painel do Gerente: card Engajamento semana a semana, consolidado com as semanas usadas, lista de afastamentos e APUS acompanhando a semana ou o período escolhido.
- Filtros sincronizados: a semana (ou período) escolhida na aba define as semanas do APUS, do gráfico Engajamento geral por gerente e dos afastamentos (com opção Todas as semanas). Na Comunicação, o APUS segue a semana escolhida.
- Comunicação por projeto: colunas Mínimo esperado e GAP, e gráfico GAP de atualizações.
- Afastamentos: a semana sai da conta quando o afastamento cobre todos os dias úteis dela (segunda a sexta); conferência pelo sábado da semana, não pela data da análise.
- Equipe da semana: na atualização semanal, a equipe de cada pessoa é só a do CSV daquela atualização (vazia fica vazia), quando o CSV tem coluna de equipe.
- Abas Engajamento e DGPE: card de destaque (azul) no topo.
- Filtros padrão para todos (src/generated/server/sharedView.ts, coleção shared_view): administradores do monday (ou o dono) usam "Aplicar estes filtros para todos" nas abas Engajamento, DGPE e Painel do Gerente. Grava visão (semanal, mensal...), período, semana (a mais recente fica como "latest") e os filtros de projeto e departamento das abas. Cada pessoa recebe esses filtros ao abrir o app e pode mudar só na própria tela; "Remover padrão" apaga.
- Histórico estático (01/12/2026): o app não filtra mais projetos pelo status atual. Em cada semana vale o status daquela semana (registro da atualização ou datas de status do Histórico de Projetos), na Base (buildWeeks com statusAt, useStoredEngagement) e no APUS (apusRowStatus). Projeto hoje Finalizado, Pausado ou em Pagamento pendente continua nas semanas em que estava Em planejamento, Em execução ou Em encerramento. O servidor passou a mandar todos os projetos na leitura da Base (storage.ts, getStoredEngagement).
- Filtro de status do projeto na semana (components/StatusPicker.tsx): vale para a aba inteira no Engajamento (padrão: os três ativos), no Painel do Gerente (padrão: Em execução) e no APUS da Comunicação (padrão: os três). O gráfico Engajamento geral por gerente tem o próprio filtro (padrão: Em execução).
- Afastados invisíveis (01/12/2026): quem está afastado na semana não entra no total de pessoas nem no percentual (cards, faixas e projetos); aparece só no número de Afastados.
- Engajamento geral por gerente (01/12/2026): abaixo do gráfico, tabela com as linhas do quadro Relatórios dos projetos que formam cada média (Elemento, Semana de referência, Status na semana, # usuários engajados, Usuários totais, %); clicar numa barra mostra só aquele gerente.
- Status da semana no APUS (01/12/2026): vale primeiro o Status Real gravado na própria linha do grupo Equipes - Por Semana (fixo por semana, igual ao filtro do relatório); sem ele, registro da atualização e datas do Histórico.
- Nunca logaram (01/12/2026): o Atualizar Painel grava os convites pendentes do CSV ("Pendentes - ainda não participantes") na coleção week_pending_users, por semana; a aba DGPE mostra o card "Nunca logaram" por departamento, fora do total e dos inativos.

## Cobrança de Medições (segunda aba do mesmo app, desde 07/12/2026)

Versão v3 21285096 (live), features 131732614 (Dashboard, /) e 131732615 (Cobrança de Medições, /cobranca). Aba 295855121 no Portfólio de Projetos V2 (18440224008, Coordenação de Monitoramento). Escopo novo: updates:write. Manifest exportado da versão live em manifest.json.

Código: src/generated/server/cobranca.ts (rotina), cobrancaPainel.ts (funções da tela), src/generated/AppCobranca.tsx. O src/main.tsx escolhe a tela pelo caminho (/cobranca).

- Agendamento `cobrancamedicoes`: `0 10-23 * * 1-5` (UTC, de hora em hora das 7h às 20h de Brasília), rota /cobranca, job `cobranca`. O job só roda na hora escolhida na tela (cob_config.hora, padrão 17h), uma vez por dia útil; nas outras horas sai sem gravar nada.
- Projetos: Histórico de Projetos (18399249920), status Em execução, Em encerramento e Pagamento pendente (Pausado e em planejamento ficam de fora). Quadro pelo link em "Quadro do projeto" (link_mm1sc0k6); projetos com o mesmo quadro são unidos. Gerente pelo "E-mail do gerente" (email_mm90t3f1) e pelo nome em "Gerente atual" (dropdown_mm15b621), comparando com os usuários da conta.
- No quadro do projeto: grupos com "Medição" no nome; colunas achadas pelo título: Prazo de Medição, Status Medição, Responsável, Indicador Vinculado.
- Cobra toda medição que não está Concluída nem Cancelada: véspera (último dia útil antes do prazo), dia do prazo, 1º dia útil de atraso e depois reforço a cada N dias úteis (cob_config.reforcoDias, padrão 5). O reforço conta a partir do último comentário, ou da última resposta/atualização de outra pessoa no item, ou da mudança de status, o que for mais recente. Prazo em branco a cada N dias (brancoDias, padrão 14). Marca responsável e gerente sem repetir.
- Envio manual (padrão, antes "modo teste"): a rotina só grava a prévia; o texto depois da saudação pode ser editado na tela antes do envio. As menções ficam só na saudação (sem mentions_list, que notificava duas vezes). Na tela, um admin marca os comentários (por item, por projeto ou todos os exibidos) e clica em Confirmar envio: o job `cobranca-envio` confere o status de cada item de novo, posta com create_update e mentions_list e grava em cob_avisos_enviados para não repetir. Só envia prévia do próprio dia.
- Modo envio automático (liga pela tela): a rotina das 17h posta sem confirmação.
- Tela: régua clicável por situação (Sem prazo, Em atraso, Vence hoje, Véspera), busca por projeto, item, indicador ou pessoa, filtro de quadros, lista agrupada por projeto com o texto de cada comentário.
- Autorização própria: /oauth/start?alvo=cobranca (app_oauth, _id token_cobranca). Sem ela, usa o token principal do app. Quem autoriza é o autor dos comentários e precisa ser admin e ter acesso aos quadros dos projetos.
- Quadros analisados (cob_config.quadros): vazio = projetos ativos do Histórico pelo link; com IDs = só esses quadros, e o gerente vem do Histórico pelo código do projeto (Código do Projeto, text_mm1ask76) encontrado no nome do quadro.
- Valor Apurado preenchido com Status Medição aberto: aviso próprio (tipo valor), repetido a cada N dias úteis. Com valor preenchido não há cobrança de prazo.
- Coleções: cob_config, cob_execucoes (últimas 30), cob_avisos_enviados, cob_envios.
- Quem pode enviar, editar e configurar: admins da conta e membros da equipe Monitoramento (team 1359403).

## Motor de Indicadores (terceira aba do mesmo app, desde 08/12/2026)

Versão v4 21325857 (live), features 131823397 (Dashboard, /), 131823398 (Cobrança, /cobranca) e 131823399 (Motor de Indicadores, /indicadores). Aba 295992432 no quadro 18440224008 (Coordenação de Monitoramento). Sem escopo novo.

Código: src/generated/server/indicadores.ts (leituras e rascunho), src/generated/lib/motorIndicadores.ts (motor e diagnóstico, sem IA, roda no navegador), src/generated/AppIndicadores.tsx (tela), src/generated/lib/catalogoInicial.json (carga inicial dos mapas de dez/2026).

- Catálogo em dois quadros da Coordenação de Monitoramento, editáveis sem publicar o app (cache de 1 min no servidor; o botão de recarregar limpa):
  - Base de Indicadores (18443226845): um grupo por eixo (FC, EPT, ALFA, GEGP, EJA); colunas codigo, eixo, objetivo (código do objetivo, ex. FC-O1), bloco (KR/KPI), kr_vinculado (código do KR), meta, meta_texto, unidade, polaridade, modalidade (Ambos, Presencial, EaD, Não se aplica), temporalidade, formula, orientacoes, situacao, ativo (Não tira do motor), ordem.
  - Regras do Motor de Indicadores (18443226847): grupos Eixos (objetivo geral), Objetivos (codigo, eixo, texto, modelo editável, tipologia, ativo, ordem) e Parâmetros (Máximo de objetivos por projeto, Máximo de KPIs por KR, Mínimo de KPIs por KR, coluna valor).
  - Leitura com a autorização da cobrança (workspace fechado); sem ela, token OAuth do app.
- Carga inicial: com os dois quadros vazios a aba mostra "Fazer a carga inicial", que grava pelo navegador de quem clica os 5 eixos, 27 objetivos, 171 indicadores e 3 parâmetros (mapas FC V3, EPT V2, ALFA V3, GE-GP V2, EJA V2). Os KRs foram renumerados em sequência por eixo; KPIs ficam como KRn.k pela ordem do mapa.
- Projetos: Histórico de Projetos (18399249920), todos com link em "Quadro do projeto"; "meu" pelo E-mail do gerente ou pelo nome em Gerente atual (primeiro e último nome). Cache de 5 min.
- Quadro do projeto: grupo de indicadores pelo título (Indicador ou Indicadores; senão o primeiro com "indicador" sem "medição"); colunas pelo título: Tipo de indicador, Objetivo, Unidade, Meta, Temporalidade, Polaridade, KR vinculado, Fórmula de cálculo, Descrição do KR/KPI, Forma de Coleta.
- Formulário (gerente): eixo, objetivos adotados com o texto editável (modelo com colchetes em FC e ALFA), modalidade da formação (só quando algum indicador depende dela) e observações. Rascunho salvo sozinho na coleção ind_formularios (por item do Histórico).
- Regras do motor: entram todos os KRs dos objetivos escolhidos; KPI de modalidade Presencial só com Presencial ou Híbrido, EaD só com EaD ou Híbrido; por KR, marca os primeiros KPIs até o máximo (os demais ficam desmarcados, para trocar); indicador com nome equivalente no quadro (semelhança >= 0,75) fica como "já existe" e não é criado. Avisos: eixo e objetivos obrigatórios, modalidade quando necessária, colchetes no texto do objetivo, mínimo e máximo de KPIs por KR, KPIs marcados com KR desmarcado, metas em branco.
- Criação: pelo navegador de quem clica (login da pessoa), no grupo Indicador do quadro do projeto, KR antes dos seus KPIs, com create_labels_if_missing; KPI recebe o KR vinculado (relação). Registro em ind_criacoes.
- Diagnóstico: para cada indicador do quadro, alertas de tipo, KR sem KPI, mais KPIs que o limite, KPI sem KR vinculado, KR em número absoluto, sem meta, sem polaridade, sem fórmula, sem temporalidade, equivalente no catálogo (semelhança >= 0,5, preferindo o eixo escolhido), fora do catálogo e bloco diferente do catálogo; e KRs dos objetivos escolhidos sem equivalente no quadro.
