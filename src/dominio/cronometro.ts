// Cronômetro da partida, calculado a partir de horários (e não de "contar segundos"):
// assim ele continua certo mesmo se o celular travar a tela ou o app ficar em segundo plano.

export interface EstadoCronometro {
  /** Tempo já corrido antes da última pausa, em milissegundos. */
  acumuladoMs: number;
  /** Quando foi apertado o play (Date.now()); null = pausado. */
  rodandoDesde: number | null;
}

export const CRONOMETRO_ZERADO: EstadoCronometro = { acumuladoMs: 0, rodandoDesde: null };

export function decorridoMs(estado: EstadoCronometro, agora: number): number {
  return estado.acumuladoMs + (estado.rodandoDesde === null ? 0 : agora - estado.rodandoDesde);
}

export function iniciar(estado: EstadoCronometro, agora: number): EstadoCronometro {
  return estado.rodandoDesde === null ? { ...estado, rodandoDesde: agora } : estado;
}

export function pausar(estado: EstadoCronometro, agora: number): EstadoCronometro {
  return estado.rodandoDesde === null ? estado : { acumuladoMs: decorridoMs(estado, agora), rodandoDesde: null };
}

/** 452000 ms → "07:32". */
export function formatarTempo(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

// O estado de cada partida fica guardado na memória enquanto o app está aberto,
// para o cronômetro não zerar quando o organizador vai para outra tela e volta.
const estados = new Map<string, EstadoCronometro>();

export function lerCronometro(idPartida: string): EstadoCronometro {
  return estados.get(idPartida) ?? CRONOMETRO_ZERADO;
}

export function guardarCronometro(idPartida: string, estado: EstadoCronometro) {
  estados.set(idPartida, estado);
}
