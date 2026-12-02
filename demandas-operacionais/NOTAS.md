# Painel de Demandas Operacionais

Painel do quadro "Demandas Operacionais de Projetos" (Coordenação de Monitoramento). Divide as demandas pelos ramos do formulário (Contratação, Realocação, Progressão, Desligamento, Renovação, outros da Coord. de Planejamento, Monitoramento, Corporativo, DRH), mostra os comentários de cada demanda e permite comentar, responder, mudar status e responsável.

- App: 12936880 (slug fgvdgpe-projetos_demandas_operacionais)
- Versão: 21079465 (live)
- Feature: 131270719 (AppFeatureBoardView "Painel de Demandas")
- Quadro: 18424145051, aba 295060271 "Painel de Demandas"
- Formulário de origem: forms.monday.com/forms/0a0313f9e7ac09afe692969803ad3f44
- Hospedagem: CDN do monday (client-side), https://v385c2efb231ec7ebc632a88f12f6dde8.cdn2.monday.app. Não usa monday code: a conta atingiu o limite de 10 apps no monday code.
- Arquitetura: só front. Lê e grava com monday.api no login de quem abre a aba. Sem servidor, banco, OAuth ou variáveis.
- Escopos: boards:read, boards:write, updates:read, updates:write, users:read, me:read, account:read.

Grupos: "Relação de pontos focais" fica de fora; "Histórico - Sharepoint" aparece pelo seletor Atuais / Histórico / Todas. Itens do histórico sem tipo preenchido caem em "Sup. de Projetos > Sem tipo".

Cache: as demandas ficam salvas no IndexedDB do navegador (por quadro). A tela abre pelo cache e busca de novo quando o cache passa de 30 minutos, a cada 30 minutos com a aba aberta ou no botão Recarregar. Edições feitas no painel atualizam o cache. Modo claro e escuro com botão; a escolha fica no localStorage.

Mapeamento das colunas e seções do formulário: src/generated/config.ts. A API desta conta não tem foto de usuário (photo_thumb_small), então os avatares usam iniciais.

## Build e publicação

```bash
npm i --legacy-peer-deps
npm run typecheck && npm run build
mapps code:push -c -a 12936880 -i <versão> -d deploy/public
printf '\n' | mapps app-features:build -a 12936880 -i <versão> -d 131270719 -t monday_code_cdn
```

Depois de promovida, publicar numa versão nova (Nova versão no Developer Center) ou usar `-f` no push.
