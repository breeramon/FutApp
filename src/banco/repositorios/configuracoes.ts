// Preferências do app, guardadas na tabela Configuracao (chave → valor em texto).
import { agoraIso, type Banco } from './comum.ts';

/** Chaves usadas hoje. Novas preferências entram aqui. */
export type ChaveConfiguracao = 'somCronometro' | 'telaLigada' | 'ultimoBackupEm' | 'termo';

export interface Preferencias {
  /** Tocar o apito quando acaba o tempo da partida. */
  somCronometro: boolean;
  /** Manter a tela acesa na tela da partida. */
  telaLigada: boolean;
  /** Quando foi o último backup exportado (ISO), ou null se nunca. */
  ultimoBackupEm: string | null;
}

export async function lerConfiguracao(db: Banco, chave: ChaveConfiguracao): Promise<string | null> {
  const linha = await db.getFirstAsync<{ valor: string }>('SELECT valor FROM Configuracao WHERE chave = ?', chave);
  return linha?.valor ?? null;
}

/** Cria ou atualiza a chave. */
export async function salvarConfiguracao(db: Banco, chave: ChaveConfiguracao, valor: string): Promise<void> {
  await db.runAsync(
    `INSERT INTO Configuracao (chave, valor, atualizadoEm) VALUES (?, ?, ?)
     ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor, atualizadoEm = excluded.atualizadoEm`,
    chave,
    valor,
    agoraIso(),
  );
}

/** Todas as preferências de uma vez. Se faltar alguma chave, vale o padrão (ligado). */
export async function lerPreferencias(db: Banco): Promise<Preferencias> {
  const linhas = await db.getAllAsync<{ chave: string; valor: string }>('SELECT chave, valor FROM Configuracao');
  const mapa = new Map(linhas.map((l) => [l.chave, l.valor]));
  return {
    somCronometro: mapa.get('somCronometro') !== '0',
    telaLigada: mapa.get('telaLigada') !== '0',
    ultimoBackupEm: mapa.get('ultimoBackupEm') ?? null,
  };
}

export async function salvarPreferencia(db: Banco, chave: 'somCronometro' | 'telaLigada', ligado: boolean): Promise<void> {
  await salvarConfiguracao(db, chave, ligado ? '1' : '0');
}
