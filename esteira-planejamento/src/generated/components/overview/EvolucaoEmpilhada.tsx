import { Bar, BarChart, CartesianGrid, LabelList, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Ponto } from '@generated/lib/evolucao';

export const ACUM_CONCLUIDOS = 'Planejamento aprovado no SGI (acumulado)';
export const ACUM_EM_PLAN = 'Registrado no SGI, aguardando aprovação';

export interface PaletaEvolucao { concl: string; plan: string; texto: string; eixo: string; grade: string; rotuloDentro: string }
export const EVOL_TELA: PaletaEvolucao = {
  concl: 'hsl(var(--chart-2))', plan: 'hsl(var(--chart-1))', texto: 'hsl(var(--foreground))', eixo: 'hsl(var(--muted-foreground))',
  grade: 'hsl(var(--border))', rotuloDentro: '#ffffff',
};
/** Report / exports: the colors of the monthly report slide (green = concluded, orange = still in planning). */
export const EVOL_IMPRESSAO: PaletaEvolucao = {
  concl: '#3A7524', plan: '#F59A0A', texto: '#1F2937', eixo: '#4B5563', grade: '#E5E7EB', rotuloDentro: '#ffffff',
};

const rot = (v: unknown) => (typeof v === 'number' && v > 0 ? String(v) : '');

/**
 * Esteira acumulada: embaixo, planejamentos aprovados no SGI (Data Validação SGI) desde o primeiro período;
 * em cima, os registrados no SGI (Conclusão Registro SGI) que ainda não tinham aprovação no fim do período.
 * Altura da barra = planejamentos registrados no SGI desde o primeiro período.
 */
export function EvolucaoEmpilhada({ dados, p = EVOL_TELA, altura, animar = true }: { dados: Ponto[]; p?: PaletaEvolucao; altura?: number; animar?: boolean }) {
  return (
    <ResponsiveContainer width="100%" height={altura ?? '100%'}>
      <BarChart data={dados} margin={{ top: 20, right: 12, bottom: 0, left: 0 }}>
        <CartesianGrid stroke={p.grade} vertical={false} />
        <XAxis dataKey="rotulo" tick={{ fontSize: 11, fill: p.eixo }} axisLine={false} tickLine={false} interval={0} />
        <YAxis tick={{ fontSize: 11, fill: p.eixo }} axisLine={false} tickLine={false} width={36} allowDecimals={false} />
        <Tooltip contentStyle={{ background: 'hsl(var(--popover))', border: '1px solid hsl(var(--border))', borderRadius: 8, fontSize: 12 }}
          formatter={(v) => (typeof v === 'number' ? String(v) : '—')} />
        <Legend wrapperStyle={{ fontSize: 12, color: p.texto }} iconType="square" />
        <Bar dataKey="aprovadosAcum" name={ACUM_CONCLUIDOS} stackId="e" fill={p.concl} maxBarSize={48} isAnimationActive={animar}>
          <LabelList dataKey="aprovadosAcum" position="insideTop" formatter={rot} fill={p.rotuloDentro} fontSize={12} fontWeight={700} />
        </Bar>
        <Bar dataKey="registradosAguardando" name={ACUM_EM_PLAN} stackId="e" fill={p.plan} radius={[3, 3, 0, 0]} maxBarSize={48} isAnimationActive={animar}>
          <LabelList dataKey="registradosAguardando" position="top" formatter={rot} fill={p.plan} fontSize={12} fontWeight={700} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
