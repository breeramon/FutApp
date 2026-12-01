// Regras de rodízio entre as partidas do dia: quem fica em campo e quem vai para a fila.
// Função pura (sem banco): recebe a situação atual e devolve a próxima.

import type { RegraRodizio } from '../tipos/modelos';

export interface SituacaoCampo {
  /** Os dois times que estão jogando (ou que vão jogar a próxima partida). */
  emCampo: [string, string];
  /** Os times esperando, na ordem em que vão entrar. */
  fila: string[];
}

export interface ResultadoPartida {
  /** Time vencedor; null = empate. */
  vencedor: string | null;
  /**
   * Só no empate com "ganhou fica": qual time fica em campo.
   * null = os dois saem (o padrão do empate).
   */
  ficaNoEmpate?: string | null;
}

/**
 * Calcula quem joga a próxima partida.
 * - "ganhou fica": o vencedor fica; o perdedor vai para o fim da fila e entra o primeiro da fila.
 *   No empate, sai quem o organizador escolher (ou os dois).
 * - "os dois saem": os dois vão para o fim da fila (vencedor na frente) e entram os dois primeiros.
 * Se a fila for curta, quem acabou de sair volta (com 2 times, os mesmos jogam de novo).
 */
export function proximaRodada(atual: SituacaoCampo, resultado: ResultadoPartida, regra: RegraRodizio): SituacaoCampo {
  const [a, b] = atual.emCampo;
  let ficam: string[];
  if (regra === 'ganhouFica' && resultado.vencedor) {
    ficam = [resultado.vencedor];
  } else if (regra === 'ganhouFica' && resultado.ficaNoEmpate) {
    ficam = [resultado.ficaNoEmpate];
  } else {
    ficam = [];
  }

  // Quem sai vai para o fim da fila; o vencedor (se sair) entra na fila antes do perdedor.
  const saem = [a, b]
    .filter((t) => !ficam.includes(t))
    .sort((x, y) => Number(y === resultado.vencedor) - Number(x === resultado.vencedor));
  const fila = [...atual.fila, ...saem];
  const entram: string[] = [];
  while (ficam.length + entram.length < 2 && fila.length > 0) entram.push(fila.shift()!);

  return { emCampo: [...ficam, ...entram] as [string, string], fila };
}

/** "Até 2 gols ou 10 minutos · ganhou fica". */
export function descreverRegras(e: { regraRodizio: RegraRodizio; limiteGols: number | null; limiteMinutos: number | null }): string {
  const limites = [
    e.limiteGols ? `${e.limiteGols} ${e.limiteGols === 1 ? 'gol' : 'gols'}` : null,
    e.limiteMinutos ? `${e.limiteMinutos} minutos` : null,
  ].filter(Boolean);
  const regra = e.regraRodizio === 'ganhouFica' ? 'ganhou fica' : 'os dois saem';
  return limites.length ? `Até ${limites.join(' ou ')} · ${regra}` : `Sem limite · ${regra}`;
}
