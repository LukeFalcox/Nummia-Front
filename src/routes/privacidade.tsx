import { Link, createFileRoute } from '@tanstack/react-router'
import { LEGAL } from '#/features/legal/legal-info'
import { LegalPage, Mail } from '#/features/legal/legal-page'
import type { LegalSection } from '#/features/legal/legal-page'
import { usePageMeta } from '#/lib/seo'

export const Route = createFileRoute('/privacidade')({
  component: PrivacyPage,
})

const providers: Array<{ name: string; purpose: string; place: string }> = [
  {
    name: 'Supabase',
    purpose: 'Banco de dados onde ficam a conta e os dados financeiros',
    place: 'Estados Unidos',
  },
  {
    name: 'Render',
    purpose: 'Servidores que executam o sistema (API)',
    place: 'Estados Unidos',
  },
  {
    name: 'Cloudflare',
    purpose:
      'Hospedagem do site, proteção contra ataques e verificação anti-robô (Turnstile)',
    place: 'Rede global',
  },
  {
    name: 'Asaas',
    purpose: 'Cobrança e pagamento da assinatura Premium',
    place: 'Brasil',
  },
  {
    name: 'Pluggy',
    purpose:
      'Conexão com bancos e corretoras pelo Open Finance (só quando você conecta uma instituição)',
    place: 'Brasil',
  },
  {
    name: 'Meta (WhatsApp)',
    purpose:
      'Receber e responder as mensagens que você manda para lançar gastos (só quando você conecta o seu WhatsApp)',
    place: 'Estados Unidos e outros países',
  },
  {
    name: 'Resend',
    purpose: 'Envio de e-mails do sistema (ex.: redefinição de senha)',
    place: 'Estados Unidos (envio pela região de São Paulo)',
  },
  {
    name: 'Google, Apple, Mozilla ou Microsoft',
    purpose:
      'Entregar as notificações no seu aparelho, conforme o navegador que você usa (só quando você ativa). O texto vai cifrado e só o seu aparelho consegue ler',
    place: 'Rede global',
  },
]

const sections: Array<LegalSection> = [
  {
    id: 'controlador',
    title: 'Quem cuida dos seus dados',
    content: (
      <p>
        O controlador dos dados pessoais tratados no Nummia é{' '}
        <strong>{LEGAL.controllerName}</strong>, responsável pela plataforma.
        Para qualquer assunto sobre privacidade, inclusive para exercer seus
        direitos, o canal de atendimento é <Mail />. Esse mesmo canal faz o
        papel de encarregado pelo tratamento de dados (art. 41 da LGPD).
      </p>
    ),
  },
  {
    id: 'dados',
    title: 'Quais dados coletamos',
    content: (
      <ul>
        <li>
          <strong>Cadastro:</strong> nome, e-mail e senha (guardada apenas como
          hash criptográfico — nem nós conseguimos lê-la). Opcionalmente: moeda,
          renda mensal e preferências.
        </li>
        <li>
          <strong>Dados financeiros que você informa:</strong> contas, cartões,
          movimentações, categorias, limites, metas e aportes.
        </li>
        <li>
          <strong>Investimentos:</strong> os que você lança e, se você conectar
          um banco ou corretora pelo Open Finance, os investimentos dessa
          instituição (nome, tipo, saldo, valor aplicado, taxa e vencimento),
          lidos pela Pluggy com o seu consentimento. O Nummia só lê esses dados
          e não movimenta dinheiro. Você pode desconectar a qualquer momento, o
          que revoga o acesso e apaga os investimentos trazidos. Se você enviar
          as planilhas da B3, guardamos as posições, as operações e os proventos
          que estão nelas, e você pode removê-los em Investimentos.
        </li>
        <li>
          <strong>Assistente:</strong> as perguntas que você faz e as respostas
          geradas, para manter o histórico da conversa. As respostas são
          calculadas pelo próprio Nummia, sem enviar seus dados a serviços de
          terceiros. Você pode desligar o assistente em Configurações.
        </li>
        <li>
          <strong>WhatsApp:</strong> se você conectar o seu, guardamos o número
          e o identificador que a Meta dá a ele, para saber de quem é cada
          mensagem. O texto vira um lançamento e não fica guardado no Nummia
          como conversa. Você pode desconectar a qualquer momento, o que apaga o
          número.
        </li>
        <li>
          <strong>Assinatura:</strong> plano, status e datas da assinatura. O
          CPF ou CNPJ pedido no checkout é enviado direto ao Asaas para emitir a
          cobrança e não fica guardado no Nummia. Dados de cartão são digitados
          no ambiente do Asaas e nunca passam por nós.
        </li>
        <li>
          <strong>Segurança:</strong> endereço IP, data e hora de acessos e
          ações importantes (login, troca de senha, exclusão de conta), e a
          chave da verificação em duas etapas, guardada criptografada.
        </li>
        <li>
          <strong>Origem do cadastro:</strong> de onde você chegou ao site no
          primeiro acesso (por exemplo, um post do Instagram ou o domínio do
          site que trouxe você), quando essa informação existe.
        </li>
      </ul>
    ),
  },
  {
    id: 'finalidades',
    title: 'Para que usamos e com qual base legal',
    content: (
      <ul>
        <li>
          <strong>Prestar o serviço</strong> — mostrar saldos, relatórios,
          alertas, metas e respostas do assistente (execução de contrato, art.
          7º, V, da LGPD).
        </li>
        <li>
          <strong>Cobrar a assinatura</strong> Premium (execução de contrato).
        </li>
        <li>
          <strong>Proteger a sua conta</strong> — limitar tentativas de login,
          bloquear robôs, verificação em duas etapas e registros de segurança
          (legítimo interesse e cumprimento de obrigação legal, art. 7º, II e
          IX).
        </li>
        <li>
          <strong>Enviar e-mails do sistema</strong>, como redefinição de senha
          e avisos sobre a conta (execução de contrato).
        </li>
        <li>
          <strong>Saber quais divulgações funcionam</strong> — contar quantos
          cadastros vieram de cada canal, sem cruzar com dados de outros sites
          (legítimo interesse, art. 7º, IX).
        </li>
      </ul>
    ),
  },
  {
    id: 'nao-fazemos',
    title: 'O que não fazemos',
    content: (
      <ul>
        <li>Não vendemos nem alugamos seus dados.</li>
        <li>Não exibimos anúncios nem compartilhamos dados com anunciantes.</li>
        <li>
          Não acessamos suas contas bancárias: só existe no Nummia o que você
          mesmo cadastra.
        </li>
        <li>
          Não usamos cookies de publicidade ou rastreamento. O navegador guarda
          apenas o necessário para manter você conectado e, por até 30 dias, de
          onde você chegou ao site. Um extrato que você compartilhe com o app
          instalado também fica no aparelho, só até ser aberto na tela de
          importação.
        </li>
        <li>
          Não recebemos o extrato que você analisa no Raio-X: a leitura acontece
          no seu aparelho. Ele só é enviado se você escolher salvar em uma conta
          e concluir o cadastro ou o login. Até lá, fica guardado no aparelho
          por no máximo uma hora.
        </li>
      </ul>
    ),
  },
  {
    id: 'compartilhamento',
    title: 'Com quem compartilhamos',
    content: (
      <>
        <p>
          <strong>Conta família.</strong> Se você convidar alguém para a sua
          conta família, essa pessoa passa a ver e lançar nas suas contas,
          cartões, movimentações, metas e contas a pagar, e vê também o seu nome
          e e-mail. Quem aceita um convite compartilha com o dono o próprio nome
          e e-mail e os lançamentos que fizer. O dono pode remover a pessoa, e a
          pessoa pode sair, a qualquer momento.
        </p>
        <p>
          Para funcionar, o Nummia usa fornecedores que tratam dados em nosso
          nome, apenas para as finalidades abaixo e sob obrigação de
          confidencialidade e segurança:
        </p>
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted/50 text-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">Fornecedor</th>
                <th className="px-3 py-2 font-medium">Para quê</th>
                <th className="px-3 py-2 font-medium">Onde</th>
              </tr>
            </thead>
            <tbody>
              {providers.map((p) => (
                <tr key={p.name} className="border-t">
                  <td className="px-3 py-2 font-medium text-foreground">
                    {p.name}
                  </td>
                  <td className="px-3 py-2">{p.purpose}</td>
                  <td className="px-3 py-2">{p.place}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          <strong>YouTube.</strong> A lista de vídeos em Notícias usa os
          serviços de API do YouTube. Não enviamos a ele a sua conta nem seus
          dados financeiros. As capas dos vídeos vêm dos servidores do Google,
          que recebem o seu endereço IP quando você abre essa lista. Vale a{' '}
          <a
            href="https://policies.google.com/privacy?hl=pt-BR"
            target="_blank"
            rel="noopener noreferrer"
          >
            Política de Privacidade do Google
          </a>
          .
        </p>
        <p>
          Também podemos fornecer dados quando houver ordem judicial ou
          obrigação legal.
        </p>
      </>
    ),
  },
  {
    id: 'transferencia',
    title: 'Transferência internacional',
    content: (
      <p>
        Parte da infraestrutura fica fora do Brasil, principalmente nos Estados
        Unidos. Essas transferências são feitas para prestar o serviço que você
        contratou (art. 33, IX, da LGPD) e com fornecedores que adotam padrões
        reconhecidos de segurança, como criptografia em trânsito e em repouso.
      </p>
    ),
  },
  {
    id: 'retencao',
    title: 'Por quanto tempo guardamos',
    content: (
      <ul>
        <li>
          <strong>Enquanto a conta existir</strong>, guardamos os dados
          necessários para o serviço.
        </li>
        <li>
          <strong>Ao excluir a conta</strong> (Configurações → Excluir minha
          conta), a assinatura é cancelada e o cadastro, os dados financeiros, o
          histórico do assistente e os dados da assinatura são apagados de forma
          definitiva na hora.
        </li>
        <li>
          <strong>Registros de segurança</strong> (ações e IP, sem dados
          financeiros) são mantidos por no mínimo 6 meses, como exige o Marco
          Civil da Internet (art. 15), e pelo tempo necessário para a defesa de
          direitos.
        </li>
        <li>
          O Asaas mantém os registros das cobranças pelo prazo exigido pelas
          normas fiscais e de pagamento.
        </li>
      </ul>
    ),
  },
  {
    id: 'direitos',
    title: 'Seus direitos',
    content: (
      <>
        <p>Pela LGPD (art. 18), você pode a qualquer momento:</p>
        <ul>
          <li>confirmar se tratamos seus dados e acessá-los;</li>
          <li>corrigir dados incompletos ou desatualizados;</li>
          <li>pedir a portabilidade ou uma cópia dos seus dados;</li>
          <li>
            pedir a eliminação dos dados — ou fazer isso você mesmo excluindo a
            conta;
          </li>
          <li>
            saber com quem compartilhamos seus dados e revogar consentimentos;
          </li>
          <li>reclamar à Autoridade Nacional de Proteção de Dados (ANPD).</li>
        </ul>
        <p>
          Grande parte disso você faz direto na plataforma (perfil em
          Configurações, edição dos lançamentos e exclusão da conta). Para o
          resto, escreva para <Mail /> a partir do e-mail cadastrado.
          Respondemos em até 15 dias.
        </p>
      </>
    ),
  },
  {
    id: 'seguranca',
    title: 'Como protegemos seus dados',
    content: (
      <ul>
        <li>Conexão sempre criptografada (HTTPS).</li>
        <li>Senhas guardadas com hash forte (BCrypt), nunca em texto.</li>
        <li>
          Verificação em duas etapas opcional, com a chave guardada
          criptografada.
        </li>
        <li>
          Limite de tentativas de login, bloqueio temporário após senhas erradas
          e verificação anti-robô.
        </li>
        <li>Cada usuário só acessa os próprios dados.</li>
      </ul>
    ),
  },
  {
    id: 'incidentes',
    title: 'Incidentes de segurança',
    content: (
      <p>
        Se acontecer um incidente que possa trazer risco ou dano relevante a
        você, avisaremos os usuários afetados e a ANPD, informando o que
        aconteceu e o que foi feito, como determina a LGPD (art. 48).
      </p>
    ),
  },
  {
    id: 'menores',
    title: 'Menores de idade',
    content: (
      <p>
        O Nummia é destinado a maiores de 18 anos. Se identificarmos uma conta
        de menor sem autorização dos responsáveis, ela será excluída.
      </p>
    ),
  },
  {
    id: 'alteracoes',
    title: 'Alterações desta Política',
    content: (
      <p>
        Esta Política pode ser atualizada. Mudanças relevantes serão avisadas
        por e-mail ou dentro da plataforma. Veja também os{' '}
        <Link to="/termos">Termos de Uso</Link>.
      </p>
    ),
  },
]

function PrivacyPage() {
  usePageMeta({
    title: 'Política de Privacidade',
    description:
      'Como o Nummia coleta, usa e protege os seus dados pessoais, em conformidade com a LGPD.',
    path: '/privacidade',
  })

  return (
    <LegalPage
      title="Política de Privacidade"
      intro={
        <p>
          Seus dados financeiros são sensíveis para você, e tratamos eles assim.
          Esta Política explica, em linguagem direta, quais dados o Nummia
          coleta, para quê, com quem compartilha e como você controla tudo isso,
          conforme a Lei Geral de Proteção de Dados (Lei nº 13.709/2018 — LGPD).
        </p>
      }
      sections={sections}
    />
  )
}
