# Calculadora de Riscos v3 (app 12688939)

Junta os Vibes Motor Riscos (10541725) e Revisão e Tratamento (10535515). Versão live v2 (21192222), feature 131524670 (na v1 20051458 era 129025711).
Aba no quadro 09.1 Projetos (18439788380), view 291918923. Hospedagem: CDN do monday desde a v2 (dez/2026), sem servidor no monday code. URL: https://v6acf2793d189649d0b6f42c1ff791fce.cdn2.monday.app. O app roda no navegador com o login de quem usa; as createServerFn rodam no próprio navegador (src/shims/react-start-client.ts). A pasta server/ e o script build:server ficaram só como histórico.
Quadros: 09.1 Projetos 18439788380, 09.2 Base de Riscos 18439788427, 09.3 Metodologia 18439788479, 09.4 Riscos do Projeto 18439788527 (em src/generated/lib/engineData.js).

Build e publicação:
```
npm i --legacy-peer-deps
npx vite build                       # gera deploy/public
mapps code:push -c -a 12688939 -i 21192222 -f -d deploy/public
printf '\n' | mapps app-features:build -a 12688939 -i 21192222 -d 131524670 -t monday_code_cdn --customUrl=/
```
O script de migração dos dados para os quadros v3 (migrar.py) foi de uso único e não está aqui.
