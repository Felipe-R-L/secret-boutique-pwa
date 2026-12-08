import { Header } from '@/components/header';
import { Footer } from '@/components/footer';
import { Lock } from 'lucide-react';
import Link from 'next/link';
import { pageMetadata } from '@/lib/seo';
import { CONTACT_EMAIL } from '@/lib/site';
import { DELIVERY_AREA_LABEL } from '@/lib/delivery-zones';

export const metadata = pageMetadata({
  title: 'Política de Privacidade',
  description:
    'Como a Secret Boutique trata seus dados: coletamos só o essencial, não usamos cookies de rastreamento e nunca vendemos suas informações.',
  path: '/privacidade',
});


const sections = [
  {
    title: '1. Quem somos',
    body: [
      `A The Secret Boutique é uma loja online de produtos de bem-estar sexual e autocuidado, com retirada presencial no JR Dallas Motel, em Pitangueiras/SP, e entrega por motoboy em ${DELIVERY_AREA_LABEL}. Para fins da Lei Geral de Proteção de Dados (LGPD, Lei nº 13.709/2018), somos a controladora dos dados descritos nesta política.`,
    ],
  },
  {
    title: '2. Quais dados coletamos e para quê',
    body: [
      'Dados do pedido — nome, email, número do quarto (apenas se você escolher entrega no quarto), endereço de entrega (apenas se você escolher entrega por motoboy), itens comprados e código de retirada. Usamos essas informações exclusivamente para processar o seu pedido, enviar o comprovante com o código de retirada por email e viabilizar a retirada ou a entrega. Base legal: execução de contrato.',
      'Dados de pagamento — nome completo, CPF e email são exigidos pelo Banco Central para pagamentos via PIX e são transmitidos diretamente ao Mercado Pago, que processa o pagamento. O CPF não é armazenado em nossos sistemas. O tratamento desses dados pelo Mercado Pago segue a política de privacidade deles.',
      'Avaliações anônimas — as avaliações de produtos não pedem nem exibem nenhuma identificação. Para impedir spam e abuso, guardamos apenas um identificador técnico irreversível (hash criptográfico do endereço IP), que não permite identificar você. Base legal: legítimo interesse.',
      'Métricas de uso — usamos o Vercel Analytics, uma ferramenta de métricas sem cookies que coleta dados agregados e anônimos (como páginas visitadas), sem identificar visitantes individualmente.',
      'Métricas da loja — para entender onde as pessoas desistem da compra, registramos eventos anônimos de navegação (como abrir um produto, adicionar ao carrinho e avançar no checkout). Cada navegador recebe um código aleatório guardado no armazenamento local; ele não contém nome, email, CPF nem endereço IP, e não é cruzado com seus pedidos. Se o seu navegador estiver com "Não rastrear" (Do Not Track) ativado, nada é registrado.',
    ],
  },
  {
    title: '3. Cookies e armazenamento local',
    body: [
      'Não usamos cookies de rastreamento, publicidade ou perfilamento. Por isso você não vê banners de consentimento invasivos por aqui.',
      'Seu carrinho fica salvo apenas no seu navegador (armazenamento de sessão, apagado ao fechar o navegador). O histórico de pedidos e códigos de retirada fica no armazenamento local do seu dispositivo — nós não temos acesso a ele, e você pode limpá-lo quando quiser nas configurações do navegador.',
      'Cookies de sessão são usados somente na área administrativa interna da loja, por funcionários autenticados.',
    ],
  },
  {
    title: '4. Com quem compartilhamos',
    body: [
      'Compartilhamos dados apenas com os operadores estritamente necessários para a loja funcionar: Mercado Pago (processamento do pagamento PIX), Resend (envio do email de comprovante), Supabase (banco de dados) e Vercel (hospedagem do site).',
      'Nunca vendemos seus dados e não os usamos para marketing, remarketing ou publicidade.',
    ],
  },
  {
    title: '5. Por quanto tempo guardamos',
    body: [
      'Os dados do pedido são mantidos pelo tempo necessário para concluir a retirada e cumprir obrigações fiscais e legais. Depois disso, podem ser excluídos ou anonimizados.',
    ],
  },
  {
    title: '6. Seus direitos',
    body: [
      'A LGPD garante a você, entre outros, os direitos de confirmação de tratamento, acesso, correção, anonimização e eliminação dos seus dados. Para exercê-los, fale com a gente pelo email abaixo ou presencialmente na recepção do JR Dallas Motel.',
    ],
  },
  {
    title: '7. Idade mínima',
    body: [
      'Este site vende produtos destinados exclusivamente a maiores de 18 anos. Não coletamos dados de menores de idade de forma intencional.',
    ],
  },
  {
    title: '8. Segurança',
    body: [
      'Todo o tráfego do site é criptografado (HTTPS), o acesso ao banco de dados é restrito e os dados de pagamento sensíveis (como o CPF) não ficam em nossos servidores.',
    ],
  },
  {
    title: '9. Alterações desta política',
    body: [
      'Podemos atualizar esta política para refletir mudanças na loja. A data da última atualização está sempre indicada abaixo.',
    ],
  },
];

export default function PrivacidadePage() {
  return (
    <div className='min-h-screen bg-background'>
      <Header />

      <main className='px-safe'>
        <section className='relative overflow-hidden bg-linear-to-b from-pastel-lavender/15 to-background'>
          <div className='relative mx-auto max-w-2xl px-4 py-10 text-center md:px-6 md:py-16'>
            <p className='mb-4 inline-flex items-center gap-1.5 rounded-full bg-pastel-lavender/40 px-3 py-1 text-xs font-medium text-foreground md:text-sm'>
              <Lock className='size-3.5 text-brand' aria-hidden />
              Transparência
            </p>
            <h1 className='text-h1 text-balance text-foreground md:text-4xl md:leading-tight lg:text-5xl'>
              Política de Privacidade
            </h1>
            <p className='mx-auto mt-4 max-w-xl text-base leading-relaxed text-muted-foreground md:text-lg'>
              Privacidade é a base desta loja. Aqui está, em linguagem simples,
              exatamente o que coletamos, por quê, e o que nunca fazemos com os
              seus dados.
            </p>
          </div>
        </section>

        <section className='mx-auto max-w-2xl px-4 pb-12 md:px-6 md:pb-20'>
          <div className='space-y-8 md:space-y-10'>
            {sections.map(section => (
              <section key={section.title} className='space-y-3'>
                {/* 20px no celular: em 22px a troca da fonte quebrava "…e para
                    quê" numa 2ª linha e empurrava o texto (CLS 0,007 em 390). */}
                <h2 className='text-h2 text-foreground max-md:text-xl max-md:leading-7'>
                  {section.title}
                </h2>
                {section.body.map((paragraph, index) => (
                  <p
                    key={index}
                    className='text-base leading-relaxed text-muted-foreground'
                  >
                    {paragraph}
                  </p>
                ))}
              </section>
            ))}

            <div className='rounded-card bg-pastel-rose/20 p-5 md:p-6'>
              <p className='text-sm leading-relaxed text-foreground'>
                <strong>Contato para assuntos de privacidade:</strong>{' '}
                <a
                  href={`mailto:${CONTACT_EMAIL}`}
                  className='break-words font-medium text-brand underline underline-offset-4'
                >
                  {CONTACT_EMAIL}
                </a>
                <br />
                Última atualização: 12 de junho de 2026.
              </p>
            </div>

            <p className='text-sm text-muted-foreground'>
              Veja também{' '}
              <Link
                href='/como-funciona'
                className='font-medium text-brand underline underline-offset-4'
              >
                como funciona a retirada anônima
              </Link>
              .
            </p>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
