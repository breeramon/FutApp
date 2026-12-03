import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { definirPresenca, definirTodos, listarPresenca, obterDiaDeJogo } from '@/banco/repositorios/diasDeJogo';
import { realizarSorteio } from '@/banco/repositorios/sorteios';
import {
  Aviso,
  Botao,
  BotaoIcone,
  Cabecalho,
  CaixaSelecao,
  CampoBusca,
  Carregando,
  Chip,
  EstadoVazio,
  Etiqueta,
  EtiquetaPosicao,
  ItemLista,
  Tela,
} from '@/componentes';
import { descreverData } from '@/dominio/agenda';
import { guardarAvisos } from '@/dominio/avisosSorteio';
import { normalizar } from '@/dominio/texto';
import { useDadosDaTela } from '@/hooks/useDadosDaTela';
import { tentar } from '@/hooks/tentar';
import { previsaoDosTimes } from '@/sorteio/sorteio';
import { espaco, texto } from '@/tema/tema';
import { registrarErroInesperado } from '@/diagnostico/erros';
import { useTermo } from '@/hooks/useTermo';

type Filtro = 'todos' | 'presentes' | 'ausentes';

/** Presença do dia (tela 4 dos mockups): marcar quem veio e sortear. */
export default function Presenca() {
  const t = useTermo();
  const { idDiaDeJogo } = useLocalSearchParams<{ idDiaDeJogo: string }>();
  const db = useSQLiteContext();
  const { dados } = useDadosDaTela(`presenca-${idDiaDeJogo}`, async (banco) => ({
    dia: await obterDiaDeJogo(banco, idDiaDeJogo),
    lista: await listarPresenca(banco, idDiaDeJogo),
  }));
  // Marcações feitas agora, mostradas na hora enquanto o banco grava (a tela não "pisca").
  const [marcacoes, setMarcacoes] = useState<Record<string, boolean>>({});
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<Filtro>('todos');
  const [sorteando, setSorteando] = useState(false);
  const [erro, setErro] = useState<string>();

  if (!dados) {
    return (
      <Tela>
        <Carregando />
      </Tela>
    );
  }
  const { dia, lista } = dados;
  if (!dia) {
    return (
      <Tela>
        <Cabecalho titulo="Presença" onVoltar={() => router.back()} />
        <EstadoVazio icone="alerta" titulo="Dia de jogo não encontrado" mensagem="Ele pode ter sido excluído." />
      </Tela>
    );
  }

  const presente = (idJogador: string, doBanco: 0 | 1) => marcacoes[idJogador] ?? doBanco === 1;
  const totalPresentes = lista.filter((j) => presente(j.idJogador, j.presente)).length;
  const previsao = previsaoDosTimes(totalPresentes, dia.quantidadeTimes, dia.jogadoresPorTime);
  const termo = normalizar(busca);
  const visiveis = lista.filter((j) => {
    const p = presente(j.idJogador, j.presente);
    if (filtro === 'presentes' && !p) return false;
    if (filtro === 'ausentes' && p) return false;
    return !termo || normalizar(j.nome).includes(termo);
  });
  const todosPresentes = lista.length > 0 && totalPresentes === lista.length;

  async function alternar(idJogador: string, valor: boolean) {
    setMarcacoes((m) => ({ ...m, [idJogador]: valor }));
    const ok = await tentar('Marcar presença', () => definirPresenca(db, idDiaDeJogo, idJogador, valor));
    // Se não gravou, desfaz a marcação na tela para não mostrar algo que não está salvo.
    if (!ok) setMarcacoes((m) => ({ ...m, [idJogador]: !valor }));
  }

  async function alternarTodos() {
    const valor = !todosPresentes;
    setMarcacoes(Object.fromEntries(lista.map((j) => [j.idJogador, valor])));
    const ok = await tentar('Marcar todos', () => definirTodos(db, idDiaDeJogo, valor));
    if (!ok) setMarcacoes({});
  }

  async function sortear() {
    setSorteando(true);
    setErro(undefined);
    try {
      const { avisos } = await realizarSorteio(db, idDiaDeJogo);
      guardarAvisos(idDiaDeJogo, avisos);
      setSorteando(false);
      // Se a tela dos times já está aberta embaixo, volta para ela; senão, ela entra no lugar desta.
      router.dismissTo({ pathname: '/jogo/[idDiaDeJogo]/times', params: { idDiaDeJogo } });
    } catch (e) {
      registrarErroInesperado('Sortear times', e);
      setErro(e instanceof Error ? e.message : 'Não foi possível sortear.');
      setSorteando(false);
    }
  }

  function confirmarSorteio() {
    if (dia?.status === 'presenca') {
      sortear();
      return;
    }
    Alert.alert('Sortear de novo?', 'Os times atuais deste dia serão substituídos por um novo sorteio.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Sortear', onPress: sortear },
    ]);
  }

  const resumoPrevisao =
    previsao.reservas > 0
      ? { rotulo: `${previsao.reservas} de reserva`, tom: 'neutra' as const }
      : previsao.incompletos > 0 && totalPresentes >= dia.quantidadeTimes
        ? {
            rotulo: `${previsao.incompletos} ${previsao.incompletos === 1 ? 'time' : 'times'} com ${Math.min(...previsao.tamanhos)}/${dia.jogadoresPorTime}`,
            tom: 'alerta' as const,
          }
        : null;

  return (
    <Tela
      rodape={
        <>
          <View style={styles.resumo}>
            <Text style={texto.rotulo}>
              {totalPresentes} presentes · {previsao.vagas} vagas
            </Text>
            {resumoPrevisao ? <Etiqueta rotulo={resumoPrevisao.rotulo} tom={resumoPrevisao.tom} /> : null}
          </View>
          <Botao
            titulo={dia.status === 'presenca' ? 'Sortear times' : 'Sortear de novo'}
            icone="sortear"
            onPress={confirmarSorteio}
            carregando={sorteando}
            desativado={totalPresentes < dia.quantidadeTimes}
          />
        </>
      }
    >
      <Cabecalho
        titulo="Quem veio hoje?"
        subtitulo={`${dia.nomePelada} · ${dia.nomeModalidade} · ${dia.quantidadeTimes} times · ${descreverData(dia.data, new Date())}`}
        onVoltar={() => router.back()}
        acao={
          <BotaoIcone
            icone="filtros"
            rotulo="Alterar modalidade, times e data"
            onPress={() => router.push({ pathname: '/jogo/[idDiaDeJogo]/configurar', params: { idDiaDeJogo } })}
          />
        }
      />

      <View style={styles.topo}>
        <CampoBusca value={busca} onChangeText={setBusca} />
        <View style={styles.botoes}>
          <Botao
            titulo="Colar lista"
            icone="colar"
            variante="secundario"
            compacto
            style={styles.flex}
            onPress={() => {
              setMarcacoes({});
              router.push({ pathname: '/jogo/[idDiaDeJogo]/colar', params: { idDiaDeJogo } });
            }}
          />
          <Botao
            titulo="Convidado"
            icone="adicionar"
            variante="secundario"
            compacto
            style={styles.flex}
            onPress={() => {
              setMarcacoes({});
              router.push({ pathname: '/pelada/[idPelada]/jogador', params: { idPelada: dia.idPelada, idDiaDeJogo } });
            }}
          />
        </View>
        <View style={styles.filtros}>
          <Chip rotulo={`Todos ${lista.length}`} ativo={filtro === 'todos'} onPress={() => setFiltro('todos')} />
          <Chip rotulo={`Presentes ${totalPresentes}`} ativo={filtro === 'presentes'} onPress={() => setFiltro('presentes')} />
          <Chip
            rotulo={`Ausentes ${lista.length - totalPresentes}`}
            ativo={filtro === 'ausentes'}
            onPress={() => setFiltro('ausentes')}
          />
        </View>
        {lista.length > 0 ? (
          <Botao titulo={todosPresentes ? 'Desmarcar todos' : 'Marcar todos'} icone="check" variante="pequeno" onPress={alternarTodos} />
        ) : null}
        {dia.status !== 'presenca' ? (
          <Aviso mensagem="Os times já foram sorteados. Se mudar a presença, sorteie de novo para atualizar os times." />
        ) : null}
        {erro ? <Aviso tom="alerta" mensagem={erro} /> : null}
      </View>

      {lista.length === 0 ? (
        <EstadoVazio
          icone="pessoas"
          titulo={`O ${t.nome} não tem jogadores`}
          mensagem={`Cadastre a turma na tela do ${t.nome}, ou adicione um convidado aqui.`}
        />
      ) : visiveis.length === 0 ? (
        <EstadoVazio icone="buscar" titulo="Ninguém aqui" mensagem="Tente outro nome ou outro filtro." />
      ) : (
        visiveis.map((j) => {
          const marcado = presente(j.idJogador, j.presente);
          return (
            <ItemLista
              key={j.idJogador}
              titulo={j.nome}
              inicio={<CaixaSelecao marcado={marcado} onChange={(v) => alternar(j.idJogador, v)} rotulo={`${j.nome} presente`} />}
              fim={
                <View style={styles.etiquetas}>
                  {j.convidado ? <Etiqueta rotulo="Convidado" tom="alerta" /> : null}
                  <EtiquetaPosicao posicao={j.posicao} />
                </View>
              }
              onPress={() => alternar(j.idJogador, !marcado)}
            />
          );
        })
      )}
    </Tela>
  );
}

const styles = StyleSheet.create({
  topo: { gap: espaco.md, marginBottom: espaco.sm },
  botoes: { flexDirection: 'row', gap: espaco.sm },
  flex: { flex: 1 },
  filtros: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco.sm },
  etiquetas: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  resumo: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: espaco.sm },
});
