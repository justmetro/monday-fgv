import { MultiCheckSelect } from './MultiCheckSelect';
import { DEFAULT_STATUS_FILTER, EXEC_ACTIVE, STATUS_FILTER_OPTIONS } from '@generated/lib/projectWeekStatus';

interface Props {
  selected: string[];
  onChange: (v: string[]) => void;
  className?: string;
}

/**
 * Filtro de status do projeto em cada semana: Execução ativa (coluna Status da Execução do quadro
 * Relatórios dos projetos, padrão) e os status Em planejamento, Em execução e Em encerramento.
 */
export function StatusPicker({ selected, onChange, className = 'h-8 min-w-[170px]' }: Props) {
  return (
    <MultiCheckSelect
      options={STATUS_FILTER_OPTIONS.map((s) => ({ value: s, label: s, subtitle: s === EXEC_ACTIVE ? 'coluna Status da Execução' : 'Status Real na semana' }))}
      selected={selected}
      onChange={(v) => onChange(v.length ? v : DEFAULT_STATUS_FILTER)}
      noun={['status', 'status']}
      buttonClassName={className}
    />
  );
}

/** Texto do filtro: "Execução ativa", "Execução ativa ou Em planejamento". */
export const statusText = (s: string[]) => s.join(' ou ');
