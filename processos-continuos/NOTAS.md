# Processos Contínuos (app 12949696)

Cria todo mês, no 1º dia útil, as atividades recorrentes do quadro 01.01 Mapa de Atividades (18410386296) a partir dos itens do grupo "Modelos de Processos Contínuos" (group_mm9pbsz7).

- Versão v2 21284028 (live), features 131730122 (Processos Contínuos, /) e 131730132 (Cobrança de Medições, /cobranca). Aba 295286097 no 01.01 e aba 295850530 no Portfólio de Projetos V2 (18440224008). URL de retorno do OAuth já cadastrada no manifest. Escopos: boards:read, boards:write, me:read, users:read, updates:write.
- Servidor: https://b4474-service-29669755-a58bc2d8.us.monday.app
- Variáveis no monday code: CLIENT_SECRET, CRON_KEY. Leitura e rotina agendada usam o token OAuth do app (autorizar em /oauth/start); o botão "Gerar mês agora" grava pelo login de quem clica (relay).
- Agendamento `geracaomensal`: `0 10 1-7 * 1-5` (UTC, 7h em Brasília), rota /mensal. O código só gera quando o dia é o 1º dia útil do mês (fins de semana e feriados nacionais, incluindo Carnaval e Corpus Christi, são pulados).

## Como funciona

- Modelo: item com nome "[MODELO] Nome". Copia Responsável, Frente, Prioridade, Categoria, Estag e Acompanhamento.
- Subitens do modelo: colunas "Início (dia útil do mês)" (numeric_mm9p7tk8) e "Duração (dias úteis)" (numeric_mm9pkz1m). Sem esses valores o subitem é criado sem data.
- Item criado: "Nome [Mês-AA]" no grupo Mapa de Atividades (group_mky7j38t), status "A iniciar", cronograma do pai = menor início até maior fim dos subitens.
- Não duplica: se já existir item com o mesmo nome no quadro, pula.
- Edição pela aba: o lápis de cada cartão edita nome do modelo, nome das etapas, início e fim (convertidos em dia útil e duração), adiciona e exclui etapas (src/generated/server/edicao.ts). Só altera itens do grupo de modelos; grava pelo login de quem usa. Botão "Novo processo" cria um modelo vazio.
- Colaboradores: na edição, "Colaboradores da atividade" põe a pessoa na coluna Pessoa de todas as etapas do modelo (ex.: relatório mensal com os 3); em cada etapa dá para tirar ou pôr a pessoa só nela. A geração copia a coluna Pessoa de cada subitem. A coluna Responsável do pai aceita só 1 pessoa e não é alterada pelo app. Lista de usuários: ListarUsuarios (users non_guests ativos).
- Constantes (quadro, grupos, colunas) em src/generated/server/geracao.ts.

## Build

`npm i --legacy-peer-deps && npm run build`, depois `cd deploy && npm i --package-lock-only`, e `mapps code:push -a 12949696 -i <versão> -d deploy` (com `-f` depois de promovido).

## Cobrança de Medições (segunda aba do mesmo app)

Ficou neste app porque a conta já tem 10 apps com servidor no monday code. Código em src/generated/server/cobranca.ts (rotina), cobrancaPainel.ts (funções da tela) e src/generated/AppCobranca.tsx. O src/main.tsx escolhe a tela pelo caminho (/cobranca).

- Agendamento `cobrancamedicoes`: `0 20 * * 1-5` (UTC, 17h em Brasília), rota /cobranca, job `cobranca`. Pula fins de semana e feriados nacionais.
- Projetos: Histórico de Projetos (18399249920), status Em execução, Em encerramento e Pagamento pendente (Pausado e em planejamento ficam de fora). Quadro pelo link em "Quadro do projeto" (link_mm1sc0k6); projetos com o mesmo quadro são unidos. Gerente pelo "E-mail do gerente" (email_mm90t3f1) e pelo nome em "Gerente atual" (dropdown_mm15b621), comparando com os usuários da conta.
- No quadro do projeto: grupos com "Medição" no nome; colunas achadas pelo título: Prazo de Medição, Status Medição, Responsável, Indicador Vinculado.
- Cobra toda medição que não está Concluída nem Cancelada: véspera (último dia útil antes do prazo), dia do prazo, cada dia útil de atraso e prazo em branco a cada 14 dias. Marca responsável e gerente sem repetir.
- Modo teste (padrão): só grava a prévia. Modo ativo (só admin liga, pela tela): posta com create_update e mentions_list e grava em cob_avisos_enviados para não repetir.
- Autorização própria: /oauth/start?alvo=cobranca (guarda em app_oauth, _id token_cobranca). Sem ela, usa o token principal do app. Quem autoriza é o autor dos comentários e precisa ser admin e ter acesso aos quadros dos projetos.
- Coleções: cob_config, cob_execucoes (últimas 30), cob_avisos_enviados.
