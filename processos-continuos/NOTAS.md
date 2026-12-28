# Processos Contínuos (app 12949696)

Cria todo mês, no 1º dia útil, as atividades recorrentes do quadro 01.01 Mapa de Atividades (18410386296) a partir dos itens do grupo "Modelos de Processos Contínuos" (group_mm9pbsz7).

- Versão v2 21284028 (live; v1 21133234 desativada), feature 131730122, aba 295286097 no 01.01. A v2 tem também a feature 131730132 e o escopo updates:write, sobras de um teste, sem uso. URL de retorno do OAuth já cadastrada no manifest.
- Servidor: https://f91c5-service-29669755-a58bc2d8.us.monday.app
- Variáveis no monday code: CLIENT_SECRET, CRON_KEY. Leitura e rotina agendada usam o token OAuth do app (autorizar em /oauth/start); o botão "Gerar mês agora" grava pelo login de quem clica (relay).
- Agendamento `geracaomensal`: `0 10 1-7 * 1-5` (UTC, 7h em Brasília), rota /mensal. O código só gera quando o dia é o 1º dia útil do mês (fins de semana e feriados nacionais, incluindo Carnaval e Corpus Christi, são pulados).

## Como funciona

- Modelo: item com nome "[MODELO] Nome". Copia Responsável, Frente, Prioridade, Categoria, Estag e Acompanhamento.
- Subitens do modelo: colunas "Início (dia útil do mês)" (numeric_mm9p7tk8) e "Duração (dias úteis)" (numeric_mm9pkz1m). Sem esses valores o subitem é criado sem data.
- Nome da etapa pode usar {mes} e {proximo}, trocados pelo nome do mês gerado e do seguinte (ex.: "Lote 1 - Enviar contratações de {mes}").
- Item criado: "Nome [Mês-AA]" no grupo Mapa de Atividades (group_mky7j38t), status "A iniciar", cronograma do pai = menor início até maior fim dos subitens.
- Não duplica: se já existir item com o mesmo nome no quadro, pula.
- Geração manual em partes: a requisição é cortada em cerca de 1 minuto, então GerarMes trabalha por até 25 s e devolve `incompleto`; a tela chama de novo até terminar. A coleção `geracoes` guarda o andamento e permite retomar uma atividade interrompida só com os subitens que faltam.
- Edição pela aba: o lápis de cada cartão edita nome do modelo, nome das etapas, início e fim (convertidos em dia útil e duração), adiciona e exclui etapas (src/generated/server/edicao.ts). Só altera itens do grupo de modelos; grava pelo login de quem usa. Botão "Novo processo" cria um modelo vazio.
- Colaboradores: na edição, "Colaboradores da atividade" põe a pessoa na coluna Pessoa de todas as etapas do modelo (ex.: relatório mensal com os 3); em cada etapa dá para tirar ou pôr a pessoa só nela. A geração copia a coluna Pessoa de cada subitem. A coluna Responsável do pai aceita só 1 pessoa e não é alterada pelo app. Lista de usuários: ListarUsuarios (users non_guests ativos).
- Constantes (quadro, grupos, colunas) em src/generated/server/geracao.ts.

## Build

`npm i --legacy-peer-deps && npm run build`, depois `cd deploy && npm i --package-lock-only`, e `mapps code:push -a 12949696 -i <versão> -d deploy` (com `-f` depois de promovido).
