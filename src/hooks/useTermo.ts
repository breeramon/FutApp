import { useSyncExternalStore } from 'react';

import { lerConfiguracao, salvarConfiguracao } from '@/banco/repositorios/configuracoes';
import type { Banco } from '@/banco/repositorios/comum';
import { lerTermo, textosDoTermo, TERMO_PADRAO, type Termo, type TextosTermo } from '@/dominio/termo';

// Guarda a palavra escolhida na memória para todas as telas lerem na hora, sem ir ao banco.
// Quando o organizador troca, todas as telas abertas se redesenham com a palavra nova.
let atual: Termo = TERMO_PADRAO;
let textos: TextosTermo = textosDoTermo(atual);
const ouvintes = new Set<() => void>();

function avisar() {
  for (const ouvir of ouvintes) ouvir();
}

function assinar(ouvir: () => void) {
  ouvintes.add(ouvir);
  return () => ouvintes.delete(ouvir);
}

/** Lê a escolha salva. Roda uma vez, ao abrir o app, logo depois da migração do banco. */
export async function carregarTermo(db: Banco): Promise<void> {
  atual = lerTermo(await lerConfiguracao(db, 'termo'));
  textos = textosDoTermo(atual);
  avisar();
}

/** Salva a escolha e atualiza todas as telas. */
export async function definirTermo(db: Banco, termo: Termo): Promise<void> {
  await salvarConfiguracao(db, 'termo', termo);
  atual = termo;
  textos = textosDoTermo(termo);
  avisar();
}

/** Textos da palavra escolhida: `t.nome` ("baba"), `t.Nome` ("Baba"), `t.nomes`, `t.Nomes`. */
export function useTermo(): TextosTermo {
  return useSyncExternalStore(assinar, () => textos);
}

/** A palavra escolhida ('baba' ou 'racha'), para marcar a opção certa no seletor. */
export function useTermoEscolhido(): Termo {
  return useSyncExternalStore(assinar, () => atual);
}
