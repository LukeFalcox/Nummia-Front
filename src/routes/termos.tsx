import { Link, createFileRoute } from '@tanstack/react-router'
import { PRICING } from '#/features/billing/pricing'
import { LEGAL } from '#/features/legal/legal-info'
import { LegalPage, Mail } from '#/features/legal/legal-page'
import type { LegalSection } from '#/features/legal/legal-page'
import { usePageMeta } from '#/lib/seo'

export const Route = createFileRoute('/termos')({
  component: TermsPage,
})

const sections: Array<LegalSection> = [
  {
    id: 'servico',
    title: 'O que é o Nummia',
    content: (
      <>
        <p>
          O Nummia é uma plataforma on-line de organização financeira pessoal,
          disponível em {LEGAL.siteUrl}. Nela você registra contas, cartões,
          receitas, despesas, limites por categoria e metas, acompanha
          relatórios e conversa com um assistente que responde dúvidas sobre os
          seus próprios dados.
        </p>
        <p>
          O Nummia é oferecido por <strong>{LEGAL.controllerName}</strong>{' '}
          (“nós”). Ao criar uma conta ou usar a plataforma, você (“usuário”)
          concorda com estes Termos e com a{' '}
          <Link to="/privacidade">Política de Privacidade</Link>.
        </p>
      </>
    ),
  },
  {
    id: 'nao-e-consultoria',
    title: 'O Nummia não é consultoria financeira',
    content: (
      <>
        <p>
          Relatórios, alertas, sugestões de limite e respostas do assistente são
          calculados a partir dos dados que você informa e têm caráter{' '}
          <strong>informativo e educativo</strong>. Eles não são recomendação de
          investimento, consultoria financeira, contábil, tributária ou
          jurídica.
        </p>
        <p>
          O Nummia não movimenta dinheiro, não acessa suas contas bancárias e
          não realiza pagamentos em seu nome. As decisões financeiras são sempre
          suas.
        </p>
        <p>
          As notícias e os vídeos mostrados em Investimentos são dos veículos e
          canais citados, que respondem pelo conteúdo. Os vídeos vêm do YouTube.
          Ao usar essa parte do Nummia, você também concorda com os{' '}
          <a
            href="https://www.youtube.com/t/terms"
            target="_blank"
            rel="noopener noreferrer"
          >
            Termos de Serviço do YouTube
          </a>
          .
        </p>
      </>
    ),
  },
  {
    id: 'conta',
    title: 'Cadastro e segurança da conta',
    content: (
      <ul>
        <li>
          Para usar o Nummia é preciso ter pelo menos 18 anos e informar dados
          verdadeiros (nome e e-mail).
        </li>
        <li>
          A conta é pessoal e intransferível. Você é responsável por manter a
          senha em sigilo e por tudo o que for feito com o seu acesso.
          Recomendamos ativar a verificação em duas etapas em Configurações.
        </li>
        <li>
          Se suspeitar de uso indevido, troque a senha e nos avise em <Mail />.
        </li>
      </ul>
    ),
  },
  {
    id: 'uso',
    title: 'Uso permitido',
    content: (
      <>
        <p>Ao usar o Nummia você se compromete a não:</p>
        <ul>
          <li>
            tentar acessar contas ou dados de outras pessoas, ou burlar
            mecanismos de segurança, limites de uso ou verificações anti-robô;
          </li>
          <li>
            usar robôs, scripts ou acessos automatizados que sobrecarreguem o
            serviço;
          </li>
          <li>
            usar a plataforma para fins ilegais, fraudulentos ou que violem
            direitos de terceiros.
          </li>
        </ul>
        <p>
          Podemos suspender ou encerrar contas que descumpram estas regras,
          avisando o usuário sempre que possível.
        </p>
      </>
    ),
  },
  {
    id: 'planos',
    title: 'Planos, pagamento e cancelamento',
    content: (
      <>
        <ul>
          <li>
            <strong>Grátis:</strong> uso sem custo, com limites de quantidade
            (contas, metas, pessoas na conta família e perguntas mensais ao
            assistente) exibidos na página Planos.
          </li>
          <li>
            <strong>Premium:</strong> assinatura mensal ou anual, com limites
            maiores ou sem limites, pelos valores informados na página Planos no
            momento da contratação.
          </li>
          <li>
            <strong>Teste grátis:</strong> contas novas começam com{' '}
            {PRICING.trialDays} dias de Premium, sem cartão e sem cobrança. No
            fim do prazo, a conta volta sozinha ao plano Grátis, sem perda dos
            dados.
          </li>
        </ul>
        <p>
          Os pagamentos (Pix, boleto ou cartão) são processados pelo Asaas,
          instituição de pagamento parceira. O Nummia não recebe nem armazena
          números de cartão.
        </p>
        <p>
          A assinatura é renovada automaticamente ao fim de cada período até ser
          cancelada. Você pode cancelar a qualquer momento na página Planos: não
          haverá novas cobranças e o Premium continua ativo até o fim do período
          já pago. Se um pagamento não for confirmado, a conta volta ao plano
          Grátis, sem perda dos dados.
        </p>
        <p>
          <strong>Direito de arrependimento:</strong> em até 7 dias a partir da
          primeira contratação, você pode desistir e receber o valor pago de
          volta (art. 49 do Código de Defesa do Consumidor). Basta pedir em{' '}
          <Mail />.
        </p>
        <p>
          Preços podem mudar; qualquer reajuste será avisado com pelo menos 30
          dias de antecedência e só vale a partir da renovação seguinte.
        </p>
      </>
    ),
  },
  {
    id: 'dados',
    title: 'Seus dados',
    content: (
      <p>
        Os dados financeiros que você cadastra são seus. Nós os usamos apenas
        para prestar o serviço, conforme a{' '}
        <Link to="/privacidade">Política de Privacidade</Link>. Você pode
        excluir a conta e todos os dados a qualquer momento em Configurações.
      </p>
    ),
  },
  {
    id: 'disponibilidade',
    title: 'Disponibilidade e responsabilidade',
    content: (
      <>
        <p>
          Trabalhamos para manter o Nummia disponível e seguro, mas o serviço
          pode passar por manutenções, instabilidades ou falhas de fornecedores
          (hospedagem, internet, meios de pagamento). Nesses casos, faremos o
          possível para restabelecê-lo rapidamente.
        </p>
        <p>
          Como os relatórios dependem dos dados informados por você, não
          respondemos por decisões tomadas com base em informações incompletas
          ou incorretas. Nada nestes Termos limita direitos garantidos pelo
          Código de Defesa do Consumidor.
        </p>
      </>
    ),
  },
  {
    id: 'propriedade',
    title: 'Propriedade intelectual',
    content: (
      <p>
        A marca Nummia, o software, o design e os textos da plataforma pertencem
        ao seu titular. O uso do Nummia não transfere nenhum desses direitos ao
        usuário.
      </p>
    ),
  },
  {
    id: 'encerramento',
    title: 'Encerramento da conta',
    content: (
      <p>
        Você pode encerrar a conta quando quiser, em Configurações → Excluir
        minha conta. A exclusão cancela a assinatura e apaga os seus dados de
        forma definitiva, conforme a Política de Privacidade.
      </p>
    ),
  },
  {
    id: 'alteracoes',
    title: 'Alterações destes Termos',
    content: (
      <p>
        Podemos atualizar estes Termos para refletir mudanças no serviço ou na
        lei. Mudanças relevantes serão avisadas por e-mail ou dentro da
        plataforma antes de entrarem em vigor. A data da última atualização fica
        no topo desta página.
      </p>
    ),
  },
  {
    id: 'lei',
    title: 'Lei aplicável e contato',
    content: (
      <p>
        Estes Termos seguem a legislação brasileira. Eventuais disputas podem
        ser levadas ao foro do domicílio do usuário consumidor. Antes disso,
        fale com a gente em <Mail /> — a maioria das questões se resolve por lá.
      </p>
    ),
  },
]

function TermsPage() {
  usePageMeta({
    title: 'Termos de Uso',
    description:
      'Regras de uso do Nummia: planos, pagamento, cancelamento, direito de arrependimento e responsabilidades.',
    path: '/termos',
  })

  return (
    <LegalPage
      title="Termos de Uso"
      intro={
        <p>
          Estes Termos explicam as regras para usar o Nummia: o que oferecemos,
          o que esperamos de você e como funcionam os planos pagos. Leia com
          atenção — é um texto curto.
        </p>
      }
      sections={sections}
    />
  )
}
