import { router, useLocalSearchParams } from 'expo-router';
import { useKeepAwake } from 'expo-keep-awake';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, Vibration, View } from 'react-native';

import {
  cancelarPartida,
  encerrarPartida,
  iniciarPartida,
  obterEstadoPartidas,
  registrarGol,
  removerGol,
  type EstadoPartidas,
  type PartidaAberta,
  type TimeNaPartida,
} from '@/banco/repositorios/partidas';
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
  EtiquetaPosicao,
  Icone,
  ItemLista,
  Tela,
  TituloSecao,
} from '@/componentes';
import {
  CRONOMETRO_ZERADO,
  decorridoMs,
  formatarTempo,
  guardarCronometro,
  iniciar,
  lerCronometro,
  pausar,
  type EstadoCronometro,
} from '@/dominio/cronometro';
import { lerPreferencias } from '@/banco/repositorios/configuracoes';
import { descreverRegras } from '@/dominio/rodizio';
import { useApito } from '@/hooks/useApito';
import { tentar } from '@/hooks/tentar';
import { useDadosDaTela } from '@/hooks/useDadosDaTela';
import { cores, espaco, raio, texto } from '@/tema/tema';

/** Partidas do dia (tela 14 dos mockups): próxima partida, placar, gols e cronômetro. */
export default function Partidas() {
  const { idDiaDeJogo } = useLocalSearchParams<{ idDiaDeJogo: string }>();
  const db = useSQLiteContext();
  const { dados: estado, recarregar } = useDadosDaTela(`partidas-${idDiaDeJogo}`, (banco) => obterEstadoPartidas(banco, idDiaDeJogo));
  const [ocupado, setOcupado] = useState(false);

  if (estado === undefined) {
    return (
      <Tela>
        <Carregando />
      </Tela>
    );
  }
  if (!estado || estado.emCampo.length < 2) {
    return (
      <Tela>
        <Cabecalho titulo="Partidas" onVoltar={() => router.back()} />
        <EstadoVazio icone="sortear" titulo="Ainda não há times" mensagem="Sorteie os times antes de começar as partidas." />
      </Tela>
    );
  }

  const irPara = (tela: 'fila' | 'resumo') => router.push({ pathname: `/jogo/[idDiaDeJogo]/${tela}`, params: { idDiaDeJogo } });

  if (estado.aberta) {
    return (
      // A `key` recria a tela quando muda de partida, zerando o que era da partida anterior.
      <PartidaEmAndamento key={estado.aberta.idPartida} estado={estado} partida={estado.aberta} onMudou={recarregar} />
    );
  }

  const encerrado = estado.dia.status === 'encerrado';
  const [a, b] = estado.emCampo;

  async function comecar() {
    setOcupado(true);
    await tentar('Começar partida', async () => {
      await iniciarPartida(db, idDiaDeJogo);
      recarregar();
    });
    setOcupado(false);
  }

  return (
    <Tela
      rodape={
        encerrado ? undefined : (
          <Botao
            titulo={`Começar partida ${estado.encerradas.length + 1}`}
            icone="iniciar"
            onPress={comecar}
            carregando={ocupado}
          />
        )
      }
    >
      <Cabecalho titulo="Partidas" subtitulo={descreverRegras(estado)} onVoltar={() => router.back()} />

      <View style={styles.conteudo}>
        {encerrado ? <Aviso mensagem="Este dia de jogo já foi encerrado e fica só para consulta." /> : null}
        {encerrado ? null : (
          <Card style={styles.proxima}>
            <Text style={texto.apoio}>Próxima partida</Text>
            <View style={styles.confronto}>
              <NomeTime nome={a.nome} cor={a.cor} />
              <Text style={styles.x}>×</Text>
              <NomeTime nome={b.nome} cor={b.cor} />
            </View>
            {estado.fila.length > 0 ? (
              <Text style={texto.apoio}>
                Na fila: {estado.fila.map((t, i) => `${i + 1}. ${t.nome}`).join(' · ')}
              </Text>
            ) : null}
          </Card>
        )}

        <View>
          {encerrado ? null : <ItemLista titulo="Fila e regras" detalhe="Mudar" onPress={() => irPara('fila')} />}
          <ItemLista titulo="Resumo do dia" onPress={() => irPara('resumo')} />
        </View>

        {estado.encerradas.length > 0 ? (
          <View>
            <TituloSecao titulo="Partidas jogadas" />
            {[...estado.encerradas].reverse().map((p) => (
              <View key={p.idPartida} style={styles.linhaPlacar}>
                <Text style={styles.numero}>{p.numero}</Text>
                <View style={[styles.ladoPlacar, styles.direita]}>
                  <Text style={[texto.corpo, p.idTimeVencedor === p.timeA.idTime && styles.vencedor]} numberOfLines={1}>
                    {p.timeA.nome}
                  </Text>
                  <BolaCor cor={p.timeA.cor} tamanho={10} />
                </View>
                <Text style={styles.placarPequeno}>
                  {p.timeA.gols} × {p.timeB.gols}
                </Text>
                <View style={styles.ladoPlacar}>
                  <BolaCor cor={p.timeB.cor} tamanho={10} />
                  <Text style={[texto.corpo, p.idTimeVencedor === p.timeB.idTime && styles.vencedor]} numberOfLines={1}>
                    {p.timeB.nome}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </Tela>
  );
}

function NomeTime({ nome, cor }: { nome: string; cor: string }) {
  return (
    <View style={styles.nomeTime}>
      <BolaCor cor={cor} tamanho={14} />
      <Text style={texto.rotulo} numberOfLines={1}>
        {nome}
      </Text>
    </View>
  );
}

interface PropsAndamento {
  estado: EstadoPartidas;
  partida: PartidaAberta;
  onMudou: () => void;
}

/** Enquanto está na tela, impede o celular de apagar a tela. Ao sair (ou desligar a opção), volta ao normal. */
function ManterTelaLigada() {
  useKeepAwake('partida');
  return null;
}

function PartidaEmAndamento({ estado, partida, onMudou }: PropsAndamento) {
  const db = useSQLiteContext();
  const [cronometro, setCronometroLocal] = useState<EstadoCronometro>(() => lerCronometro(partida.idPartida));
  const [agora, setAgora] = useState(() => Date.now());
  const [golDe, setGolDe] = useState<TimeNaPartida | null>(null);
  const [contra, setContra] = useState(false);
  const [encerrando, setEncerrando] = useState(false);
  const avisouTempo = useRef(false);
  // Preferências da tela Ajustes: apito no fim do tempo e tela sempre ligada.
  const { dados: preferencias } = useDadosDaTela('preferencias-partida', lerPreferencias);
  const tocarApito = useApito();

  const rodando = cronometro.rodandoDesde !== null;
  const decorrido = decorridoMs(cronometro, agora);
  const limiteMs = estado.limiteMinutos ? estado.limiteMinutos * 60_000 : null;

  // Guarda o cronômetro fora da tela, para não zerar se o organizador sair e voltar.
  function setCronometro(novo: EstadoCronometro) {
    guardarCronometro(partida.idPartida, novo);
    setCronometroLocal(novo);
  }

  // Enquanto o cronômetro roda, atualiza o relógio na tela duas vezes por segundo.
  useEffect(() => {
    if (!rodando) return;
    const id = setInterval(() => setAgora(Date.now()), 500);
    return () => clearInterval(id);
  }, [rodando]);

  // Fim do tempo: vibra e avisa uma vez.
  useEffect(() => {
    if (!limiteMs || avisouTempo.current || decorrido < limiteMs) return;
    avisouTempo.current = true;
    Vibration.vibrate([0, 600, 300, 600, 300, 600]);
    if (preferencias?.somCronometro !== false) tocarApito();
    Alert.alert('Tempo esgotado', `Acabaram os ${estado.limiteMinutos} minutos da partida ${partida.numero}.`, [
      { text: 'Continuar jogando', style: 'cancel' },
      { text: 'Encerrar partida', onPress: confirmarEncerramento },
    ]);
  });

  async function marcarGol(idJogador: string | null) {
    const time = golDe;
    if (!time) return;
    const ok = await tentar('Registrar gol', () =>
      registrarGol(db, partida.idPartida, time.idTime, idJogador, contra, decorrido / 1000),
    );
    setGolDe(null);
    setContra(false);
    if (!ok) return;
    onMudou();
    const golsDoTime = time.gols + 1;
    if (estado.limiteGols && golsDoTime >= estado.limiteGols) {
      Alert.alert(`${time.nome} fez ${golsDoTime} gols`, 'Chegou ao limite de gols. Encerrar a partida?', [
        { text: 'Continuar', style: 'cancel' },
        { text: 'Encerrar', onPress: () => encerrar(null) },
      ]);
    }
  }

  /** @param ficaNoEmpate time que continua no empate (só na regra "ganhou fica"). */
  async function encerrar(ficaNoEmpate: string | null) {
    setEncerrando(true);
    const ok = await tentar('Encerrar partida', () => encerrarPartida(db, partida.idPartida, ficaNoEmpate));
    setEncerrando(false);
    if (ok) {
      setCronometro(CRONOMETRO_ZERADO);
      onMudou();
    }
  }

  function confirmarEncerramento() {
    const { timeA, timeB } = partida;
    const empate = timeA.gols === timeB.gols;
    if (empate && estado.regraRodizio === 'ganhouFica' && estado.fila.length > 0) {
      Alert.alert('Empate', `${timeA.nome} ${timeA.gols} × ${timeB.gols} ${timeB.nome}. Quem fica em campo?`, [
        { text: timeA.nome, onPress: () => encerrar(timeA.idTime) },
        { text: timeB.nome, onPress: () => encerrar(timeB.idTime) },
        { text: 'Os dois saem', onPress: () => encerrar(null) },
      ]);
      return;
    }
    Alert.alert(
      `Encerrar partida ${partida.numero}?`,
      `${timeA.nome} ${timeA.gols} × ${timeB.gols} ${timeB.nome}`,
      [
        { text: 'Voltar', style: 'cancel' },
        { text: 'Encerrar', onPress: () => encerrar(null) },
      ],
    );
  }

  function confirmarCancelamento() {
    Alert.alert('Cancelar partida?', 'A partida e os gols dela serão apagados, como se ela não tivesse começado.', [
      { text: 'Voltar', style: 'cancel' },
      {
        text: 'Cancelar partida',
        style: 'destructive',
        onPress: () =>
          tentar('Cancelar partida', async () => {
            await cancelarPartida(db, partida.idPartida);
            setCronometro(CRONOMETRO_ZERADO);
            onMudou();
          }),
      },
    ]);
  }

  function confirmarRemocaoGol(idGol: string, descricao: string) {
    Alert.alert('Apagar gol?', descricao, [
      { text: 'Voltar', style: 'cancel' },
      {
        text: 'Apagar',
        style: 'destructive',
        onPress: () =>
          tentar('Apagar gol', async () => {
            await removerGol(db, idGol);
            onMudou();
          }),
      },
    ]);
  }

  const nomeTime = (idTime: string) => (idTime === partida.timeA.idTime ? partida.timeA : partida.timeB);
  const adversario = (t: TimeNaPartida) => (t.idTime === partida.timeA.idTime ? partida.timeB : partida.timeA);

  return (
    <Tela
      rodape={
        <Botao titulo="Encerrar partida" variante="escuro" onPress={confirmarEncerramento} carregando={encerrando} />
      }
    >
      {preferencias?.telaLigada ? <ManterTelaLigada /> : null}
      <Cabecalho
        titulo={`Partida ${partida.numero}`}
        subtitulo={descreverRegras(estado)}
        onVoltar={() => router.back()}
        acao={estado.fila[0] ? <Chip rotulo={`Próximo: ${estado.fila[0].nome}`} /> : undefined}
      />

      <View style={styles.conteudo}>
        <Card style={styles.placar}>
          <View style={styles.colunas}>
            {[partida.timeA, partida.timeB].map((t) => (
              <View key={t.idTime} style={styles.coluna}>
                <NomeTime nome={t.nome} cor={t.cor} />
                <Text style={styles.gols} accessibilityLabel={`${t.nome}: ${t.gols} gols`}>
                  {t.gols}
                </Text>
                <Botao
                  titulo="+ Gol"
                  variante="secundario"
                  compacto
                  style={styles.largura}
                  onPress={() => {
                    setGolDe(t);
                    setContra(false);
                  }}
                />
              </View>
            ))}
          </View>

          <View style={styles.cronometro}>
            <BotaoIcone
              icone="zerar"
              rotulo="Zerar cronômetro"
              onPress={() => {
                avisouTempo.current = false;
                setCronometro(CRONOMETRO_ZERADO);
              }}
            />
            <Text style={styles.tempo} accessibilityRole="timer">
              {formatarTempo(decorrido)}
            </Text>
            <Pressable
              onPress={() => {
                const t = Date.now();
                setAgora(t);
                setCronometro(rodando ? pausar(cronometro, t) : iniciar(cronometro, t));
              }}
              accessibilityRole="button"
              accessibilityLabel={rodando ? 'Pausar cronômetro' : 'Iniciar cronômetro'}
              style={styles.play}
            >
              <Icone nome={rodando ? 'pausar' : 'iniciar'} tamanho={22} cor={cores.textoInverso} />
            </Pressable>
          </View>
          {limiteMs ? (
            <Text style={[texto.apoio, styles.centro]}>
              {decorrido < limiteMs ? `Faltam ${formatarTempo(limiteMs - decorrido)} · avisa no fim` : 'Tempo esgotado'}
            </Text>
          ) : null}
        </Card>

        {golDe ? (
          <Card style={styles.escolha}>
            <View style={styles.linha}>
              <Text style={[texto.tituloSecao, styles.flex]}>
                {contra ? `Gol contra a favor do ${golDe.nome}` : `Gol do ${golDe.nome}`}
              </Text>
              <BotaoIcone icone="fechar" rotulo="Cancelar gol" fundo="transparente" onPress={() => setGolDe(null)} />
            </View>
            <Text style={texto.apoio}>{contra ? `Quem do ${adversario(golDe).nome} fez contra?` : 'Quem fez?'}</Text>
            {(contra ? adversario(golDe) : golDe).jogadores.map((j) => (
              <ItemLista
                key={j.idJogador}
                titulo={j.nome}
                inicio={<EtiquetaPosicao posicao={j.posicao} />}
                onPress={() => marcarGol(j.idJogador)}
              />
            ))}
            <View style={styles.linhaBotoes}>
              <Botao titulo="Sem autor" variante="secundario" compacto style={styles.flex} onPress={() => marcarGol(null)} />
              <Botao
                titulo={contra ? 'Não foi contra' : 'Foi gol contra'}
                variante="secundario"
                compacto
                style={styles.flex}
                onPress={() => setContra(!contra)}
              />
            </View>
          </Card>
        ) : null}

        <View>
          <TituloSecao titulo="Gols" />
          {partida.gols.length === 0 ? <Text style={texto.apoio}>Nenhum gol ainda.</Text> : null}
          {partida.gols.map((g) => {
            const time = nomeTime(g.idTime);
            const autor = g.nomeAutor ? `${g.nomeAutor}${g.contra ? ' (contra)' : ''}` : 'Sem autor';
            return (
              <View key={g.idGol} style={styles.gol}>
                <Text style={styles.momento}>{formatarTempo(g.momentoSegundos * 1000)}</Text>
                <BolaCor cor={time.cor} tamanho={10} />
                <Text style={[texto.corpoForte, styles.flex]} numberOfLines={1}>
                  {autor}
                </Text>
                <Text style={texto.apoio}>{time.nome}</Text>
                <BotaoIcone
                  icone="excluir"
                  rotulo={`Apagar gol de ${autor}`}
                  tamanho={36}
                  fundo="transparente"
                  onPress={() => confirmarRemocaoGol(g.idGol, `${autor} · ${time.nome}`)}
                />
              </View>
            );
          })}
        </View>

        <Botao titulo="Cancelar partida" icone="fechar" variante="perigo" onPress={confirmarCancelamento} />
      </View>
    </Tela>
  );
}

const styles = StyleSheet.create({
  conteudo: { gap: espaco.xxl },
  proxima: { gap: espaco.md },
  confronto: { flexDirection: 'row', alignItems: 'center', gap: espaco.md },
  x: { fontSize: 15, color: cores.textoSecundario },
  nomeTime: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  linhaPlacar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco.sm,
    minHeight: 40,
    borderBottomWidth: 1,
    borderBottomColor: cores.divisor,
  },
  numero: { width: 20, fontSize: 12, fontWeight: '600', color: cores.textoSecundario },
  ladoPlacar: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  direita: { justifyContent: 'flex-end' },
  placarPequeno: { width: 56, textAlign: 'center', fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
  vencedor: { fontWeight: '700' },
  placar: { gap: espaco.lg, paddingVertical: 18 },
  colunas: { flexDirection: 'row', gap: espaco.md },
  coluna: { flex: 1, alignItems: 'center', gap: espaco.sm },
  gols: { fontSize: 56, fontWeight: '700', lineHeight: 62, color: cores.texto, fontVariant: ['tabular-nums'] },
  largura: { alignSelf: 'stretch' },
  cronometro: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: espaco.lg,
    paddingTop: espaco.lg,
    borderTopWidth: 1,
    borderTopColor: cores.divisor,
  },
  tempo: { fontSize: 40, fontWeight: '700', letterSpacing: -0.5, color: cores.texto, fontVariant: ['tabular-nums'] },
  play: {
    width: 52,
    height: 52,
    borderRadius: raio.pilula,
    backgroundColor: cores.primaria,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centro: { textAlign: 'center' },
  escolha: { gap: espaco.sm },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco.sm },
  linhaBotoes: { flexDirection: 'row', gap: espaco.sm, marginTop: espaco.xs },
  flex: { flex: 1 },
  gol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco.sm,
    minHeight: 48,
    borderBottomWidth: 1,
    borderBottomColor: cores.divisor,
  },
  momento: { width: 44, fontSize: 13, fontWeight: '600', color: cores.textoSecundario, fontVariant: ['tabular-nums'] },
});
