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
