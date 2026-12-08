# Apps próprios da monday (FGV DGPE)

Cada pasta é um app do Developer Center (conta fgvdgpe-projetos, account 29669755), com front em React + monday SDK e servidor no monday code, publicado pela CLI mapps. Tokens e Client Secret nunca entram no repositório: ficam nas variáveis do monday code.

| Pasta | App | Versão | Feature | Quadro / aba |
|---|---|---|---|---|
| dashboard-engajamento | 12685411 | 21327813 | 131827697 / 131827696 / 131827695 | 18420326098 / view 294294344; Cobrança de Medições em 18440224008 / view 295855121; Motor de Indicadores em 18440224008 / view 295992432 |
| monitor-indicadores | 12684174 | 20032897 | 128984808 | 18400760018 / view 291820365 |
| portfolio-projetos | 12684861 | 20034487 | 128988338 | 18439723064 / view 291837392 |
| continuidade-projetos | 12688562 | 20379669 | 129022313 | 18437180615 |
| hub-de-vagas | 12694654 | 21136059 | 131397191 | 18427417720 / view 292018430 |
| calculadora-riscos-v3 | 12688939 | 21192222 | 131524670 | 18439788380 / view 291918923 |
| reuniao-tatica | 12694561 | 21192223 | 131524672 | 18439872031 / view 292016137 |
| esteira-planejamento | 12703980 | 20376895 | 129159264 | 18412010674 / view 292153406 |
| conferencia-datas | 12846014 | 20701222 | 130430932 | 18441325686 / view 293737785 |
| hub-planejamento | 12877701 | 20832427 | 130721424 | 18441661190 / view 294170734 |
| demandas-operacionais | 12936880 | 21079465 | 131270719 | 18424145051 / view 295060271 |
| processos-continuos | 12949696 | 21284028 | 131730122 | 18410386296 / view 295286097 |
| pendencias-dia | 12950649 | 21141030 | 131408277 | 18442597158 / view 295287770 |

Cada pasta tem um NOTAS.md com servidor, variáveis e o comando de build específico. Os comandos abaixo valem para as pastas com `deploy/`.

## Publicar uma pasta

```bash
npm i -g @mondaycom/apps-cli && mapps init -t <token do Developer Center>
cd <pasta>
npm i --legacy-peer-deps
npm run build
cd deploy && npm i --package-lock-only && cd ..
mapps code:push -a <app> -i <versão> -d deploy -f
```
