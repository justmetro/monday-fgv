# Hub de Vagas / Gestão de RPC (app 12694654)

Origem: Vibe 10550576 (só front). Versão live v2 (21136059), feature 131397191, aba 292018430 no quadro 18427417720.
Hospedado no CDN do monday (sem servidor no monday code desde 03/12/2026, para liberar vaga do limite de 10 apps): https://vca3f0c33f1855fc4e0ab2c755b77ebdb.cdn2.monday.app
Fim do TAP lido do grupo Equipe dos quadros [PLAN] (coluna date_mm5h8qx4), em src/generated/lib/tap.js.

Build: `npm i --legacy-peer-deps && npm run build`; publicar só a tela com `mapps code:push -a 12694654 -i <versão> -d deploy/public -c -f` (CDN). Não usar push sem -c: recria o servidor e ocupa vaga no monday code.

Reestruturação do quadro em 10/12/2026: colunas de texto viraram "(texto antigo)" e entraram dropdowns com o título original (Projeto, Gerente de Origem, Papel de Origem, Gerente de Projetos (Destino) etc.); Eixo virou "Frente de Atuação", Modalidade de Contratação virou "Vínculo (Vaga)", Data de Início Prevista ganhou "(TAP)"; Cargo / Papel e Prioridade da Vaga foram excluídas. A tela ficava preta. Correção em src/shims/BoardSDK.js (PINS): as chaves do app ficam presas aos IDs das colunas, vale o primeiro ID com valor (dropdown novo, depois o texto antigo) e listas de dropdown viram texto. src/main.jsx ganhou um Guard que mostra o erro em vez de tela preta.

Revisão de 11/12/2026:
- Progressões saíram do Hub (não busca mais o grupo PROGRESSÃO, sem métricas de progressão na comparação entre períodos, título sem "Progressão"). O grupo continua no quadro para o hub próprio do Arthur.
- Visão Geral: "Vagas abertas sem nenhum match" e "Vagas abertas sem data de início" ao lado de "Vagas atrasadas"; gráfico "Vagas atrasadas por mês" (mês da Data de Início Prevista, clique filtra Prazo = Atrasada + Mês de início previsto); tabela "Vagas × pessoas sem match" (components/OfertaDemanda.jsx) por família de área (campo ou inferida, mesma regra do Match Automático) ou UF; na tabela de mês de referência, clicar num número abre os projetos do mês.
- Vaga em aberto sem Data de Início Prevista: Prazo = "Sem data de início" (PRAZO_SEM_INICIO em lib/esteira.js), com seção própria no Ação hoje.
- Novos filtros: Com match, Mês de início previsto, Família de área (vagas); Disponível sem match, Família de área (perfis).
- Situação no TAP mostra o motivo quando não há situação (fora da janela de 15 dias, sem data de disponibilidade, processo encerrado). "Realocado(a)/Contratado(a)" passou a contar como processo encerrado.
- Diagnóstico do TAP (11/12): 22 quadros [PLAN] no workspace, 2 sem grupo Equipe; 50 das 214 linhas de Equipe são nomes genéricos (PESSOA A–E). Dos 52 perfis ativos, 25 aparecem em algum [PLAN] e nenhum tem Data de Saída preenchida; 27 não aparecem em nenhum [PLAN].

Revisão de 17/12/2026 (FC.03, retorno do Beto):
- Filtro global de vínculo (components/VinculoFilter.jsx, lib/vinculo.js): só CLT por padrão, caixas para RPA, PJ, Estágio, Bolsa e "Sem vínculo", com contagem de vagas e pessoas. Vagas usam "Vínculo (Vaga)" (color_mm6ddf0w), perfis usam "Vínculo" (color_mm6dw92). Vale para Ação hoje, Visão Geral, Vagas e Perfis; o Match Automático não usa o filtro.
- Separação por vínculo: linha "Por vínculo" sob Vagas em aberto, opção Vínculo na tabela Vagas × pessoas e agrupamento por Vínculo (Vaga) nas vagas.
- Cada caixa da Visão Geral ganhou uma legenda curta com a regra da situação.
- Vagas × pessoas em match: caixa "Vagas abertas com match" (com o número de pessoas em match) e colunas "Abertas com match" e "Pessoas em match" na tabela (pessoa em match = _emRodada).
- Pessoas por situação de desalocação: rótulos curtos e distintos, número em cima de cada barra e legenda abaixo.
- Perfis: coluna "Disponibilizado à SupGP" (campo dataSupgp), lida de "Data de envio para a SupGP" (date_mm6hhfkx, pin em BoardSDK.js). Hoje só o grupo Progressão tem essa data preenchida.

Revisão de 30/12/2026 (Data de Saída):
- Só 3 dos 26 quadros [PLAN] com grupo Equipe tinham Data de Saída. Quando a linha da pessoa não tem Data de Saída, o fim do TAP passa a ser a data de fim do projeto no 02.01 (18412010674): último produto previsto (date_mm5g69fd) e, sem ele, o fim da vigência contratual (timerange_mm6vw3pb). O projeto é casado pelo código (ex.: 2026/050) do nome do quadro [PLAN] com o nome do item no 02.01; com mais de um item no mesmo código, vale a data mais tardia. Em src/generated/lib/tap.js (fetchFimProjetos).
- A Data de Saída da pessoa continua valendo antes da data do projeto. Na página da pessoa, o Fim do TAP mostra "(fim do projeto no 02.01)" quando veio do projeto (campo _fimTapFonte).
- Se o 02.01 não puder ser lido, o Hub segue como antes, só com a Data de Saída.
