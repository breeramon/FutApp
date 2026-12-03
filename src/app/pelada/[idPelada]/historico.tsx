import { router, useLocalSearchParams } from 'expo-router';

import { obterPelada } from '@/banco/repositorios/peladas';
import { Cabecalho, Tela } from '@/componentes';
import { useDadosDaTela } from '@/hooks/useDadosDaTela';
import { ListaHistorico } from '@/telas/ListaHistorico';

/** Histórico de uma pelada só (atalho "Histórico" na tela da pelada). */
export default function HistoricoDaPelada() {
  const { idPelada } = useLocalSearchParams<{ idPelada: string }>();
  const { dados: pelada } = useDadosDaTela(`pelada-nome-${idPelada}`, (db) => obterPelada(db, idPelada));
  return (
    <Tela>
      <Cabecalho titulo="Histórico" subtitulo={pelada?.nome} onVoltar={() => router.back()} />
      <ListaHistorico idPelada={idPelada} />
    </Tela>
  );
}
