import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ErroValidacao } from '@/banco/repositorios/comum';
import { atualizarTime, definirOrdemGoleiro, obterResultado, type JogadorEscalado, type TimeDoDia } from '@/banco/repositorios/sorteios';
import { Aviso, Botao, BotaoIcone, Cabecalho, CampoTexto, Carregando, EstadoVazio, Seletor, Tela } from '@/componentes';
import { embaralhar } from '@/sorteio/sorteio';
import { CORES_TIMES, cores, espaco, raio, texto } from '@/tema/tema';
import type { TrocaGoleiro } from '@/tipos/modelos';
import { useDadosDaTela } from '@/hooks/useDadosDaTela';
import { registrarErroInesperado } from '@/diagnostico/erros';

const NOMES_CORES: Record<string, string> = {
  '#2563EB': 'Azul',
  '#EA7A1A': 'Laranja',
  '#7C3AED': 'Roxo',
  '#0F9488': 'Verde-água',
  '#DC2626': 'Vermelho',
  '#CA8A04': 'Amarelo',
  '#16181A': 'Preto',
  '#DB2777': 'Rosa',
};

const REGRAS: { valor: TrocaGoleiro; rotulo: string }[] = [
  { valor: 'golSofrido', rotulo: 'A cada gol sofrido' },
  { valor: 'minutos', rotulo: 'A cada X minutos' },
  { valor: 'partida', rotulo: 'A cada partida' },
];

const MINUTOS = [3, 5, 10, 15].map((n) => ({ valor: n, rotulo: `${n} min` }));

/** Editar time (tela 12 dos mockups): nome, cor e revezamento no gol. */
export default function EditarTime() {
  const { idDiaDeJogo, idTime } = useLocalSearchParams<{ idDiaDeJogo: string; idTime: string }>();
  const { dados } = useDadosDaTela(`time-${idTime}`, async (db) => {
    const r = await obterResultado(db, idDiaDeJogo);
    return { time: r?.times.find((t) => t.idTime === idTime) ?? null, cores: r?.times.filter((t) => t.idTime !== idTime).map((t) => t.cor) ?? [] };
  });

  if (!dados) {
    return (
      <Tela>
        <Carregando />
      </Tela>
    );
  }
  if (!dados.time) {
    return (
      <Tela>
        <Cabecalho titulo="Time" onVoltar={() => router.back()} />
        <EstadoVazio icone="alerta" titulo="Time não encontrado" mensagem="Os times podem ter sido sorteados de novo." />
      </Tela>
    );
  }
  return <Formulario time={dados.time} coresUsadas={dados.cores} />;
}

function Formulario({ time, coresUsadas }: { time: TimeDoDia; coresUsadas: string[] }) {
  const db = useSQLiteContext();
  const [nome, setNome] = useState(time.nome);
  const [cor, setCor] = useState(time.cor);
  const [regra, setRegra] = useState<TrocaGoleiro>(time.trocaGoleiro);
  const [minutos, setMinutos] = useState(time.trocaGoleiroMinutos ?? 5);
  const [ordem, setOrdem] = useState<JogadorEscalado[]>(time.ordemGoleiro);
  const [erroNome, setErroNome] = useState<string>();
  const [erro, setErro] = useState<string>();
  const [salvando, setSalvando] = useState(false);

  function mover(indice: number, direcao: -1 | 1) {
    const destino = indice + direcao;
    if (destino < 0 || destino >= ordem.length) return;
    const nova = [...ordem];
    [nova[indice], nova[destino]] = [nova[destino], nova[indice]];
    setOrdem(nova);
  }

  async function salvar() {
    setSalvando(true);
    setErroNome(undefined);
    setErro(undefined);
    try {
      await atualizarTime(db, time.idTime, {
        nome,
        cor,
        trocaGoleiro: regra,
        trocaGoleiroMinutos: regra === 'minutos' ? minutos : null,
      });
      if (time.semGoleiro) await definirOrdemGoleiro(db, time.idTime, ordem.map((j) => j.idJogador));
      router.back();
    } catch (e) {
      registrarErroInesperado('Salvar time', e);
      if (e instanceof ErroValidacao && e.campo === 'nome') setErroNome(e.message);
      else setErro(e instanceof Error ? e.message : 'Não foi possível salvar.');
      setSalvando(false);
    }
  }

  return (
    <Tela rodape={<Botao titulo="Salvar" onPress={salvar} carregando={salvando} />}>
      <Cabecalho titulo="Editar time" onVoltar={() => router.back()} />

      <View style={styles.campos}>
        <CampoTexto rotulo="Nome" value={nome} onChangeText={setNome} erro={erroNome} maxLength={20} autoCapitalize="words" />

        <View style={styles.grupo}>
          <Text style={texto.rotulo}>Cor</Text>
          <View accessibilityRole="radiogroup" accessibilityLabel="Cor do time" style={styles.cores}>
            {CORES_TIMES.map((c) => {
              const marcada = c === cor;
              const usada = coresUsadas.includes(c);
              return (
                <Pressable
                  key={c}
                  onPress={() => setCor(c)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: marcada }}
                  accessibilityLabel={`${NOMES_CORES[c] ?? c}${usada ? ', usada por outro time' : ''}`}
                  style={[styles.anel, marcada && styles.anelMarcado]}
                >
                  <View style={[styles.cor, { backgroundColor: c }, usada && !marcada && styles.corUsada]} />
                </Pressable>
              );
            })}
          </View>
          {coresUsadas.includes(cor) ? <Text style={texto.apoio}>Outro time já usa essa cor.</Text> : null}
        </View>

        {time.semGoleiro ? (
          <View style={styles.grupo}>
            <View style={styles.linha}>
              <Text style={texto.rotulo}>Ordem no gol</Text>
              <Botao titulo="Sortear ordem" icone="sortear" variante="secundario" compacto onPress={() => setOrdem(embaralhar(ordem))} />
            </View>
            {ordem.map((j, i) => (
              <View key={j.idJogador} style={styles.itemOrdem}>
                <Text style={styles.numero}>{i + 1}</Text>
                <Text style={[texto.corpoForte, styles.flex]} numberOfLines={1}>
                  {j.nome}
                </Text>
                <BotaoIcone icone="subir" rotulo={`Subir ${j.nome}`} tamanho={36} onPress={() => mover(i, -1)} />
                <BotaoIcone icone="descer" rotulo={`Descer ${j.nome}`} tamanho={36} onPress={() => mover(i, 1)} />
              </View>
            ))}
          </View>
        ) : (
          <Aviso mensagem="Este time tem goleiro, então não precisa de revezamento no gol." />
        )}

        <View style={styles.grupo}>
          <Text style={texto.rotulo}>Trocar o goleiro</Text>
          <Seletor rotulo="Quando trocar o goleiro" opcoes={REGRAS} valor={regra} onChange={setRegra} colunas={1} />
          {regra === 'minutos' ? (
            <Seletor rotulo="Minutos" opcoes={MINUTOS} valor={minutos} onChange={setMinutos} colunas={4} />
          ) : null}
        </View>

        {erro ? <Aviso tom="alerta" mensagem={erro} /> : null}
      </View>
    </Tela>
  );
}

const styles = StyleSheet.create({
  campos: { gap: espaco.xxl },
  grupo: { gap: espaco.sm },
  cores: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  anel: { width: 44, height: 44, borderRadius: raio.pilula, alignItems: 'center', justifyContent: 'center' },
  anelMarcado: { borderWidth: 2, borderColor: cores.texto },
  cor: { width: 34, height: 34, borderRadius: raio.pilula },
  corUsada: { opacity: 0.35 },
  linha: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  itemOrdem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco.sm,
    minHeight: 48,
    borderBottomWidth: 1,
    borderBottomColor: cores.divisor,
  },
  numero: {
    width: 24,
    height: 24,
    borderRadius: raio.pilula,
    backgroundColor: cores.superficie,
    textAlign: 'center',
    lineHeight: 24,
    fontSize: 12,
    fontWeight: '700',
    overflow: 'hidden',
  },
  flex: { flex: 1 },
});
