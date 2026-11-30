import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { atualizarDiaDeJogo, obterDiaDeJogo } from '@/banco/repositorios/diasDeJogo';
import { obterPelada } from '@/banco/repositorios/peladas';
import { Carregando, Tela } from '@/componentes';
import { useDadosDaTela } from '@/hooks/useDadosDaTela';
import { FormularioDiaDeJogo } from '@/telas/FormularioDiaDeJogo';

/** Alterar modalidade, quantidade de times ou data de um dia de jogo já criado. */
export default function ConfigurarDiaDeJogo() {
  const { idDiaDeJogo } = useLocalSearchParams<{ idDiaDeJogo: string }>();
  const db = useSQLiteContext();
  const { dados } = useDadosDaTela(`configurar-${idDiaDeJogo}`, async (banco) => {
    const dia = await obterDiaDeJogo(banco, idDiaDeJogo);
    return { dia, pelada: dia ? await obterPelada(banco, dia.idPelada) : null };
  });

  if (!dados?.dia) {
    return (
      <Tela>
        <Carregando />
      </Tela>
    );
  }
  const { dia, pelada } = dados;

  return (
    <FormularioDiaDeJogo
      titulo="Alterar dia de jogo"
      textoBotao="Salvar"
      inicial={{ idModalidade: dia.idModalidade, quantidadeTimes: dia.quantidadeTimes, data: dia.data }}
      diaSemana={pelada?.diaSemana ?? null}
      horario={pelada?.horario ?? null}
      totalJogadores={dia.totalPresentes}
      rotuloTotal="presentes"
      onVoltar={() => router.back()}
      onSalvar={async (novos) => {
        await atualizarDiaDeJogo(db, idDiaDeJogo, novos);
        router.back();
      }}
    />
  );
}
