// Regras de negócio de afastamentos (Férias e Licença) e impacto no cálculo de semanas
import { parseDateFlexible, toISODate } from './dates';
import { countsAsAbsence } from './vacationFlow';

export interface AbsenceInfo {
  id?: string;
  email: string;
  tipo: 'Férias' | 'Licença';
  inicio: string; // YYYY-MM-DD
  volta: string | null; // YYYY-MM-DD
  criadoEm?: string;
  criadoPor?: { id: string; name: string; email: string };
  // Fluxo de validação (somente departamento Projetos): pendente continua contando no engajamento
  fluxo?: 'projetos';
  status?: 'pendente' | 'validado';
  validadoPor?: { id: string; name: string; email: string };
  removido?: boolean;
}

/**
 * Retorna o início e o fim da semana (domingo 00:00 até sábado 23:59:59) que contém a data de referência da semana.
 */
export function getWeekBoundsForRefDate(refDate: Date): { weekStart: Date; weekEnd: Date } {
  const d = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate());
  const weekStart = new Date(d.getFullYear(), d.getMonth(), d.getDate() - d.getDay(), 0, 0, 0, 0);
  const weekEnd = new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + 6, 23, 59, 59, 999);
  return { weekStart, weekEnd };
}

/**
 * Determina se uma semana (domingo a sábado que contém a data) fica fora da conta por afastamento.
 *
 * Regra: a semana sai da conta quando o afastamento cobre todos os dias úteis dela (segunda a sexta).
 * - Semana em que a pessoa trabalhou ao menos um dia útil (saiu na quarta, voltou na terça) conta normalmente.
 * - Saída no domingo ou na segunda: a própria semana já sai da conta.
 * - Volta no sábado ou no domingo seguinte: a semana anterior sai da conta.
 * - Sem data de volta: todas as semanas a partir da primeira coberta inteira saem da conta.
 * - A volta é o primeiro dia de trabalho; o último dia fora é a véspera dela.
 */
export function isWeekExcludedByAbsence(refDate: Date, absences: AbsenceInfo[]): { excluded: boolean; activeAbsence?: AbsenceInfo } {
  if (!absences || absences.length === 0) return { excluded: false };
  const { weekStart } = getWeekBoundsForRefDate(refDate);
  const monday = new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + 1);
  const friday = new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + 5);
  for (const abs of absences) {
    if (!countsAsAbsence(abs)) continue; // pendente de validação ou removido: a semana conta normalmente
    const inicio = parseDateFlexible(abs.inicio);
    if (!inicio) continue;
    const start = new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate());
    if (start.getTime() > monday.getTime()) continue;
    if (abs.volta) {
      const v = parseDateFlexible(abs.volta);
      if (!v) continue;
      const lastOut = new Date(v.getFullYear(), v.getMonth(), v.getDate() - 1);
      if (lastOut.getTime() < friday.getTime()) continue;
    }
    return { excluded: true, activeAbsence: abs };
  }
  return { excluded: false };
}

/**
 * Verifica se na exata data de referência a pessoa está ativamente afastada (para selos "Férias" ou "Licença" e status semanal).
 */
export function getActiveAbsenceOnDate(date: Date, absences: AbsenceInfo[]): AbsenceInfo | null {
  if (!absences || absences.length === 0) return null;
  const targetTime = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12, 0, 0).getTime();

  for (const abs of absences) {
    if (!countsAsAbsence(abs)) continue;
    const inicioDate = parseDateFlexible(abs.inicio);
    if (!inicioDate) continue;
    const start = new Date(inicioDate.getFullYear(), inicioDate.getMonth(), inicioDate.getDate(), 0, 0, 0).getTime();

    if (abs.volta) {
      const voltaDate = parseDateFlexible(abs.volta);
      if (voltaDate) {
        // Volta é o primeiro dia de trabalho, então o afastamento termina no dia anterior
        const end = new Date(voltaDate.getFullYear(), voltaDate.getMonth(), voltaDate.getDate(), 0, 0, 0).getTime();
        if (targetTime >= start && targetTime < end) {
          return abs;
        }
      }
    } else {
      if (targetTime >= start) {
        return abs;
      }
    }
  }

  return null;
}
