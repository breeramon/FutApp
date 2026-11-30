import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { moverJogador, obterResultado } from '@/banco/repositorios/sorteios';
import { Aviso, BolaCor, Botao, Cabecalho, Carregando, EstadoVazio, EtiquetaPosicao, Tela } from '@/componentes';
import { useDadosDaTela } from '@/hooks/useDadosDaTela';
import { cores, espaco, raio, texto } from '@/tema/tema';
import { registrarErroInesperado } from '@/diagnostico/erros';

/** Chave usada para a opção "Reserva" (que não é um time). */
const RESERVA = 'reserva';

/** Mover jogador (tela 13 dos mockups): escolher o time de destino e, se ele estiver cheio, com quem trocar. */
export default function MoverJogador() {
  const { idDiaDeJogo, idJogador } = useLocalSearchParams<{ idDiaDeJogo: string; idJogador: string }>();
  const db = useSQLiteContext();
  const { dados: resultado } = useDadosDaTela(`mover-${idDiaDeJogo}-${idJogador}`, (banco) => obterResultado(banco, idDiaDeJogo));
  const [destino, setDestino] = useState<string | null>(null);
  const [troca, setTroca] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string>();

  if (resultado === undefined) {
    return (
      <Tela>
        <Carregando />
      </Tela>
    );
  }
  const timeAtual = resultado?.times.find((t) => t.jogadores.some((j) => j.idJogador === idJogador));
  const naReserva = resultado?.reservas.find((j) => j.idJogador === idJogador);
  const jogador = timeAtual?.jogadores.find((j) => j.idJogador === idJogador) ?? naReserva;
  if (!resultado || !jogador) {
    return (
      <Tela>
        <Cabecalho titulo="Mover jogador" onVoltar={() => router.back()} />
        <EstadoVazio icone="alerta" titulo="Jogador não encontrado" mensagem="Os times podem ter sido sorteados de novo." />
      </Tela>
    );
  }

  const opcoes = resultado.times.filter((t) => t.idTime !== timeAtual?.idTime);
  const timeDestino = opcoes.find((t) => t.idTime === destino);
  const precisaTrocar = !!timeDestino && timeDestino.completo;
  const nomeDestino = destino === RESERVA ? 'a reserva' : timeDestino?.nome;
  const pronto = destino !== null && (!precisaTrocar || troca !== null);
  const nomeTroca = timeDestino?.jogadores.find((j) => j.idJogador === troca)?.nome;

  async function confirmar() {
    if (!pronto) return;
    setSalvando(true);
    setErro(undefined);
    try {
      await moverJogador(db, idDiaDeJogo, idJogador, destino === RESERVA ? null : destino, precisaTrocar ? (troca ?? undefined) : undefined);
      router.back();
    } catch (e) {
      registrarErroInesperado('Mover jogador', e);
      setErro(e instanceof Error ? e.message : 'Não foi possível mover.');
      setSalvando(false);
    }
  }

  return (
    <Tela
      rodape={
        <Botao
          titulo={!destino ? 'Escolha o destino' : precisaTrocar && nomeTroca ? `Trocar com ${nomeTroca.split(' ')[0]}` : `Mover para ${nomeDestino}`}
          onPress={confirmar}
          desativado={!pronto}
          carregando={salvando}
        />
      }
    >
      <Cabecalho
        titulo={`Mover ${jogador.nome}`}
        subtitulo={`Hoje ${timeAtual ? `no ${timeAtual.nome}` : 'na reserva'}`}
        onVoltar={() => router.back()}
      />

      <View accessibilityRole="radiogroup" accessibilityLabel="Time de destino" style={styles.lista}>
        {opcoes.map((t) => (
          <Opcao
            key={t.idTime}
            marcada={destino === t.idTime}
            onPress={() => {
              setDestino(t.idTime);
              setTroca(null);
            }}
            cor={t.cor}
            titulo={t.nome}
            detalhe={`${t.jogadores.length}/${t.vagas}`}
            alerta={!t.completo}
          />
        ))}
        {timeAtual ? (
          <Opcao
            marcada={destino === RESERVA}
            onPress={() => {
              setDestino(RESERVA);
              setTroca(null);
            }}
            titulo="Reserva"
            detalhe={`${resultado.reservas.length}`}
          />
        ) : null}
      </View>

      {precisaTrocar && timeDestino ? (
        <View style={styles.troca}>
          <Text style={texto.tituloSecao}>Trocar com quem?</Text>
          <Text style={texto.apoio}>
            O {timeDestino.nome} está completo. Quem você escolher vai para {timeAtual ? `o ${timeAtual.nome}` : 'a reserva'}.
          </Text>
          <View accessibilityRole="radiogroup" accessibilityLabel="Trocar com" style={styles.lista}>
            {timeDestino.jogadores.map((j) => (
              <Opcao
                key={j.idJogador}
                marcada={troca === j.idJogador}
                onPress={() => setTroca(j.idJogador)}
                titulo={j.nome}
                inicio={<EtiquetaPosicao posicao={j.posicao} />}
              />
            ))}
          </View>
        </View>
      ) : (
        <Text style={[texto.apoio, styles.dica]}>
          Se escolher um time completo, você escolhe em seguida quem troca de lugar com ele.
        </Text>
      )}

      {erro ? <Aviso tom="alerta" mensagem={erro} /> : null}
    </Tela>
  );
}

interface OpcaoProps {
  marcada: boolean;
  onPress: () => void;
  titulo: string;
  detalhe?: string;
  cor?: string;
  alerta?: boolean;
  inicio?: ReactNode;
}

function Opcao({ marcada, onPress, titulo, detalhe, cor, alerta, inicio }: OpcaoProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: marcada }}
      accessibilityLabel={detalhe ? `${titulo}, ${detalhe}` : titulo}
      style={[styles.opcao, marcada ? styles.opcaoMarcada : styles.opcaoNormal]}
    >
      {cor ? <BolaCor cor={cor} tamanho={16} /> : inicio}
      <Text style={[texto.corpo, styles.flex, marcada && styles.textoMarcado]} numberOfLines={1}>
        {titulo}
      </Text>
      {detalhe ? <Text style={[styles.detalhe, alerta && styles.detalheAlerta]}>{detalhe}</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  lista: { gap: espaco.sm },
  troca: { gap: espaco.sm, marginTop: espaco.xxl },
  dica: { marginTop: espaco.lg },
  opcao: { flexDirection: 'row', alignItems: 'center', gap: espaco.md, minHeight: 56, paddingHorizontal: 14, borderRadius: raio.lg },
  opcaoNormal: { borderWidth: 1, borderColor: cores.borda, margin: 0.5 },
  opcaoMarcada: { borderWidth: 2, borderColor: cores.primaria, backgroundColor: cores.primariaSuave },
  textoMarcado: { fontWeight: '600' },
  detalhe: { fontSize: 13, color: cores.textoSecundario },
  detalheAlerta: { color: cores.alertaTexto, fontWeight: '600' },
  flex: { flex: 1 },
});
