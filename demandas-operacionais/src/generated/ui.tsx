import type { ReactNode } from 'react';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

const CORES_STATUS: Record<string, string> = {
  'Concluída': 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  'Em Andamento': 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  'Recebida': 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
  'Em Validação': 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300',
  'Parado': 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300',
  'Cancelada': 'bg-zinc-100 text-zinc-500 dark:bg-zinc-500/15 dark:text-zinc-400',
};

export const COR_BARRA_STATUS: Record<string, string> = {
  'Concluída': 'bg-emerald-500',
  'Em Andamento': 'bg-amber-500',
  'Recebida': 'bg-sky-500',
  'Em Validação': 'bg-violet-500',
  'Parado': 'bg-rose-500',
  'Cancelada': 'bg-zinc-400',
};

export function StatusPill({ status }: { status: string }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium', CORES_STATUS[status] ?? 'bg-muted text-muted-foreground')}>
      <span className={cx('h-1.5 w-1.5 rounded-full', COR_BARRA_STATUS[status] ?? 'bg-zinc-400')} />
      {status || 'Sem status'}
    </span>
  );
}

export function Prioridade({ p }: { p: string }) {
  if (!p) return null;
  const cor = p.startsWith('Alta') ? 'text-danger' : p.startsWith('Média') ? 'text-warn' : 'text-muted-foreground';
  return <span className={cx('text-xs font-medium', cor)}>{p}</span>;
}

export function Avatar({ nome, foto, size = 22 }: { nome: string; foto?: string; size?: number }) {
  const ini = nome.split(/[\s.]+/).filter(Boolean).slice(0, 2).map((s) => s[0]).join('').toUpperCase();
  return foto ? (
    <img src={foto} alt={nome} title={nome} style={{ width: size, height: size }} className="rounded-full object-cover ring-2 ring-card" />
  ) : (
    <span title={nome} style={{ width: size, height: size, fontSize: size * 0.4 }} className="inline-flex shrink-0 items-center justify-center rounded-full bg-muted font-semibold text-muted-foreground ring-2 ring-card">
      {ini || '?'}
    </span>
  );
}

export function Card({ children, className, onClick }: { children: ReactNode; className?: string; onClick?: () => void }) {
  return (
    <div onClick={onClick} className={cx('rounded-2xl bg-card shadow-[0_1px_2px_rgba(0,0,0,0.04),0_2px_12px_rgba(0,0,0,0.03)] dark:shadow-none dark:ring-1 dark:ring-white/[0.06]', className)}>
      {children}
    </div>
  );
}

export function fmtData(iso: string) {
  if (!iso) return '';
  const [a, m, d] = iso.slice(0, 10).split('-');
  return d ? `${d}/${m}/${a.slice(2)}` : iso;
}

export function fmtDataHora(iso: string) {
  if (!iso) return '';
  return new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
}

export function tempoRelativo(iso: string | number) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'agora';
  if (s < 3600) return `há ${Math.round(s / 60)} min`;
  if (s < 86400) return `há ${Math.round(s / 3600)} h`;
  const d = Math.round(s / 86400);
  if (d < 31) return `há ${d} dia${d > 1 ? 's' : ''}`;
  return fmtData(new Date(iso).toISOString());
}
