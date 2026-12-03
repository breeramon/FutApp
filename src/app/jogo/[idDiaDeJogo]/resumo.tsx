import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Alert, Share, StyleSheet, Text, View } from 'react-native';

import { encerrarDiaDeJogo, obterResumoDoDia } from '@/banco/repositorios/partidas';
import { Aviso, BolaCor, Botao, BotaoIcone, Cabecalho, Card, Carregando, EstadoVazio, Tela, TituloSecao } from '@/componentes';
import { descreverData } from '@/dominio/agenda';
import { artilheiros, gerarTextoResumo, juntarNomes, maisVitorias, type PartidaResumo } from '@/dominio/resumo';
import { tentar } from '@/hooks/tentar';
import { useDadosDaTela } from '@/hooks/useDadosDaTela';
import { cores, espaco, raio, texto } from '@/tema/tema';
import { useTermo } from '@/hooks/useTermo';

/** Resumo do dia (tela 16 dos mockups): números, destaques, placares e encerramento do dia. */
export default function ResumoDoDia() {
  const t = useTermo();
  const { idDiaDeJogo } = useLocalSearchParams<{ idDiaDeJogo: string }>();
  const db = useSQLiteContext();
  const { dados: resumo } = useDadosDaTela(`resumo-${idDiaDeJogo}`, (banco) => obterResumoDoDia(banco, idDiaDeJogo));
  const [confirmacao, setConfirmacao] = useState<string>();

  if (resumo === undefined) {
    return (
      <Tela>
        <Carregando />
      </Tela>
    );
  }
  if (!resumo) {
    return (
      <Tela>
        <Cabecalho titulo="Resumo do dia" onVoltar={() => router.back()} />
        <EstadoVazio icone="alerta" titulo="Dia de jogo não encontrado" mensagem="Ele pode ter sido excluído." />
      </Tela>
    );
  }

  const { dia } = resumo;
  const partidas: PartidaResumo[] = resumo.partidas.map((p) => ({
    numero: p.numero,
    timeA: p.timeA,
    timeB: p.timeB,
    vencedor: p.idTimeVencedor === p.timeA.idTime ? p.timeA.nome : p.idTimeVencedor === p.timeB.idTime ? p.timeB.nome : null,
  }));
  const totalGols = partidas.reduce((s, p) => s + p.timeA.gols + p.timeB.gols, 0);
  const art = artilheiros(resumo.gols);
  const vit = maisVitorias(partidas);
  const textoResumo = gerarTextoResumo({ ...dia, partidas, gols: resumo.gols });
  const encerrado = dia.status === 'encerrado';

  function confirmarEncerramento() {
    Alert.alert(
      'Encerrar o dia de jogo?',
      `Ele sai de "em andamento" na tela do ${t.nome}. Os times, as partidas e o resumo continuam guardados.`,
      [
        { text: 'Voltar', style: 'cancel' },
        {
          text: 'Encerrar',
          onPress: () =>
            tentar('Encerrar dia de jogo', async () => {
              await encerrarDiaDeJogo(db, idDiaDeJogo);
              router.dismissTo({ pathname: '/pelada/[idPelada]', params: { idPelada: dia.idPelada } });
            }),
        },
      ],
    );
  }

  return (
    <Tela
      rodape={
        <>
          <View style={styles.botoes}>
            <Botao
              titulo="Copiar"
              icone="copiar"
              variante="secundario"
              compacto
              style={styles.flex}
              onPress={() =>
                tentar('Copiar resumo', async () => {
                  await Clipboard.setStringAsync(textoResumo);
                  setConfirmacao('Resumo copiado.');
                })
              }
            />
            <Botao
              titulo="Compartilhar"
              icone="compartilhar"
              variante="secundario"
              compacto
              style={styles.flex}
              onPress={() => tentar('Compartilhar resumo', () => Share.share({ message: textoResumo }))}
            />
          </View>
          {encerrado ? null : <Botao titulo="Encerrar dia de jogo" variante="escuro" onPress={confirmarEncerramento} />}
        </>
      }
    >
      <Cabecalho
        titulo="Resumo do dia"
        subtitulo={`${dia.nomePelada} · ${dia.nomeModalidade} · ${descreverData(dia.data, new Date())}`}
        onVoltar={() => router.back()}
        acao={
          <BotaoIcone
            icone="pessoas"
            rotulo="Ver times"
            onPress={() => router.push({ pathname: '/jogo/[idDiaDeJogo]/times', params: { idDiaDeJogo } })}
          />
        }
      />

      <View style={styles.conteudo}>
        {confirmacao ? <Aviso tom="sucesso" mensagem={confirmacao} /> : null}
        {encerrado ? <Aviso mensagem="Este dia de jogo já foi encerrado." /> : null}

        <View style={styles.numeros}>
          <Numero valor={partidas.length} rotulo="Partidas" />
          <Numero valor={totalGols} rotulo="Gols" />
          <Numero valor={dia.totalPresentes} rotulo="Presentes" />
        </View>

        <View style={styles.destaques}>
          <Card style={styles.destaque}>
            <Text style={styles.rotuloDestaque}>Artilheiro</Text>
            <Text style={texto.rotulo}>{art.length ? juntarNomes(art) : '—'}</Text>
            {art.length ? (
              <Text style={styles.valorDestaque}>
                {art[0].total} {art[0].total === 1 ? 'gol' : 'gols'}
              </Text>
            ) : null}
          </Card>
          <Card style={styles.destaque}>
            <Text style={styles.rotuloDestaque}>Mais vitórias</Text>
            <Text style={texto.rotulo}>{vit.length ? juntarNomes(vit) : '—'}</Text>
            {vit.length ? (
              <Text style={styles.valorDestaque}>
                {vit[0].total} {vit[0].total === 1 ? 'vitória' : 'vitórias'}
              </Text>
            ) : null}
          </Card>
        </View>

        <View>
          <TituloSecao titulo="Placares" />
          {partidas.length === 0 ? <Text style={texto.apoio}>Nenhuma partida encerrada ainda.</Text> : null}
          {partidas.map((p) => (
            <View key={p.numero} style={styles.linha}>
              <Text style={styles.numero}>{p.numero}</Text>
              <View style={[styles.lado, styles.direita]}>
                <Text style={texto.corpo} numberOfLines={1}>
                  {p.timeA.nome}
                </Text>
                <BolaCor cor={p.timeA.cor} tamanho={9} />
              </View>
              <Text style={styles.placar}>
                {p.timeA.gols} × {p.timeB.gols}
              </Text>
              <View style={styles.lado}>
                <BolaCor cor={p.timeB.cor} tamanho={9} />
                <Text style={texto.corpo} numberOfLines={1}>
                  {p.timeB.nome}
                </Text>
              </View>
            </View>
          ))}
        </View>
      </View>
    </Tela>
  );
}

function Numero({ valor, rotulo }: { valor: number; rotulo: string }) {
  return (
    <View style={styles.caixaNumero}>
      <Text style={styles.valor}>{valor}</Text>
      <Text style={texto.apoio}>{rotulo}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  conteudo: { gap: espaco.xxl },
  botoes: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  numeros: { flexDirection: 'row', gap: espaco.sm },
  caixaNumero: { flex: 1, padding: espaco.md, backgroundColor: cores.superficie, borderRadius: raio.lg },
  valor: { fontSize: 24, fontWeight: '700', color: cores.texto },
  destaques: { flexDirection: 'row', gap: espaco.sm },
  destaque: { flex: 1, gap: 4, padding: 14 },
  rotuloDestaque: { fontSize: 12, fontWeight: '600', color: cores.textoSecundario },
  valorDestaque: { fontSize: 13, fontWeight: '600', color: cores.primaria },
  linha: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco.sm,
    minHeight: 40,
    borderBottomWidth: 1,
    borderBottomColor: cores.divisor,
  },
  numero: { width: 20, fontSize: 12, fontWeight: '600', color: cores.textoSecundario },
  lado: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  direita: { justifyContent: 'flex-end' },
  placar: { width: 56, textAlign: 'center', fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
});
