import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import {
  definirPresenca,
  listarApelidos,
  listarPresenca,
  marcarPresentes,
  obterDiaDeJogo,
  salvarApelido,
  type ItemPresenca,
} from '@/banco/repositorios/diasDeJogo';
import { adicionarJogadorNovo, obterJogadorDaPelada } from '@/banco/repositorios/jogadores';
import { Aviso, Botao, Cabecalho, CampoBusca, Card, Carregando, ItemLista, Tela } from '@/componentes';
import { lerLista, reconhecer, type JogadorConhecido, type ResultadoNome } from '@/dominio/listaWhatsapp';
import { normalizar } from '@/dominio/texto';
import { useDadosDaTela } from '@/hooks/useDadosDaTela';
import { cores, espaco, raio, texto } from '@/tema/tema';
import { registrarErroInesperado } from '@/diagnostico/erros';
import { useTermo } from '@/hooks/useTermo';

/** O que o organizador decidiu para um nome que o app não reconheceu sozinho. */
type Decisao = { tipo: 'jogador'; jogador: JogadorConhecido } | { tipo: 'convidado' } | { tipo: 'ignorar' };

/** Colar a lista do WhatsApp (tela 10 dos mockups). */
export default function ColarLista() {
  const t = useTermo();
  const { idDiaDeJogo } = useLocalSearchParams<{ idDiaDeJogo: string }>();
  const db = useSQLiteContext();
  const { dados } = useDadosDaTela(`colar-${idDiaDeJogo}`, async (banco) => {
    const dia = await obterDiaDeJogo(banco, idDiaDeJogo);
    const lista = await listarPresenca(banco, idDiaDeJogo);
    const apelidos = dia ? await listarApelidos(banco, dia.idPelada) : new Map<string, string[]>();
    return { dia, lista, apelidos };
  });
  const [texto_, setTexto] = useState('');
  const [decisoes, setDecisoes] = useState<Record<string, Decisao>>({});
  const [escolhendo, setEscolhendo] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string>();

  if (!dados?.dia) {
    return (
      <Tela>
        <Carregando />
      </Tela>
    );
  }
  const { dia, lista, apelidos } = dados;

  const conhecidos: JogadorConhecido[] = lista.map((j) => ({
    idJogador: j.idJogador,
    nome: j.nome,
    apelidos: apelidos.get(j.idJogador) ?? [],
  }));
  const resultados = reconhecer(lerLista(texto_), conhecidos);
  const reconhecidos = resultados.filter((r): r is Extract<ResultadoNome, { tipo: 'reconhecido' }> => r.tipo === 'reconhecido');
  const pendentes = resultados.filter((r) => r.tipo !== 'reconhecido');
  const resolvidos = pendentes.filter((r) => decisoes[r.texto] && decisoes[r.texto].tipo !== 'ignorar');
  const total = new Set([
    ...reconhecidos.map((r) => r.jogador.idJogador),
    ...resolvidos.map((r) => {
      const d = decisoes[r.texto];
      return d.tipo === 'jogador' ? d.jogador.idJogador : `convidado:${r.texto}`;
    }),
  ]).size;
  const semResposta = pendentes.filter((r) => !decisoes[r.texto]).length;

  const decidir = (textoNome: string, decisao: Decisao | null) => {
    setDecisoes((d) => {
      const novo = { ...d };
      if (decisao) novo[textoNome] = decisao;
      else delete novo[textoNome];
      return novo;
    });
    setEscolhendo(null);
  };

  async function confirmar() {
    setSalvando(true);
    setErro(undefined);
    try {
      const ids = reconhecidos.map((r) => r.jogador.idJogador);
      for (const r of pendentes) {
        const d = decisoes[r.texto];
        if (!d || d.tipo === 'ignorar') continue;
        if (d.tipo === 'jogador') {
          ids.push(d.jogador.idJogador);
          // Guarda como apelido para a próxima lista já reconhecer sozinha.
          if (normalizar(r.texto) !== normalizar(d.jogador.nome)) await salvarApelido(db, d.jogador.idJogador, r.texto);
        } else {
          const idPeladaJogador = await adicionarJogadorNovo(db, dia!.idPelada, { nome: r.texto, posicao: 'MEI', convidado: true });
          const novo = await obterJogadorDaPelada(db, idPeladaJogador);
          if (novo) await definirPresenca(db, idDiaDeJogo, novo.idJogador, true, 'lista');
        }
      }
      await marcarPresentes(db, idDiaDeJogo, ids, 'lista');
      router.back();
    } catch (e) {
      registrarErroInesperado('Colar lista', e);
      setErro(e instanceof Error ? e.message : 'Não foi possível marcar a presença.');
      setSalvando(false);
    }
  }

  return (
    <Tela
      rodape={
        <Botao
          titulo={total === 0 ? 'Marcar presentes' : total === 1 ? 'Marcar 1 presente' : `Marcar ${total} presentes`}
          onPress={confirmar}
          carregando={salvando}
          desativado={total === 0}
        />
      }
    >
      <Cabecalho
        titulo="Colar lista"
        subtitulo="Cole a lista do grupo e o app marca quem está nela."
        onVoltar={() => router.back()}
      />

      <View style={styles.conteudo}>
        <TextInput
          value={texto_}
          onChangeText={(t) => {
            setTexto(t);
            setErro(undefined);
          }}
          multiline
          autoFocus
          placeholder={'Toque e segure para colar.\n\nEx.:\n1. Breno\n2. Caio\n3. Carlos'}
          placeholderTextColor={cores.textoSecundario}
          accessibilityLabel="Lista colada"
          textAlignVertical="top"
          style={styles.area}
        />

        {reconhecidos.length > 0 ? (
          <View style={styles.grupo}>
            <Aviso
              tom="sucesso"
              mensagem={reconhecidos.length === 1 ? '1 nome reconhecido' : `${reconhecidos.length} nomes reconhecidos`}
            />
            <Text style={texto.apoio}>{reconhecidos.map((r) => r.jogador.nome).join(', ')}</Text>
          </View>
        ) : null}

        {pendentes.length > 0 ? (
          <View style={styles.grupo}>
            <Text style={texto.tituloSecao}>
              {pendentes.length === 1 ? '1 nome não reconhecido' : `${pendentes.length} nomes não reconhecidos`}
            </Text>
            <Text style={texto.apoio}>Associe a um jogador do {t.nome}, adicione como convidado ou ignore.</Text>
            {pendentes.map((r) => (
              <CartaoPendente
                key={r.texto}
                resultado={r}
                decisao={decisoes[r.texto]}
                lista={lista}
                escolhendo={escolhendo === r.texto}
                onEscolher={() => setEscolhendo(escolhendo === r.texto ? null : r.texto)}
                onDecidir={(d) => decidir(r.texto, d)}
              />
            ))}
            {semResposta > 0 ? (
              <Text style={texto.apoio}>
                {semResposta === 1 ? '1 nome sem resposta não será marcado.' : `${semResposta} nomes sem resposta não serão marcados.`}
              </Text>
            ) : null}
          </View>
        ) : null}

        {erro ? <Aviso tom="alerta" mensagem={erro} /> : null}
      </View>
    </Tela>
  );
}

interface CartaoProps {
  resultado: ResultadoNome;
  decisao?: Decisao;
  lista: ItemPresenca[];
  escolhendo: boolean;
  onEscolher: () => void;
  onDecidir: (d: Decisao | null) => void;
}

/** Um nome não reconhecido, com as opções para resolver. */
function CartaoPendente({ resultado, decisao, lista, escolhendo, onEscolher, onDecidir }: CartaoProps) {
  const [busca, setBusca] = useState('');
  const candidatos = resultado.tipo === 'sugestao' ? resultado.candidatos : [];

  if (decisao) {
    const descricao =
      decisao.tipo === 'jogador'
        ? `É o ${decisao.jogador.nome}`
        : decisao.tipo === 'convidado'
          ? 'Entra como convidado'
          : 'Ignorado';
    return (
      <Card style={styles.cartao}>
        <View style={styles.linha}>
          <View style={styles.flex}>
            <Text style={texto.rotulo}>“{resultado.texto}”</Text>
            <Text style={texto.apoio}>{descricao}</Text>
          </View>
          <Botao titulo="Desfazer" variante="pequeno" onPress={() => onDecidir(null)} />
        </View>
      </Card>
    );
  }

  const termo = normalizar(busca);
  const opcoes = lista.filter((j) => !termo || normalizar(j.nome).includes(termo)).slice(0, 8);

  return (
    <Card style={styles.cartao}>
      <View style={styles.linha}>
        <Text style={[texto.rotulo, styles.flex]}>“{resultado.texto}”</Text>
        <Text style={texto.apoio}>{candidatos.length > 0 ? 'Será que é…' : 'Nenhum parecido'}</Text>
      </View>
      {candidatos.map((c) => (
        <Botao
          key={c.idJogador}
          titulo={`É o ${c.nome}`}
          compacto
          onPress={() => onDecidir({ tipo: 'jogador', jogador: c })}
        />
      ))}
      <View style={styles.linhaBotoes}>
        <Botao titulo="Outro jogador" variante="secundario" compacto style={styles.flex} onPress={onEscolher} />
        <Botao titulo="Convidado" variante="secundario" compacto style={styles.flex} onPress={() => onDecidir({ tipo: 'convidado' })} />
      </View>
      <Botao titulo="Ignorar" icone="fechar" variante="pequeno" onPress={() => onDecidir({ tipo: 'ignorar' })} />
      {escolhendo ? (
        <View style={styles.escolha}>
          <CampoBusca value={busca} onChangeText={setBusca} />
          {opcoes.map((j) => (
            <ItemLista
              key={j.idJogador}
              titulo={j.nome}
              onPress={() => onDecidir({ tipo: 'jogador', jogador: { idJogador: j.idJogador, nome: j.nome, apelidos: [] } })}
            />
          ))}
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  conteudo: { gap: espaco.xxl },
  area: {
    minHeight: 160,
    maxHeight: 260,
    padding: 14,
    borderWidth: 1,
    borderColor: cores.borda,
    borderRadius: raio.lg,
    backgroundColor: cores.superficieAlt,
    fontSize: 15,
    lineHeight: 22,
    color: cores.texto,
  },
  grupo: { gap: espaco.sm },
  cartao: { gap: 10, padding: 14 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco.md },
  linhaBotoes: { flexDirection: 'row', gap: espaco.sm },
  flex: { flex: 1 },
  escolha: { gap: espaco.sm, marginTop: espaco.xs },
});
