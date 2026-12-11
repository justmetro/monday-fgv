# Hub de Vagas / Gestão de RPC (app 12694654)

Origem: Vibe 10550576 (só front). Versão live v2 (21136059), feature 131397191, aba 292018430 no quadro 18427417720.
Hospedado no CDN do monday (sem servidor no monday code desde 03/12/2026, para liberar vaga do limite de 10 apps): https://vca3f0c33f1855fc4e0ab2c755b77ebdb.cdn2.monday.app
Fim do TAP lido do grupo Equipe dos quadros [PLAN] (coluna date_mm5h8qx4), em src/generated/lib/tap.js.

Build: `npm i --legacy-peer-deps && npm run build`; publicar só a tela com `mapps code:push -a 12694654 -i <versão> -d deploy/public -c -f` (CDN). Não usar push sem -c: recria o servidor e ocupa vaga no monday code.

Reestruturação do quadro em 10/12/2026: colunas de texto viraram "(texto antigo)" e entraram dropdowns com o título original (Projeto, Gerente de Origem, Papel de Origem, Gerente de Projetos (Destino) etc.); Eixo virou "Frente de Atuação", Modalidade de Contratação virou "Vínculo (Vaga)", Data de Início Prevista ganhou "(TAP)"; Cargo / Papel e Prioridade da Vaga foram excluídas. A tela ficava preta. Correção em src/shims/BoardSDK.js (PINS): as chaves do app ficam presas aos IDs das colunas, vale o primeiro ID com valor (dropdown novo, depois o texto antigo) e listas de dropdown viram texto. src/main.jsx ganhou um Guard que mostra o erro em vez de tela preta.
