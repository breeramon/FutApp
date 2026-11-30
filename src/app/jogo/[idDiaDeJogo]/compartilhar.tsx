import * as Clipboard from 'expo-clipboard';
import { Asset, requestPermissionsAsync } from 'expo-media-library';
import { router, useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useRef, useState, type ComponentRef } from 'react';
import { Linking, Share, StyleSheet, Text, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { obterResultado } from '@/banco/repositorios/sorteios';
import { Aviso, Botao, Cabecalho, Carregando, EstadoVazio, Seletor, Tela } from '@/componentes';
import { ImagemTimes } from '@/componentes/ImagemTimes';
import { gerarTextoTimes } from '@/dominio/compartilhar';
import { tentar } from '@/hooks/tentar';
import { useDadosDaTela } from '@/hooks/useDadosDaTela';
import { cores, espaco, raio } from '@/tema/tema';

type Formato = 'imagem' | 'texto';
const FORMATOS = [
  { valor: 'imagem' as const, rotulo: 'Imagem' },
  { valor: 'texto' as const, rotulo: 'Texto' },
];

/** Compartilhar os times (tela 6 dos mockups): copiar o texto, salvar a imagem ou enviar no WhatsApp. */
export default function Compartilhar() {
  const { idDiaDeJogo } = useLocalSearchParams<{ idDiaDeJogo: string }>();
  const { dados: resultado } = useDadosDaTela(`compartilhar-${idDiaDeJogo}`, (db) => obterResultado(db, idDiaDeJogo));
  const imagemRef = useRef<ComponentRef<typeof View>>(null);
  const [formato, setFormato] = useState<Formato>('imagem');
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [confirmacao, setConfirmacao] = useState<string>();

  if (resultado === undefined) {
    return (
      <Tela>
        <Carregando />
      </Tela>
    );
  }
  if (!resultado || resultado.times.length === 0) {
    return (
      <Tela>
        <Cabecalho titulo="Compartilhar" onVoltar={() => router.back()} />
        <EstadoVazio icone="sortear" titulo="Ainda não há times" mensagem="Sorteie os times antes de compartilhar." />
      </Tela>
    );
  }

  const texto = gerarTextoTimes(resultado);

  /** Mostra o botão como "carregando" enquanto a ação roda, e uma confirmação se der certo. */
  async function executar(acao: string, tarefa: () => Promise<string | void>) {
    setOcupado(acao);
    setConfirmacao(undefined);
    await tentar(acao, async () => {
      const mensagem = await tarefa();
      if (mensagem) setConfirmacao(mensagem);
    });
    setOcupado(null);
  }

  /** "Fotografa" o componente da imagem e devolve o endereço do arquivo PNG gerado. */
  async function gerarImagem(): Promise<string> {
    if (!imagemRef.current) throw new Error('A prévia da imagem ainda não está na tela.');
    return captureRef(imagemRef, { format: 'png', quality: 1, result: 'tmpfile' });
  }

  const copiarTexto = () =>
    executar('Copiar texto', async () => {
      await Clipboard.setStringAsync(texto);
      return 'Texto copiado. É só colar no grupo.';
    });

  const salvarImagem = () =>
    executar('Salvar imagem', async () => {
      // Só pede permissão para gravar (writeOnly): o app não precisa ver as fotos do celular.
      const permissao = await requestPermissionsAsync(true);
      if (!permissao.granted) throw new Error('Sem permissão para salvar na galeria. Libere nas configurações do celular.');
      await Asset.create(await gerarImagem());
      return 'Imagem salva na galeria.';
    });

  const enviar = () =>
    executar('Enviar', async () => {
      if (formato === 'imagem') {
        if (!(await Sharing.isAvailableAsync())) throw new Error('Este aparelho não permite compartilhar arquivos.');
        // Abre a lista de apps do celular (WhatsApp, Telegram, Drive...) com a imagem.
        await Sharing.shareAsync(await gerarImagem(), { mimeType: 'image/png', dialogTitle: 'Enviar times' });
        return;
      }
      // Texto: tenta abrir direto no WhatsApp; se não tiver WhatsApp (como no emulador), abre a lista de apps.
      try {
        await Linking.openURL(`whatsapp://send?text=${encodeURIComponent(texto)}`);
      } catch {
        await Share.share({ message: texto });
      }
    });

  return (
    <Tela
      rodape={
        <>
          <View style={styles.botoes}>
            <Botao
              titulo="Copiar texto"
              icone="copiar"
              variante="secundario"
              compacto
              style={styles.flex}
              onPress={copiarTexto}
              carregando={ocupado === 'Copiar texto'}
            />
            <Botao
              titulo="Salvar imagem"
              icone="baixar"
              variante="secundario"
              compacto
              style={styles.flex}
              onPress={salvarImagem}
              carregando={ocupado === 'Salvar imagem'}
              desativado={formato !== 'imagem'}
            />
          </View>
          <Botao
            titulo={formato === 'imagem' ? 'Enviar imagem' : 'Enviar no WhatsApp'}
            icone="compartilhar"
            onPress={enviar}
            carregando={ocupado === 'Enviar'}
          />
        </>
      }
    >
      <Cabecalho titulo="Compartilhar times" onVoltar={() => router.back()} />

      <View style={styles.conteudo}>
        <Seletor rotulo="Formato" opcoes={FORMATOS} valor={formato} onChange={setFormato} />
        {confirmacao ? <Aviso tom="sucesso" mensagem={confirmacao} /> : null}

        {formato === 'imagem' ? (
          <ImagemTimes ref={imagemRef} dados={resultado} />
        ) : (
          <View style={styles.caixaTexto}>
            <Text style={styles.texto} selectable>
              {texto}
            </Text>
          </View>
        )}
      </View>
    </Tela>
  );
}

const styles = StyleSheet.create({
  conteudo: { gap: espaco.lg },
  botoes: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  caixaTexto: { padding: espaco.lg, backgroundColor: cores.superficie, borderRadius: raio.lg },
  texto: { fontSize: 14, lineHeight: 21, color: cores.texto },
});
