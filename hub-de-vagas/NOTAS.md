# Hub de Vagas / Gestão de RPC (app 12694654)

Origem: Vibe 10550576 (só front). Versão live v2 (21136059), feature 131397191, aba 292018430 no quadro 18427417720.
Hospedado no CDN do monday (sem servidor no monday code desde 03/12/2026, para liberar vaga do limite de 10 apps): https://vca3f0c33f1855fc4e0ab2c755b77ebdb.cdn2.monday.app
Fim do TAP lido do grupo Equipe dos quadros [PLAN] (coluna date_mm5h8qx4), em src/generated/lib/tap.js.

Build: `npm i --legacy-peer-deps && npm run build`; publicar só a tela com `mapps code:push -a 12694654 -i <versão> -d deploy/public -c -f` (CDN). Não usar push sem -c: recria o servidor e ocupa vaga no monday code.
