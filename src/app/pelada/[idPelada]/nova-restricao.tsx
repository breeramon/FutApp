import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { listarJogadoresDaPelada } from '@/banco/repositorios/jogadores';
import { criarRestricao } from '@/banco/repositorios/restricoes';
import { Aviso, Botao, Cabecalho, CaixaSelecao, CampoBusca, Carregando, EtiquetaPosicao, ItemLista, Seletor, Tela } from '@/componentes';
import { normalizar } from '@/dominio/texto';
import { useDadosDaTela } from '@/hooks/useDadosDaTela';
import { espaco, texto } from '@/tema/tema';
import type { TipoRestricao } from '@/tipos/modelos';
import { registrarErroInesperado } from '@/diagnostico/erros';

const TIPOS: { valor: TipoRestricao; rotulo: string }[] = [
  { valor: 'juntos', rotulo: 'Sempre juntos' },
  { valor: 'separados', rotulo: 'Nunca juntos' },
];

/** Nova restrição: o tipo e os dois jogadores. */
export default function NovaRestricao() {
  const { idPelada } = useLocalSearchParams<{ idPelada: string }>();
  const db = useSQLiteContext();
  const { dados: jogadores } = useDadosDaTela(`jogadores-${idPelada}`, (banco) => listarJogadoresDaPelada(banco, idPelada));
  const [tipo, setTipo] = useState<TipoRestricao>('juntos');
  const [escolhidos, setEscolhidos] = useState<string[]>([]);
  const [busca, setBusca] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string>();

  if (!jogadores) {
    return (
      <Tela>
        <Carregando />
      </Tela>
    );
  }

  // Marca até dois jogadores; ao marcar um terceiro, o primeiro sai.
  function alternar(idJogador: string) {
    setErro(undefined);
    setEscolhidos((atual) =>
      atual.includes(idJogador) ? atual.filter((id) => id !== idJogador) : [...atual, idJogador].slice(-2),
    );
  }

  async function salvar() {
    if (escolhidos.length !== 2) return;
    setSalvando(true);
    try {
      await criarRestricao(db, idPelada, escolhidos[0], escolhidos[1], tipo);
      router.back();
    } catch (e) {
      registrarErroInesperado('Salvar restrição', e);
      setErro(e instanceof Error ? e.message : 'Não foi possível salvar.');
      setSalvando(false);
    }
  }

  const nome = (id: string) => jogadores.find((j) => j.idJogador === id)?.nome ?? '';
  const termo = normalizar(busca);
  const visiveis = jogadores.filter((j) => !termo || normalizar(j.nome).includes(termo));
  const descricao =
    escolhidos.length === 2
      ? `${nome(escolhidos[0])} ${tipo === 'juntos' ? 'e' : 'nunca com'} ${nome(escolhidos[1])}${tipo === 'juntos' ? ' sempre no mesmo time' : ''}.`
      : `Escolha ${escolhidos.length === 0 ? 'dois jogadores' : 'mais um jogador'}.`;

  return (
    <Tela rodape={<Botao titulo="Salvar regra" onPress={salvar} desativado={escolhidos.length !== 2} carregando={salvando} />}>
      <Cabecalho titulo="Nova restrição" onVoltar={() => router.back()} />

      <View style={styles.campos}>
        <Seletor rotulo="Tipo de regra" opcoes={TIPOS} valor={tipo} onChange={setTipo} />
        <Text style={texto.rotulo}>{descricao}</Text>
        {erro ? <Aviso tom="alerta" mensagem={erro} /> : null}
        <CampoBusca value={busca} onChangeText={setBusca} />
      </View>

      {visiveis.map((j) => {
        const marcado = escolhidos.includes(j.idJogador);
        return (
          <ItemLista
            key={j.idJogador}
            titulo={j.nome}
            inicio={<CaixaSelecao marcado={marcado} onChange={() => alternar(j.idJogador)} rotulo={j.nome} />}
            fim={<EtiquetaPosicao posicao={j.posicao} />}
            onPress={() => alternar(j.idJogador)}
          />
        );
      })}
    </Tela>
  );
}

const styles = StyleSheet.create({
  campos: { gap: espaco.lg, marginBottom: espaco.sm },
});
