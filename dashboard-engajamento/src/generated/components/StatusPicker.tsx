import { MultiCheckSelect } from './MultiCheckSelect';
import { ACTIVE_STATUS_LIST } from '@generated/lib/projectWeekStatus';

interface Props {
  selected: string[];
  onChange: (v: string[]) => void;
  className?: string;
}

/** Filtro de status do projeto (status de cada semana: Em planejamento, Em execução, Em encerramento). */
export function StatusPicker({ selected, onChange, className = 'h-8 min-w-[170px]' }: Props) {
  return (
    <MultiCheckSelect
      options={ACTIVE_STATUS_LIST.map((s) => ({ value: s, label: s }))}
      selected={selected}
      onChange={(v) => onChange(v.length ? v : ACTIVE_STATUS_LIST)}
      noun={['status', 'status']}
      buttonClassName={className}
    />
  );
}
