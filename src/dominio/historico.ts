// Regras de exibição do histórico (sem banco): agrupar por mês, textos e para onde cada dia leva.
import type { StatusDiaDeJogo } from '../tipos/modelos';

export const MESES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

export interface GrupoMes<T> {
  /** "Dezembro de 2026". */
  titulo: string;
  itens: T[];
}

/** Agrupa itens (já ordenados) pelo mês da data "AAAA-MM-DD", mantendo a ordem. */
export function agruparPorMes<T extends { data: string }>(itens: T[]): GrupoMes<T>[] {
  const grupos: GrupoMes<T>[] = [];
  for (const item of itens) {
    const [ano, mes] = item.data.split('-').map(Number);
    const titulo = `${MESES[mes - 1]} de ${ano}`;
    const ultimo = grupos[grupos.length - 1];
    if (ultimo?.titulo === titulo) ultimo.itens.push(item);
    else grupos.push({ titulo, itens: [item] });
  }
  return grupos;
}

export const ROTULO_STATUS: Record<StatusDiaDeJogo, string> = {
  presenca: 'Presença',
  sorteado: 'Sorteado',
  emAndamento: 'Em andamento',
  encerrado: 'Encerrado',
};

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** "10 presentes · 3 partidas · 7 gols" (partidas e gols só aparecem se houver partida). */
export function descreverNumeros(d: { totalPresentes: number; totalPartidas: number; totalGols: number }): string {
  const partes = [plural(d.totalPresentes, 'presente', 'presentes')];
  if (d.totalPartidas > 0) {
    partes.push(plural(d.totalPartidas, 'partida', 'partidas'), plural(d.totalGols, 'gol', 'gols'));
  }
  return partes.join(' · ');
}

export type DestinoDia = 'presenca' | 'times' | 'resumo';

/** Tela que abre ao tocar no dia: presença (ainda sem sorteio), resumo (já teve partida ou acabou) ou times. */
export function destinoDoDia(d: { status: StatusDiaDeJogo; totalPartidas: number; totalTimes: number }): DestinoDia {
  if (d.status === 'presenca' || d.totalTimes === 0) return 'presenca';
  if (d.totalPartidas > 0 || d.status === 'encerrado') return 'resumo';
  return 'times';
}
