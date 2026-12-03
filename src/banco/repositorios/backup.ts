// Backup e restauração: todos os dados do app num único arquivo JSON.
// O backup copia as 13 tabelas linha por linha; a restauração apaga tudo e coloca o conteúdo do arquivo.

import { VERSAO_BANCO } from '../migracoes.ts';
import { ErroValidacao, type Banco } from './comum.ts';

/**
 * Tabelas na ordem das chaves estrangeiras: cada uma só depende das anteriores.
 * A restauração insere nessa ordem e apaga na ordem inversa.
 */
export const TABELAS_BACKUP = [
  'Modalidade',
  'Configuracao',
  'Pelada',
  'Jogador',
  'PeladaJogador',
  'JogadorApelido',
  'Restricao',
  'DiaDeJogo',
  'Presenca',
  'Time',
  'Escalacao',
  'Partida',
  'Gol',
] as const;

export type TabelaBackup = (typeof TABELAS_BACKUP)[number];
type Linha = Record<string, string | number | null>;

export interface ArquivoBackup {
  /** Marca para reconhecer o arquivo: sempre "pelada". */
  app: 'pelada';
  /** Formato do arquivo. Sobe se a estrutura do JSON mudar. */
  versaoBackup: 1;
  /** Versão do banco (PRAGMA user_version) de onde o backup saiu. */
  versaoBanco: number;
  criadoEm: string;
  tabelas: Record<TabelaBackup, Linha[]>;
}

export interface ContagemBackup {
  peladas: number;
  jogadores: number;
  diasDeJogo: number;
  partidas: number;
}

/** Lê todas as tabelas (inclusive linhas excluídas, para o backup ser uma cópia fiel). */
export async function gerarBackup(db: Banco): Promise<ArquivoBackup> {
  const versao = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const tabelas = {} as Record<TabelaBackup, Linha[]>;
  for (const tabela of TABELAS_BACKUP) {
    tabelas[tabela] = await db.getAllAsync<Linha>(`SELECT * FROM ${tabela}`);
  }
  return {
    app: 'pelada',
    versaoBackup: 1,
    versaoBanco: versao?.user_version ?? VERSAO_BANCO,
    criadoEm: new Date().toISOString(),
    tabelas,
  };
}

/** Números para mostrar ao organizador antes de restaurar (só o que não foi excluído). */
export function contarBackup(arquivo: ArquivoBackup): ContagemBackup {
  const ativos = (t: TabelaBackup) => arquivo.tabelas[t].filter((l) => l.excluidoEm == null).length;
  return {
    peladas: ativos('Pelada'),
    jogadores: arquivo.tabelas.PeladaJogador.filter((l) => l.excluidoEm == null && !l.convidado).length,
    diasDeJogo: ativos('DiaDeJogo'),
    partidas: arquivo.tabelas.Partida.filter((l) => l.excluidoEm == null && l.encerradaEm != null).length,
  };
}

const ARQUIVO_INVALIDO = 'Este arquivo não é um backup do FutSort.';

/**
 * Converte o texto do arquivo e confere o formato.
 * Lança ErroValidacao com uma mensagem amigável se não for um backup válido.
 */
export function lerArquivoBackup(texto: string): ArquivoBackup {
  let dados: unknown;
  try {
    dados = JSON.parse(texto);
  } catch {
    throw new ErroValidacao(ARQUIVO_INVALIDO);
  }
  if (!dados || typeof dados !== 'object') throw new ErroValidacao(ARQUIVO_INVALIDO);
  const arquivo = dados as Partial<ArquivoBackup>;
  if (arquivo.app !== 'pelada' || !arquivo.tabelas || typeof arquivo.tabelas !== 'object') {
    throw new ErroValidacao(ARQUIVO_INVALIDO);
  }
  if (arquivo.versaoBackup !== 1) {
    throw new ErroValidacao('Este backup foi feito numa versão diferente do app e não pode ser lido por esta.');
  }
  if (typeof arquivo.versaoBanco !== 'number' || arquivo.versaoBanco > VERSAO_BANCO) {
    throw new ErroValidacao('Este backup veio de uma versão mais nova do app. Atualize o app para restaurar.');
  }
  for (const tabela of TABELAS_BACKUP) {
    const linhas = arquivo.tabelas[tabela];
    if (!Array.isArray(linhas) || linhas.some((l) => !l || typeof l !== 'object' || Array.isArray(l))) {
      throw new ErroValidacao(`${ARQUIVO_INVALIDO} (faltam os dados de ${tabela}.)`);
    }
  }
  return arquivo as ArquivoBackup;
}

/**
 * Apaga todos os dados atuais e grava os do backup, numa transação só:
 * se qualquer linha falhar, nada muda e os dados atuais continuam como estavam.
 */
export async function restaurarBackup(db: Banco, arquivo: ArquivoBackup): Promise<void> {
  // Colunas que existem em cada tabela deste banco; colunas desconhecidas no arquivo são recusadas.
  const colunas = {} as Record<TabelaBackup, Set<string>>;
  for (const tabela of TABELAS_BACKUP) {
    const info = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${tabela})`);
    colunas[tabela] = new Set(info.map((c) => c.name));
  }
  for (const tabela of TABELAS_BACKUP) {
    for (const linha of arquivo.tabelas[tabela]) {
      const desconhecida = Object.keys(linha).find((c) => !colunas[tabela].has(c));
      if (desconhecida) throw new ErroValidacao(`${ARQUIVO_INVALIDO} (coluna "${desconhecida}" em ${tabela}.)`);
    }
  }

  await db.withTransactionAsync(async () => {
    for (const tabela of [...TABELAS_BACKUP].reverse()) {
      await db.runAsync(`DELETE FROM ${tabela}`);
    }
    for (const tabela of TABELAS_BACKUP) {
      for (const linha of arquivo.tabelas[tabela]) {
        const nomes = Object.keys(linha);
        if (nomes.length === 0) continue;
        const valores = nomes.map((n) => {
          const v = linha[n];
          return typeof v === 'boolean' ? Number(v) : (v ?? null);
        });
        await db.runAsync(
          `INSERT INTO ${tabela} (${nomes.join(', ')}) VALUES (${nomes.map(() => '?').join(', ')})`,
          ...valores,
        );
      }
    }
  });
}
