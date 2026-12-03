import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { listarRestricoes, removerRestricao, type RestricaoComNomes } from '@/banco/repositorios/restricoes';
import { Aviso, Botao, BotaoIcone, Cabecalho, Card, Carregando, TituloSecao, Tela } from '@/componentes';
import { useDadosDaTela } from '@/hooks/useDadosDaTela';
import { tentar } from '@/hooks/tentar';
import { cores, espaco, raio, texto } from '@/tema/tema';
import { useTermo } from '@/hooks/useTermo';

/** Restrições do sorteio (tela 11 dos mockups). */
export default function Restricoes() {
  const t = useTermo();
  const { idPelada } = useLocalSearchParams<{ idPelada: string }>();
  const db = useSQLiteContext();
  const { dados: restricoes, recarregar } = useDadosDaTela(`restricoes-${idPelada}`, (banco) => listarRestricoes(banco, idPelada));

  if (!restricoes) {
    return (
      <Tela>
        <Carregando />
      </Tela>
    );
  }

  function remover(r: RestricaoComNomes) {
    Alert.alert('Remover regra?', `${r.nomeA} e ${r.nomeB} deixam de ter essa regra no sorteio.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Remover',
        style: 'destructive',
        onPress: () =>
          tentar('Remover restrição', async () => {
            await removerRestricao(db, r.idRestricao);
            recarregar();
          }),
      },
    ]);
  }

  const juntos = restricoes.filter((r) => r.tipo === 'juntos');
  const separados = restricoes.filter((r) => r.tipo === 'separados');

  return (
    <Tela
      rodape={
        <Botao
          titulo="Adicionar restrição"
          icone="adicionar"
          onPress={() => router.push({ pathname: '/pelada/[idPelada]/nova-restricao', params: { idPelada } })}
        />
      }
    >
      <Cabecalho
        titulo="Restrições"
        subtitulo="O sorteio respeita estas regras quando os dois jogadores estão presentes."
        onVoltar={() => router.back()}
      />

      <View style={styles.secoes}>
        <Secao titulo="Sempre juntos" sinal="+" lista={juntos} vazio="Ex.: irmãos ou quem vem de carona." onRemover={remover} />
        <Secao titulo="Nunca juntos" sinal="×" lista={separados} vazio={`Ex.: os dois melhores do ${t.nome}.`} onRemover={remover} />
        <Aviso mensagem="Se uma regra não puder ser cumprida no dia, o sorteio acontece mesmo assim e avisa qual regra ficou de fora." />
      </View>
    </Tela>
  );
}

interface SecaoProps {
  titulo: string;
  sinal: '+' | '×';
  lista: RestricaoComNomes[];
  vazio: string;
  onRemover: (r: RestricaoComNomes) => void;
}

function Secao({ titulo, sinal, lista, vazio, onRemover }: SecaoProps) {
  const juntos = sinal === '+';
  return (
    <View>
      <TituloSecao titulo={titulo} />
      {lista.length === 0 ? <Text style={texto.apoio}>Nenhuma regra. {vazio}</Text> : null}
      {lista.map((r) => (
        <Card key={r.idRestricao} style={styles.card}>
          <View style={styles.par}>
            <Text style={texto.corpoForte}>{r.nomeA}</Text>
            <Text style={[styles.sinal, juntos ? styles.sinalJuntos : styles.sinalSeparados]}>{sinal}</Text>
            <Text style={texto.corpoForte}>{r.nomeB}</Text>
          </View>
          <BotaoIcone icone="excluir" rotulo={`Remover regra de ${r.nomeA} e ${r.nomeB}`} tamanho={36} onPress={() => onRemover(r)} />
        </Card>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  secoes: { gap: espaco.xxl },
  card: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: espaco.md, marginBottom: espaco.sm },
  par: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco.sm },
  sinal: { fontSize: 12, fontWeight: '700', paddingVertical: 2, paddingHorizontal: 8, borderRadius: raio.sm, overflow: 'hidden' },
  sinalJuntos: { backgroundColor: cores.primariaSuave, color: cores.primariaEscura },
  sinalSeparados: { backgroundColor: cores.perigoSuave, color: cores.perigoTexto },
});
