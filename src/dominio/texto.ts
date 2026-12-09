/**
 * Deixa um nome pronto para comparar: sem acento, minúsculo e sem espaços sobrando.
 * "  José  da Silva " → "jose da silva". Assim "Jose" e "José" contam como o mesmo nome.
 */
export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Tira espaços duplicados e das pontas, mantendo acentos e maiúsculas como a pessoa digitou. */
export function limparNome(texto: string): string {
  return texto.replace(/\s+/g, ' ').trim();
}

/** Ordem alfabética do português (acentos no lugar certo, sem diferenciar maiúsculas). */
export function compararNomes(a: string, b: string): number {
  return a.localeCompare(b, 'pt-BR', { sensitivity: 'base' });
}

/** "19 jogadores", "1 jogador", "19 jogadores + 1 convidado", "19 jogadores + 2 convidados". */
export function descreverJogadores(jogadores: number, convidados: number): string {
  const base = `${jogadores} ${jogadores === 1 ? 'jogador' : 'jogadores'}`;
  return convidados > 0 ? `${base} + ${convidados} ${convidados === 1 ? 'convidado' : 'convidados'}` : base;
}

/** Versão curta para a linha "Jogadores": "19" ou "19 + 1 convidado". */
export function descreverJogadoresCurto(jogadores: number, convidados: number): string {
  return convidados > 0 ? `${jogadores} + ${convidados} ${convidados === 1 ? 'convidado' : 'convidados'}` : String(jogadores);
}
