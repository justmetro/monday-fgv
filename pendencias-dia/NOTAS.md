# Pendências do Dia

Resumo diário de pendências, no lugar do doc "Pendências do dia": prazos que vencem hoje nos quadros acompanhados, atividades da pessoa (hoje, atrasadas e próximos 3 dias), menções sem resposta (não visualizadas e visualizadas) e outras notificações não lidas.

Admins da conta escolhem qualquer membro e veem as pendências dele. Quem não é admin vê só as próprias. Só admins veem a engrenagem de configuração.

- App: 12950649 (slug fgvdgpe-projetos_pendencias-do-dia)
- Versão: 21141030 (v2, live). v1 21137190 ficou sem notifications:write
- Feature: 131408277 na v2 (131399660 na v1), AppFeatureBoardView
- Quadro: Pendências do Dia 18442597158 (workspace Coordenação de Monitoramento), aba 295287770
- Hospedagem: CDN do monday (code:push -c), sem servidor. URL: https://v2ee45f5554df7007009ccb1a665a87bc.cdn2.monday.app
- Escopos: boards:read, me:read, users:read, updates:read, notifications:write (a query notifications exige esse escopo, mesmo só para ler)
- Variáveis: nenhuma

## Como funciona

Só front. Tudo é lido com o login de quem abre a aba (monday.api).

- Admin: `me.kind === 'admin'`. Lista de membros: `users(kind: non_guests)`.
- Atividades de outra pessoa: regra `person-<id>` na coluna de responsável. As próprias: `assigned_to_me`.
- Notificações e menções: a API só devolve as de quem está logado. Para outra pessoa, o app mostra o último registro salvo quando ela abriu o app (`notifEm`).

Armazenamento (storage da instância da aba):
- `config`: quadros acompanhados e colunas de prazo, responsável e status. Padrão em `PADRAO` (dados.ts).
- `snap:<usuário>:<data>`: resumo do dia (só gravado quando a pessoa vê as próprias pendências).
- `hist:<usuário>`: contagens dos últimos 90 dias.
- `feito:<usuário>:<data>`: itens marcados como resolvidos no dia (só a própria pessoa marca).

Regras:
- Prazo hoje: coluna de data igual a hoje (todos os itens) ou cronograma terminando hoje (só itens da pessoa).
- Concluído: status que bate com conclu|finaliz|cancel|entregue|feito|done|atendid|encerrad|faturad|pago|arquivad.
- Menção respondida: resposta da pessoa no update ou novo update dela no item depois da menção. Janela de 14 dias.

## Build e publicação

```
npm i --legacy-peer-deps
npm run build            # gera deploy/public
mapps code:push -c -a 12950649 -i 21141030 -f -d deploy/public
printf '\n' | mapps app-features:build -a 12950649 -i 21141030 -d 131408277 -t monday_code_cdn --customUrl=/
```

A conta atingiu o limite de 10 apps no monday code; por isso este app usa o CDN (-c).
