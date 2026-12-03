import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import { router } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { contarBackup, gerarBackup, lerArquivoBackup, restaurarBackup, type ArquivoBackup } from '@/banco/repositorios/backup';
import { ErroValidacao } from '@/banco/repositorios/comum';
import { lerPreferencias, salvarConfiguracao, salvarPreferencia } from '@/banco/repositorios/configuracoes';
import { Aviso, Botao, Cabecalho, Carregando, ItemLista, LinhaInterruptor, Tela, TituloSecao, type TomAviso } from '@/componentes';
import { MOSTRAR_ERROS, registrarErroInesperado } from '@/diagnostico/erros';
import { useApito } from '@/hooks/useApito';
import { useDadosDaTela } from '@/hooks/useDadosDaTela';
import { carregarTermo } from '@/hooks/useTermo';
import { SeletorTermo } from '@/telas/SeletorTermo';
import { espaco, texto } from '@/tema/tema';
import { useTermo } from '@/hooks/useTermo';

/** "02/12/2026 às 15:40". */
function descreverMomento(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} às ${p(d.getHours())}:${p(d.getMinutes())}`;
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** Ajustes (tela 18 dos mockups): preferências da partida e backup dos dados. */
export default function Ajustes() {
  const t = useTermo();
  const db = useSQLiteContext();
  const { dados: preferencias, recarregar } = useDadosDaTela('ajustes', lerPreferencias);
  const [mensagem, setMensagem] = useState<{ tom: TomAviso; texto: string }>();
  const [ocupado, setOcupado] = useState<'exportar' | 'restaurar'>();
  const tocarApito = useApito();

  if (!preferencias) {
    return (
      <Tela espacoNavegacao>
        <Carregando />
      </Tela>
    );
  }

  async function mudar(chave: 'somCronometro' | 'telaLigada', ligado: boolean) {
    try {
      await salvarPreferencia(db, chave, ligado);
      recarregar();
    } catch (e) {
      registrarErroInesperado('Salvar preferência', e);
    }
  }

  async function exportar() {
    setOcupado('exportar');
    setMensagem(undefined);
    try {
      const backup = await gerarBackup(db);
      const nome = `futsort-backup-${backup.criadoEm.slice(0, 10)}.json`;
      const arquivo = new File(Paths.cache, nome);
      if (arquivo.exists) arquivo.delete();
      arquivo.create();
      arquivo.write(JSON.stringify(backup));
      await Sharing.shareAsync(arquivo.uri, { mimeType: 'application/json', dialogTitle: 'Salvar backup do FutSort', UTI: 'public.json' });
      await salvarConfiguracao(db, 'ultimoBackupEm', backup.criadoEm);
      recarregar();
    } catch (e) {
      registrarErroInesperado('Exportar backup', e);
      setMensagem({ tom: 'alerta', texto: 'Não foi possível gerar o backup.' });
    } finally {
      setOcupado(undefined);
    }
  }

  async function escolherArquivo() {
    setOcupado('restaurar');
    setMensagem(undefined);
    try {
      // "*/*": no Android, um .json salvo no Drive ou no WhatsApp nem sempre vem marcado como JSON.
      const escolha = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
      if (escolha.canceled) return;
      const texto = await new File(escolha.assets[0].uri).text();
      confirmarRestauracao(lerArquivoBackup(texto));
    } catch (e) {
      if (e instanceof ErroValidacao) {
        setMensagem({ tom: 'alerta', texto: e.message });
      } else {
        registrarErroInesperado('Ler backup', e);
        setMensagem({ tom: 'alerta', texto: 'Não foi possível ler o arquivo.' });
      }
    } finally {
      setOcupado(undefined);
    }
  }

  function confirmarRestauracao(arquivo: ArquivoBackup) {
    const c = contarBackup(arquivo);
    const conteudo = [
      plural(c.peladas, t.nome, t.nomes),
      plural(c.jogadores, 'jogador', 'jogadores'),
      plural(c.diasDeJogo, 'dia de jogo', 'dias de jogo'),
    ].join(', ');
    Alert.alert(
      'Restaurar este backup?',
      `Backup de ${descreverMomento(arquivo.criadoEm)} com ${conteudo}.\n\nTudo o que está no app agora será apagado e substituído por ele. Isso não pode ser desfeito.`,
      [
        { text: 'Voltar', style: 'cancel' },
        { text: 'Restaurar', style: 'destructive', onPress: () => restaurar(arquivo) },
      ],
    );
  }

  async function restaurar(arquivo: ArquivoBackup) {
    setOcupado('restaurar');
    try {
      await restaurarBackup(db, arquivo);
      // O backup traz a escolha baba/racha de quem o fez.
      await carregarTermo(db);
      setMensagem({ tom: 'sucesso', texto: 'Backup restaurado. As outras telas já mostram os dados dele.' });
      recarregar();
    } catch (e) {
      if (e instanceof ErroValidacao) setMensagem({ tom: 'alerta', texto: e.message });
      else {
        registrarErroInesperado('Restaurar backup', e);
        setMensagem({ tom: 'alerta', texto: 'Não foi possível restaurar. Os dados que já estavam no app não foram alterados.' });
      }
    } finally {
      setOcupado(undefined);
    }
  }

  return (
    <Tela espacoNavegacao>
      <Cabecalho titulo="Ajustes" grande />

      <View style={styles.secoes}>
        <View style={styles.grupo}>
          <TituloSecao titulo="Nome do grupo" />
          <SeletorTermo />
          <Text style={texto.apoio}>Como o app chama o seu grupo de futebol. Muda todos os textos na hora.</Text>
        </View>

        <View>
          <TituloSecao titulo="Partida" />
          <LinhaInterruptor
            titulo="Som no fim do cronômetro"
            descricao="Toca um apito (e vibra) quando acaba o tempo da partida."
            valor={preferencias.somCronometro}
            onChange={(v) => mudar('somCronometro', v)}
          />
          <LinhaInterruptor
            titulo="Manter a tela ligada"
            descricao="A tela não apaga enquanto a partida estiver aberta."
            valor={preferencias.telaLigada}
            onChange={(v) => mudar('telaLigada', v)}
          />
          <Botao titulo="Ouvir o apito" icone="iniciar" variante="pequeno" onPress={tocarApito} />
        </View>

        <View style={styles.grupo}>
          <TituloSecao titulo="Backup" />
          <Aviso
            mensagem={
              preferencias.ultimoBackupEm
                ? `Último backup: ${descreverMomento(preferencias.ultimoBackupEm)}. Os dados ficam só neste celular; guarde o arquivo no Drive, no e-mail ou no WhatsApp.`
                : 'Os dados ficam só neste celular. Faça um backup e guarde o arquivo no Drive, no e-mail ou no WhatsApp.'
            }
          />
          {mensagem ? <Aviso tom={mensagem.tom} mensagem={mensagem.texto} /> : null}
          <Botao titulo="Fazer backup" icone="compartilhar" onPress={exportar} carregando={ocupado === 'exportar'} desativado={!!ocupado} />
          <Botao
            titulo="Restaurar backup"
            icone="baixar"
            variante="secundario"
            onPress={escolherArquivo}
            carregando={ocupado === 'restaurar'}
            desativado={!!ocupado}
          />
        </View>

        {/* Só aparece nos testes (desenvolvimento ou com MOSTRAR_ERROS ligado), não para os usuários. */}
        {__DEV__ || MOSTRAR_ERROS ? (
          <View>
            <TituloSecao titulo="Desenvolvimento" />
            <ItemLista titulo="Catálogo de componentes" subtitulo="Etapa 1" onPress={() => router.push('/componentes')} />
            <ItemLista
              titulo="Erros registrados"
              subtitulo="Tudo o que deu errado desde que o app abriu"
              onPress={() => router.push('/erros')}
            />
          </View>
        ) : null}
      </View>
    </Tela>
  );
}

const styles = StyleSheet.create({
  secoes: { gap: espaco.xxl },
  grupo: { gap: espaco.md },
});
