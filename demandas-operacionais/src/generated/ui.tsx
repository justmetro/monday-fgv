import type { ReactNode } from 'react';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

const CORES_STATUS: Record<string, string> = {
  'Concluída': 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  'Em Andamento': 'bg-amber-50 text-amber-700 ring-amber-200',
  'Recebida': 'bg-sky-50 text-sky-700 ring-sky-200',
  'Em Validação': 'bg-violet-50 text-violet-700 ring-violet-200',
  'Parado': 'bg-rose-50 text-rose-700 ring-rose-200',
  'Cancelada': 'bg-slate-100 text-slate-500 ring-slate-200',
};

export const COR_BARRA_STATUS: Record<string, string> = {
  'Concluída': 'bg-emerald-500',
  'Em Andamento': 'bg-amber-500',
  'Recebida': 'bg-sky-500',
  'Em Validação': 'bg-violet-500',
  'Parado': 'bg-rose-500',
  'Cancelada': 'bg-slate-400',
};

export function StatusPill({ status }: { status: string }) {
  return (
    <span className={cx('inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset', CORES_STATUS[status] ?? 'bg-muted text-muted-foreground ring-border')}>
      {status || 'Sem status'}
    </span>
  );
}

export function Prioridade({ p }: { p: string }) {
  if (!p) return null;
  const cor = p.startsWith('Alta') ? 'text-rose-600' : p.startsWith('Média') ? 'text-amber-600' : 'text-slate-500';
  return <span className={cx('text-xs font-medium', cor)}>{p}</span>;
}

export function Avatar({ nome, foto, size = 22 }: { nome: string; foto?: string; size?: number }) {
  const ini = nome.split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0]).join('').toUpperCase();
  return foto ? (
    <img src={foto} alt={nome} title={nome} style={{ width: size, height: size }} className="rounded-full object-cover ring-2 ring-card" />
  ) : (
    <span title={nome} style={{ width: size, height: size, fontSize: size * 0.42 }} className="inline-flex items-center justify-center rounded-full bg-accent font-semibold text-primary ring-2 ring-card">
      {ini || '?'}
    </span>
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('rounded-xl border border-border bg-card', className)}>{children}</div>;
}

export function fmtData(iso: string) {
  if (!iso) return '';
  const [a, m, d] = iso.slice(0, 10).split('-');
  return d ? `${d}/${m}/${a.slice(2)}` : iso;
}

export function fmtDataHora(iso: string) {
  if (!iso) return '';
  const dt = new Date(iso);
  return dt.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
}

export function tempoRelativo(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 3600) return `há ${Math.max(1, Math.round(s / 60))} min`;
  if (s < 86400) return `há ${Math.round(s / 3600)} h`;
  const d = Math.round(s / 86400);
  if (d < 31) return `há ${d} dia${d > 1 ? 's' : ''}`;
  return fmtData(iso.slice(0, 10));
}
