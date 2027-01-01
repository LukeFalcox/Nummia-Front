import { normalize } from './statement-parser'

/**
 * Categoria pela descrição, com os nomes e as cores das categorias que toda conta nova já
 * tem (`CategoryService.java`). As regras são as mesmas da importação de extrato no back
 * (`CategorySuggester.java`): mude nos dois. "Pix e transferências" só existe no Raio-X: ao salvar na
 * conta, esses lançamentos entram em "Outras despesas".
 */
export const CATEGORY_COLORS = {
  Moradia: '#6366F1',
  Alimentação: '#F97316',
  Transporte: '#EAB308',
  Saúde: '#EF4444',
  Educação: '#8B5CF6',
  Lazer: '#EC4899',
  Compras: '#14B8A6',
  Assinaturas: '#A855F7',
  'Contas e serviços': '#64748B',
  'Pix e transferências': '#0EA5E9',
  'Outras despesas': '#94A3B8',
} as const

export type ExpenseCategory = keyof typeof CATEGORY_COLORS

/** A ordem importa: "mercado livre" (Compras) vem antes de "mercado" (Alimentação). */
const RULES: Array<[ExpenseCategory, RegExp]> = [
  [
    'Assinaturas',
    /\b(netflix|spotify|disney ?(plus|\+)?|hbo|max\.com|prime video|amazon ?prime|youtube|deezer|apple\.com|google one|icloud|globoplay|paramount|chatgpt|openai|canva|crunchyroll|telecine|premiere|xbox game pass|playstation plus|smart ?fit|gympass|wellhub|totalpass)/,
  ],
  [
    'Compras',
    /\b(amazon|mercado ?livre|shopee|magalu|magazine luiza|americanas|aliexpress|shein|renner|riachuelo|c&a|decathlon|casas bahia|kabum|leroy)/,
  ],
  [
    'Alimentação',
    /\b(ifood|ifd|uber ?eats|rappi|aiqfome|ze delivery|restaurante|lanchonete|lanches|padaria|panificadora|(super|hiper|mini)?mercado(?! ?(pago|livre))|atacad|assai|carrefour|pao de acucar|hortifruti|sacolao|acougue|burger|pizz|mcdonald|bk\b|subway|cafe\b|cafeteria|sorvet|acai|churrasc|sushi|outback)/,
  ],
  [
    'Transporte',
    /\b(uber(?!landia|aba)|99 ?(app|pop|taxi|tecnologia)|99 ?\*|cabify|(auto ?)?posto\b|combustive|gasolina|shell|ipiranga|petrobras|estacionamento|sem parar|conectcar|veloe|metro\b|bilhete unico|pedagio|onibus|cptm|sptrans)/,
  ],
  [
    'Saúde',
    /\b(farmacia|drogaria|drogasil|droga ?raia|raia\b|pague menos|panvel|hospital|clinica|laboratorio|unimed|amil\b|hapvida|odonto|dentista|psicolog)/,
  ],
  [
    'Moradia',
    /\b(aluguel|imobiliaria|quinto ?andar|condominio|financiamento imob)/,
  ],
  [
    'Contas e serviços',
    /\b(energia|enel\b|cemig|copel|cpfl|light\b|neoenergia|equatorial|sabesp|saneamento|agua\b|vivo\b|claro\b|tim\b|oi\b|internet|net servicos|iptu|ipva|impostos?\b|darf\b|tarifa|anuidade|iof\b|juros|seguro|comgas)/,
  ],
  [
    'Educação',
    /\b(escola|colegio|faculdade|universidade|curso|udemy|alura|livraria)/,
  ],
  [
    'Lazer',
    /\b(cinema|cinemark|ingresso|sympla|steam|playstation|xbox|bar\b|show\b|teatro|hotel|airbnb|booking)/,
  ],
  ['Pix e transferências', /\b(pix|ted|doc|tef|transferencia|transf|saque)\b/],
]

export function categorize(description: string): ExpenseCategory {
  const text = normalize(description)
  return RULES.find(([, rule]) => rule.test(text))?.[0] ?? 'Outras despesas'
}

const PAYMENT =
  /\b(pagamento|pagto|pgto|pgt|pag|deb(ito)? aut\w*)\b.*\b(fatura|cartao|cart(ao)? cred\w*)\b/
/** "Pagamento com cartão" é compra; faturas destas empresas são contas de consumo. */
const NOT_CARD =
  /\b(com (o )?cartao|cartao (de )?debito|estorno|vivo|claro|tim|oi|telefonica|internet|energia|enel|cemig|copel|cpfl|light|neoenergia|equatorial|sabesp|agua|luz|gas|comgas)\b/

/** Pagamento da fatura do cartão no extrato da conta. */
export function isCardPayment(description: string): boolean {
  const text = normalize(description)
  return PAYMENT.test(text) && !NOT_CARD.test(text)
}

/** Dinheiro guardado (aplicação, caixinha): mudou de lugar, não é gasto. */
export function isInvestment(description: string): boolean {
  const text = normalize(description)
  if (/\b(pix|ted|doc|boleto|compra|estorno|iof|imposto)\b/.test(text))
    return false
  return (
    /\b(aplicacao|aplic)\b/.test(text) ||
    (/\b(aplicado|aplicada|dinheiro guardado|guardad[oa]|deposito (na|em) caixinha|investimento)\b/.test(
      text,
    ) &&
      /\b(rdb|cdb|lci|lca|tesouro|poupanca|caixinha|cofrinho|porquinho|guardad[oa]|fundo)\b/.test(
        text,
      ))
  )
}
