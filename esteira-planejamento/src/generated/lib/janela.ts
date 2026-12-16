/**
 * Atualização dos dados do monday duas vezes por dia, às 8h e às 18h (horário de Brasília, UTC−3),
 * ou quando alguém clica em Recarregar. Fora disso todos leem o mesmo cache.
 */
const HORAS_UTC = [11, 21];
const H = 3_600_000;

/** Instante (ms) da última atualização programada antes de `agora`. */
export function ultimaJanela(agora = Date.now()): number {
  const d = new Date(agora);
  const dia = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const candidatos = [...HORAS_UTC.map((h) => dia + h * H), ...HORAS_UTC.map((h) => dia - 24 * H + h * H)];
  return Math.max(...candidatos.filter((t) => t <= agora));
}

/** Instante (ms) da próxima atualização programada. */
export function proximaJanela(agora = Date.now()): number {
  const d = new Date(agora);
  const dia = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const candidatos = [...HORAS_UTC.map((h) => dia + h * H), ...HORAS_UTC.map((h) => dia + 24 * H + h * H)];
  return Math.min(...candidatos.filter((t) => t > agora));
}

/** Cache lido em `at` ainda vale (não passou nenhuma atualização programada desde então). */
export const cacheValido = (at: number, agora = Date.now()) => at >= ultimaJanela(agora);

/** "18h" ou "8h de amanhã". */
export function rotuloProxima(agora = Date.now()): string {
  const p = proximaJanela(agora);
  const h = new Date(p - 3 * H).getUTCHours();
  const hoje = new Date(agora - 3 * H).getUTCDate() === new Date(p - 3 * H).getUTCDate();
  return `${h}h${hoje ? '' : ' de amanhã'}`;
}
