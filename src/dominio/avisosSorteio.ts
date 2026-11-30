// Guarda, só na memória, os avisos do último sorteio de cada dia de jogo, para a tela dos times
// mostrar logo depois de sortear. Não vai para o banco: ao reabrir o app, os avisos somem.

const avisos = new Map<string, string[]>();

export function guardarAvisos(idDiaDeJogo: string, lista: string[]) {
  avisos.set(idDiaDeJogo, lista);
}

export function lerAvisos(idDiaDeJogo: string): string[] {
  return avisos.get(idDiaDeJogo) ?? [];
}
