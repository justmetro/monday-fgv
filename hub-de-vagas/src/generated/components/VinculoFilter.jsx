import { Checkbox } from '@components/ui/checkbox';

// Caixas de marcação do vínculo (CLT, RPA etc.), com a contagem de vagas e pessoas de cada um.
export default function VinculoFilter({ options, value, onChange }) {
  const toggle = (k, on) => {
    const next = on ? [...value, k] : value.filter((x) => x !== k);
    if (next.length) onChange(next);
  };
  return (
    <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md border border-border bg-card px-3 py-2 text-xs">
      <span className="text-muted-foreground">Vínculo</span>
      {options.map((o) => (
        <label key={o.k} className="flex cursor-pointer items-center gap-1.5" title={`${o.vagas} vagas · ${o.perfis} pessoas`}>
          <Checkbox checked={value.includes(o.k)} onCheckedChange={(c) => toggle(o.k, !!c)} />
          <span>{o.k}</span>
          <span className="tabular-nums text-muted-foreground">{o.vagas} vagas · {o.perfis} pessoas</span>
        </label>
      ))}
      <span className="ml-auto text-[11px] text-muted-foreground">Vale para Ação hoje, Visão Geral, Vagas e Perfis.</span>
    </div>
  );
}
