import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { obterDiaEmAberto } from '@/banco/repositorios/diasDeJogo';
import { obterPelada } from '@/banco/repositorios/peladas';
import { listarRestricoes } from '@/banco/repositorios/restricoes';
import { obterResultado } from '@/banco/repositorios/sorteios';
import {
  Aviso,
  BolaCor,
  Botao,
  BotaoIcone,
  Cabecalho,
  Card,
  Carregando,
  Chip,
  EstadoVazio,
  ItemLista,
  Tela,
  TituloSecao,
} from '@/componentes';
import { descreverAgenda, descreverData } from '@/dominio/agenda';
import { descreverJogadores, descreverJogadoresCurto } from '@/dominio/texto';
import { useDadosDaTela } from '@/hooks/useDadosDaTela';
import { cores, espaco, texto } from '@/tema/tema';
import { useTermo } from '@/hooks/useTermo';

/** Tela da pelada (tela 2 dos mockups): resumo, dia de jogo e atalhos. */
export default function TelaPelada() {
  const t = useTermo();
  const { idPelada } = useLocalSearchParams<{ idPelada: string }>();
  const { dados } = useDadosDaTela(`pelada-${idPelada}`, async (db) => {
    const pelada = await obterPelada(db, idPelada);
    if (!pelada) return { pelada: null } as const;
    const diaEmAberto = await obterDiaEmAberto(db, idPelada);
    return {
      pelada,
      diaEmAberto,
      times: diaEmAberto && diaEmAberto.status !== 'presenca' ? (await obterResultado(db, diaEmAberto.idDiaDeJogo))?.times : undefined,
      totalRestricoes: (await listarRestricoes(db, idPelada)).length,
    };
  });

  if (!dados) {
    return (
      <Tela>
        <Carregando />
      </Tela>
    );
  }

  if (!dados.pelada) {
    return (
      <Tela>
        <Cabecalho titulo={t.Nome} onVoltar={() => router.back()} />
        <EstadoVazio icone="alerta" titulo={`${t.Nome} não encontrado`} mensagem="Ele pode ter sido excluído." />
      </Tela>
    );
  }

  const { pelada, diaEmAberto, times, totalRestricoes } = dados;
  const irPara = (tela: 'editar' | 'jogadores' | 'novo-jogo' | 'restricoes' | 'historico') =>
    router.push({ pathname: `/pelada/[idPelada]/${tela}`, params: { idPelada } });
  const continuar = () => {
    if (!diaEmAberto) return;
    const idDiaDeJogo = diaEmAberto.idDiaDeJogo;
    if (diaEmAberto.status === 'presenca') router.push({ pathname: '/jogo/[idDiaDeJogo]/presenca', params: { idDiaDeJogo } });
    else if (diaEmAberto.status === 'emAndamento') router.push({ pathname: '/jogo/[idDiaDeJogo]/partida', params: { idDiaDeJogo } });
    else router.push({ pathname: '/jogo/[idDiaDeJogo]/times', params: { idDiaDeJogo } });
  };
  const agenda = descreverAgenda(pelada.diaSemana, pelada.horario);
  const semJogadores = pelada.totalJogadores < 2;

  return (
    <Tela>
      <Cabecalho
        titulo={pelada.nome}
        onVoltar={() => router.back()}
        acao={<BotaoIcone icone="editar" rotulo={`Editar ${t.nome}`} onPress={() => irPara('editar')} />}
      />

      <View style={styles.chips}>
        <Chip rotulo={pelada.nomeModalidade} />
        <Chip rotulo={descreverJogadores(pelada.totalJogadores, pelada.totalConvidados)} />
        <Chip rotulo={pelada.totalGoleiros === 1 ? '1 goleiro' : `${pelada.totalGoleiros} goleiros`} />
        {agenda ? <Chip icone="calendario" rotulo={agenda} /> : null}
      </View>

      {diaEmAberto ? (
        <View style={styles.secao}>
          <TituloSecao titulo="Dia de jogo em andamento" />
          <Card style={styles.card}>
            <View style={styles.linhaCard}>
              <Text style={texto.rotulo}>{descreverData(diaEmAberto.data, new Date())}</Text>
              <Text style={texto.apoio}>
                {diaEmAberto.nomeModalidade} · {diaEmAberto.totalPresentes} presentes
              </Text>
            </View>
            {times && times.length > 0 ? (
              <View style={styles.times}>
                {times.map((t) => (
                  <View key={t.idTime} style={styles.time}>
                    <BolaCor cor={t.cor} />
                    <Text style={styles.nomeTime} numberOfLines={1}>
                      {t.nome}
                    </Text>
                  </View>
                ))}
              </View>
            ) : (
              <Text style={texto.apoio}>Marcando a presença.</Text>
            )}
            <Botao
              titulo={
                diaEmAberto.status === 'presenca'
                  ? 'Continuar presença'
                  : diaEmAberto.status === 'emAndamento'
                    ? 'Ir para as partidas'
                    : 'Ver times'
              }
              onPress={continuar}
              compacto
            />
          </Card>
        </View>
      ) : null}

      <View style={styles.acao}>
        <Botao
          titulo="Novo dia de jogo"
          icone="adicionar"
          variante={diaEmAberto ? 'secundario' : 'primario'}
          desativado={semJogadores}
          onPress={() => irPara('novo-jogo')}
        />
      </View>

      {semJogadores ? (
        <Aviso mensagem={`Comece cadastrando os jogadores do ${t.nome}. Você só precisa fazer isso uma vez.`} />
      ) : null}

      <View style={styles.lista}>
        <ItemLista titulo="Jogadores" detalhe={descreverJogadoresCurto(pelada.totalJogadores, pelada.totalConvidados)} onPress={() => irPara('jogadores')} />
        <ItemLista
          titulo="Restrições"
          detalhe={totalRestricoes === 0 ? 'Nenhuma' : totalRestricoes === 1 ? '1 regra' : `${totalRestricoes} regras`}
          onPress={() => irPara('restricoes')}
        />
        <ItemLista titulo="Histórico" onPress={() => irPara('historico')} />
      </View>
    </Tela>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco.sm },
  secao: { marginTop: espaco.xxl },
  card: { gap: espaco.md },
  linhaCard: { gap: 2 },
  times: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco.sm },
  time: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 10, backgroundColor: cores.superficie, maxWidth: '48%' },
  nomeTime: { fontSize: 13, fontWeight: '500', flexShrink: 1 },
  acao: { marginVertical: espaco.xxl },
  lista: { marginTop: espaco.sm },
});
