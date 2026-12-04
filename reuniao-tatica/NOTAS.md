# Reunião Tática de Monitoramento (app 12694561)

Gera o PPT da Reunião Tática, da Reunião SAE e da Reunião CDPE (abas), com dados do Levantamento de Produtos (18398687489) e do Quadro de Encaminhamentos.
Versão live v2 (21192223), feature 131524672 (na v1 20073495 era 129075138), aba "Gerar PPT" (view 292016137) no quadro 18439872031 (workspace 16137010).
Hospedagem: CDN do monday desde a v2 (dez/2026), sem servidor no monday code. URL: https://v98cdbbaf416f786b7366078cc57a8055.cdn2.monday.app. O modelo-base.pptx vai junto em deploy/public (vem de public/ no build) e o app busca ./modelo-base.pptx. A pasta server/ e o script build:server ficaram só como histórico.

Build e publicação:
```
npm i --legacy-peer-deps
npx vite build                       # gera deploy/public com o modelo-base.pptx
mapps code:push -c -a 12694561 -i 21192223 -f -d deploy/public
printf '\n' | mapps app-features:build -a 12694561 -i 21192223 -d 131524672 -t monday_code_cdn --customUrl=/
```
Teste local do motor: `npx tsx teste.ts '<parâmetros JSON>' saida.pptx` (precisa de token de leitura).
