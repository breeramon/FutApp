import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { criarDiaDeJogo, dataDeHoje } from '@/banco/repositorios/diasDeJogo';
import { obterPelada } from '@/banco/repositorios/peladas';
import { Carregando, Tela } from '@/componentes';
import { useDadosDaTela } from '@/hooks/useDadosDaTela';
import { FormularioDiaDeJogo } from '@/telas/FormularioDiaDeJogo';

/** Novo dia de jogo. Ao criar, vai para a presença (no lugar desta tela). */
export default function NovoDiaDeJogo() {
  const { idPelada } = useLocalSearchParams<{ idPelada: string }>();
  const db = useSQLiteContext();
  const { dados: pelada } = useDadosDaTela(`pelada-${idPelada}`, (banco) => obterPelada(banco, idPelada));

  if (!pelada) {
    return (
      <Tela>
        <Carregando />
      </Tela>
    );
  }

  // Sugere quantos times cabem com a turma cadastrada (entre 2 e 6).
  const sugestao = Math.min(6, Math.max(2, Math.floor(pelada.totalJogadores / pelada.jogadoresPorTime)));

  return (
    <FormularioDiaDeJogo
      titulo="Novo dia de jogo"
      textoBotao="Marcar presença"
      inicial={{ idModalidade: pelada.idModalidadePadrao, quantidadeTimes: sugestao, data: dataDeHoje() }}
      diaSemana={pelada.diaSemana}
      horario={pelada.horario}
      totalJogadores={pelada.totalJogadores}
      rotuloTotal="cadastrados"
      onVoltar={() => router.back()}
      onSalvar={async (dados) => {
        const idDiaDeJogo = await criarDiaDeJogo(db, idPelada, dados);
        router.replace({ pathname: '/jogo/[idDiaDeJogo]/presenca', params: { idDiaDeJogo } });
      }}
    />
  );
}
