// Direção da última troca de aba: -1 = foi para a aba da esquerda, 1 = para a da direita, 0 = sem animação.
// A barra de navegação grava aqui antes de trocar; a tela que entra lê para saber de que lado deslizar.

let direcao: -1 | 0 | 1 = 0;

export function definirDirecaoTroca(valor: -1 | 0 | 1) {
  direcao = valor;
}

/** Lê e zera: cada troca anima uma vez só (voltar de outra tela, por exemplo, não anima). */
export function consumirDirecaoTroca(): -1 | 0 | 1 {
  const valor = direcao;
  direcao = 0;
  return valor;
}
