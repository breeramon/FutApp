import { Cabecalho, Tela } from '@/componentes';
import { ListaHistorico } from '@/telas/ListaHistorico';

/** Aba Histórico: os dias de jogo de todas as peladas, com filtro por pelada. */
export default function Historico() {
  return (
    <Tela espacoNavegacao>
      <Cabecalho titulo="Histórico" grande />
      <ListaHistorico />
    </Tela>
  );
}
