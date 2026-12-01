import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  definirOrdemDosTimes,
  obterEstadoPartidas,
  salvarRegrasRodizio,
  type EstadoPartidas,
  type TimeSimples,
} from '@/banco/repositorios/partidas';
import { Aviso, BolaCor, Botao, BotaoIcone, Cabecalho, Carregando, EstadoVazio, Seletor, Tela } from '@/componentes';
import { registrarErroInesperado } from '@/diagnostico/erros';
import { useDadosDaTela } from '@/hooks/useDadosDaTela';
import { cores, espaco, raio, texto } from '@/tema/tema';
import type { RegraRodizio } from '@/tipos/modelos';

const REGRAS: { valor: RegraRodizio; rotulo: string }[] = [
  { valor: 'ganhouFica', rotulo: 'Ganhou fica' },
  { valor: 'doisSaem', rotulo: 'Os dois saem' },
];
/** 0 = sem limite. */
const LIMITE_GOLS = [1, 2, 3, 0].map((n) => ({ valor: n, rotulo: n === 0 ? 'Sem' : String(n) }));
const LIMITE_MINUTOS = [5, 7, 10, 15, 0].map((n) => ({ valor: n, rotulo: n === 0 ? 'Sem' : `${n}` }));

/** Fila e regras do rodízio (tela 15 dos mockups). */
export default function FilaERegras() {
  const { idDiaDeJogo } = useLocalSearchParams<{ idDiaDeJogo: string }>();
  const { dados: estado } = useDadosDaTela(`fila-${idDiaDeJogo}`, (db) => obterEstadoPartidas(db, idDiaDeJogo));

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
        <Cabecalho titulo="Fila e regras" onVoltar={() => router.back()} />
        <EstadoVazio icone="sortear" titulo="Ainda não há times" mensagem="Sorteie os times antes de montar a fila." />
      </Tela>
    );
  }
  return <Formulario idDiaDeJogo={idDiaDeJogo} estado={estado} />;
}

function Formulario({ idDiaDeJogo, estado }: { idDiaDeJogo: string; estado: EstadoPartidas }) {
  const db = useSQLiteContext();
  const [ordem, setOrdem] = useState<TimeSimples[]>([...estado.emCampo, ...estado.fila]);
  const [regra, setRegra] = useState(estado.regraRodizio);
  const [gols, setGols] = useState(estado.limiteGols ?? 0);
  const [minutos, setMinutos] = useState(estado.limiteMinutos ?? 0);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string>();
  // Com uma partida rolando, a ordem só muda quando ela terminar.
  const podeMudarOrdem = !estado.aberta;

  function mover(indice: number, direcao: -1 | 1) {
    const destino = indice + direcao;
    if (destino < 0 || destino >= ordem.length) return;
    const nova = [...ordem];
    [nova[indice], nova[destino]] = [nova[destino], nova[indice]];
    setOrdem(nova);
  }

  async function salvar() {
    setSalvando(true);
    setErro(undefined);
    try {
      await salvarRegrasRodizio(db, idDiaDeJogo, {
        regraRodizio: regra,
        limiteGols: gols === 0 ? null : gols,
        limiteMinutos: minutos === 0 ? null : minutos,
      });
      if (podeMudarOrdem) await definirOrdemDosTimes(db, idDiaDeJogo, ordem.map((t) => t.idTime));
      router.back();
    } catch (e) {
      registrarErroInesperado('Salvar fila e regras', e);
      setErro(e instanceof Error ? e.message : 'Não foi possível salvar.');
      setSalvando(false);
    }
  }

  return (
    <Tela rodape={<Botao titulo="Salvar" onPress={salvar} carregando={salvando} />}>
      <Cabecalho titulo="Fila e regras" onVoltar={() => router.back()} />

      <View style={styles.campos}>
        <View style={styles.grupo}>
          <Text style={texto.rotulo}>Ordem dos times</Text>
          {podeMudarOrdem ? (
            <Text style={texto.apoio}>Os dois primeiros jogam a próxima partida; os outros entram nessa ordem.</Text>
          ) : (
            <Aviso mensagem="Há uma partida em andamento. A ordem pode ser mudada quando ela terminar." />
          )}
          {ordem.map((t, i) => (
            <View key={t.idTime} style={[styles.item, i === 1 && styles.separador]}>
              <Text style={styles.posicao}>{i < 2 ? 'Campo' : `${i - 1}º`}</Text>
              <BolaCor cor={t.cor} tamanho={14} />
              <Text style={[texto.corpoForte, styles.flex]} numberOfLines={1}>
                {t.nome}
              </Text>
              {podeMudarOrdem ? (
                <>
                  <BotaoIcone icone="subir" rotulo={`Subir ${t.nome}`} tamanho={36} onPress={() => mover(i, -1)} />
                  <BotaoIcone icone="descer" rotulo={`Descer ${t.nome}`} tamanho={36} onPress={() => mover(i, 1)} />
                </>
              ) : null}
            </View>
          ))}
        </View>

        <View style={styles.grupo}>
          <Text style={texto.rotulo}>Quem sai depois da partida</Text>
          <Seletor rotulo="Quem sai" opcoes={REGRAS} valor={regra} onChange={setRegra} />
          <Text style={texto.apoio}>
            {regra === 'ganhouFica'
              ? 'O vencedor continua e o perdedor vai para o fim da fila. No empate, você escolhe quem fica.'
              : 'Os dois times vão para o fim da fila e entram os dois próximos.'}
          </Text>
        </View>

        <View style={styles.grupo}>
          <Text style={texto.rotulo}>Fim da partida (o que vier primeiro)</Text>
          <Text style={texto.apoio}>Gols</Text>
          <Seletor rotulo="Limite de gols" opcoes={LIMITE_GOLS} valor={gols} onChange={setGols} />
          <Text style={texto.apoio}>Minutos</Text>
          <Seletor rotulo="Limite de minutos" opcoes={LIMITE_MINUTOS} valor={minutos} onChange={setMinutos} />
        </View>

        {erro ? <Aviso tom="alerta" mensagem={erro} /> : null}
      </View>
    </Tela>
  );
}

const styles = StyleSheet.create({
  campos: { gap: espaco.xxl },
  grupo: { gap: espaco.sm },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco.sm,
    minHeight: 48,
    paddingHorizontal: espaco.sm,
    borderRadius: raio.md,
    backgroundColor: cores.superficie,
  },
  separador: { marginBottom: espaco.md },
  posicao: { width: 48, fontSize: 12, fontWeight: '700', color: cores.textoSecundario },
  flex: { flex: 1 },
});
