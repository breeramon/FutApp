import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { obterResultado, realizarSorteio, sortearNovaOrdemGoleiro, type JogadorEscalado, type TimeDoDia } from '@/banco/repositorios/sorteios';
import {
  Aviso,
  BolaCor,
  Botao,
  BotaoIcone,
  Cabecalho,
  Card,
  Carregando,
  EstadoVazio,
  Etiqueta,
  EtiquetaPosicao,
  Icone,
  Tela,
} from '@/componentes';
import { descreverData } from '@/dominio/agenda';
import { nomesCurtos } from '@/dominio/compartilhar';
import { guardarAvisos, lerAvisos } from '@/dominio/avisosSorteio';
import { useDadosDaTela } from '@/hooks/useDadosDaTela';
import { tentar } from '@/hooks/tentar';
import { cores, espaco, raio, texto } from '@/tema/tema';

/** Times sorteados (tela 5 dos mockups). */
export default function TimesSorteados() {
  const { idDiaDeJogo } = useLocalSearchParams<{ idDiaDeJogo: string }>();
  const db = useSQLiteContext();
  const { dados: resultado, recarregar } = useDadosDaTela(`times-${idDiaDeJogo}`, (banco) => obterResultado(banco, idDiaDeJogo));
  const [sorteando, setSorteando] = useState(false);

  if (resultado === undefined) {
    return (
      <Tela>
        <Carregando />
      </Tela>
    );
  }
  if (resultado === null || resultado.times.length === 0) {
    return (
      <Tela>
        <Cabecalho titulo="Times" onVoltar={() => router.back()} />
        <EstadoVazio icone="sortear" titulo="Ainda não há times" mensagem="Marque a presença e sorteie os times." />
      </Tela>
    );
  }

  const { dia, times, reservas } = resultado;
  // Dia encerrado: a tela vira só consulta (sem ressortear, mover, editar ou mexer na presença).
  const somenteConsulta = dia.status === 'encerrado';
  const avisos = somenteConsulta ? [] : lerAvisos(idDiaDeJogo);
  const sinalizados = times.filter((t) => !t.completo || t.semGoleiro);
  const mover = (idJogador: string) =>
    somenteConsulta ||
    router.push({ pathname: '/jogo/[idDiaDeJogo]/mover/[idJogador]', params: { idDiaDeJogo, idJogador } });

  async function ressortear() {
    setSorteando(true);
    await tentar('Ressortear', async () => {
      const { avisos: novos } = await realizarSorteio(db, idDiaDeJogo);
      guardarAvisos(idDiaDeJogo, novos);
      recarregar();
    });
    setSorteando(false);
  }

  return (
    <Tela
      rodape={
        <>
          <View style={styles.botoes}>
            <Botao
              titulo="Ressortear"
              icone="sortear"
              variante="secundario"
              compacto
              onPress={ressortear}
              carregando={sorteando}
              desativado={!!resultado.motivoSemRessorteio}
              style={styles.flex}
            />
            <Botao
              titulo="Compartilhar"
              icone="compartilhar"
              variante="secundario"
              compacto
              style={styles.flex}
              onPress={() => router.push({ pathname: '/jogo/[idDiaDeJogo]/compartilhar', params: { idDiaDeJogo } })}
            />
          </View>
          <Botao
            titulo="Partidas"
            icone="bola"
            onPress={() => router.push({ pathname: '/jogo/[idDiaDeJogo]/partida', params: { idDiaDeJogo } })}
          />
        </>
      }
    >
      <Cabecalho
        titulo="Times sorteados"
        subtitulo={`${dia.nomeModalidade} · ${descreverData(dia.data, new Date())} · ${dia.totalPresentes} presentes`}
        onVoltar={() => router.back()}
        acao={
          somenteConsulta ? undefined : (
            <BotaoIcone
              icone="pessoas"
              rotulo="Editar presença"
              onPress={() => router.push({ pathname: '/jogo/[idDiaDeJogo]/presenca', params: { idDiaDeJogo } })}
            />
          )
        }
      />

      <View style={styles.conteudo}>
        {resultado.motivoSemRessorteio ? <Aviso mensagem={resultado.motivoSemRessorteio} /> : null}
        {sinalizados.length > 0 && !somenteConsulta ? <Aviso tom="alerta" mensagem={descreverSinalizacoes(sinalizados)} /> : null}
        {avisos.map((a, i) => (
          <Aviso key={`${i}-${a}`} tom="alerta" mensagem={a} />
        ))}

        {times.map((t) => (
          <CardTime
            key={t.idTime}
            time={t}
            somenteConsulta={somenteConsulta}
            onEditar={() =>
              router.push({ pathname: '/jogo/[idDiaDeJogo]/time/[idTime]', params: { idDiaDeJogo, idTime: t.idTime } })
            }
            onMover={mover}
            onSortearOrdem={() =>
              tentar('Sortear ordem do gol', async () => {
                await sortearNovaOrdemGoleiro(db, t.idTime);
                recarregar();
              })
            }
          />
        ))}

        {reservas.length > 0 ? (
          <Card style={styles.card}>
            <Text style={texto.tituloSecao}>Reservas</Text>
            <ListaJogadores jogadores={reservas} onMover={mover} somenteConsulta={somenteConsulta} />
          </Card>
        ) : null}

        {somenteConsulta ? null : (
          <Text style={[texto.apoio, styles.centro]}>Toque em um jogador para trocá-lo de time.</Text>
        )}
      </View>
    </Tela>
  );
}

/** "Time D ficou com 4 de 5 jogadores e sem goleiro." para cada time sinalizado. */
function descreverSinalizacoes(times: TimeDoDia[]): string {
  const frases = times.map((t) => {
    const partes = [];
    if (!t.completo) partes.push(`ficou com ${t.jogadores.length} de ${t.vagas} jogadores`);
    if (t.semGoleiro) partes.push(t.completo ? 'ficou sem goleiro' : 'sem goleiro');
    return `${t.nome} ${partes.join(' e ')}.`;
  });
  const algumSemGoleiro = times.some((t) => t.semGoleiro);
  return `${frases.join(' ')}${algumSemGoleiro ? ' A ordem de revezamento no gol já foi sorteada.' : ''}`;
}

const REGRA_GOLEIRO: Record<TimeDoDia['trocaGoleiro'], (minutos: number | null) => string> = {
  golSofrido: () => 'Troca a cada gol sofrido',
  minutos: (m) => `Troca a cada ${m ?? 5} minutos`,
  partida: () => 'Troca a cada partida',
};

interface CardTimeProps {
  time: TimeDoDia;
  onEditar: () => void;
  onMover: (idJogador: string) => unknown;
  onSortearOrdem: () => Promise<unknown>;
  somenteConsulta: boolean;
}

function CardTime({ time, onEditar, onMover, onSortearOrdem, somenteConsulta }: CardTimeProps) {
  return (
    <Card style={styles.card}>
      <View style={styles.cabecalhoTime}>
        <BolaCor cor={time.cor} tamanho={28} />
        <Text style={[texto.tituloSecao, styles.flex]} accessibilityRole="header">
          {time.nome}
        </Text>
        <Text style={styles.contagem}>
          {time.jogadores.length}/{time.vagas}
        </Text>
        {somenteConsulta ? null : (
          <BotaoIcone icone="editar" rotulo={`Editar ${time.nome}`} tamanho={36} onPress={onEditar} />
        )}
      </View>

      {!time.completo || time.semGoleiro ? (
        <View style={styles.etiquetas}>
          {!time.completo ? <Etiqueta rotulo={`Incompleto ${time.jogadores.length}/${time.vagas}`} tom="alerta" /> : null}
          {time.semGoleiro ? <Etiqueta rotulo="Sem goleiro" tom="alerta" /> : null}
        </View>
      ) : null}

      <ListaJogadores jogadores={time.jogadores} onMover={onMover} somenteConsulta={somenteConsulta} />

      {time.semGoleiro && time.ordemGoleiro.length > 0 ? (
        <View style={styles.ordemGol}>
          <Text style={texto.rotulo}>Ordem no gol</Text>
          <Text style={texto.corpo}>
            {nomesCurtos(time.ordemGoleiro.map((j) => j.nome))
              .map((nome, i) => `${i + 1}. ${nome}`)
              .join(' → ')}
          </Text>
          <View style={styles.linhaOrdem}>
            <Text style={[texto.apoio, styles.flex]}>{REGRA_GOLEIRO[time.trocaGoleiro](time.trocaGoleiroMinutos)}</Text>
            {somenteConsulta ? null : (
              <Botao titulo="Sortear ordem" icone="sortear" variante="secundario" compacto onPress={onSortearOrdem} />
            )}
          </View>
        </View>
      ) : null}
    </Card>
  );
}

function ListaJogadores({
  jogadores,
  onMover,
  somenteConsulta,
}: {
  jogadores: JogadorEscalado[];
  onMover: (idJogador: string) => unknown;
  somenteConsulta: boolean;
}) {
  return (
    <View>
      {jogadores.map((j) => (
        <Pressable
          key={j.idJogador}
          onPress={() => onMover(j.idJogador)}
          disabled={somenteConsulta}
          accessibilityRole={somenteConsulta ? 'text' : 'button'}
          accessibilityLabel={somenteConsulta ? j.nome : `${j.nome}. Toque para trocar de time.`}
          style={({ pressed }) => [styles.jogador, pressed && { backgroundColor: cores.superficieAlt }]}
        >
          <EtiquetaPosicao posicao={j.posicao} />
          <Text style={[texto.corpoForte, styles.flex]} numberOfLines={1}>
            {j.nome}
          </Text>
          {somenteConsulta ? null : <Icone nome="trocar" tamanho={18} cor={cores.iconeSuave} />}
        </Pressable>
      ))}
    </View>
  );
}


const styles = StyleSheet.create({
  conteudo: { gap: espaco.lg },
  botoes: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  card: { gap: 10, paddingBottom: espaco.sm },
  cabecalhoTime: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  contagem: { fontSize: 13, fontWeight: '600', color: cores.textoSecundario },
  etiquetas: { flexDirection: 'row', gap: 6 },
  jogador: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco.md,
    minHeight: 44,
    borderTopWidth: 1,
    borderTopColor: cores.divisor,
  },
  ordemGol: { gap: espaco.sm, padding: espaco.md, backgroundColor: cores.superficie, borderRadius: raio.lg, marginBottom: espaco.sm },
  linhaOrdem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: espaco.md },
  centro: { textAlign: 'center' },
});
