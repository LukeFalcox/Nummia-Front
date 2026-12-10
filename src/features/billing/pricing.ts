/**
 * Preços e limites do plano Grátis mostrados no site. Precisam bater com o
 * application.yml do back e com o JSON-LD do index.html.
 */
export const PRICING = {
  monthly: 14.9,
  yearly: 149,
  free: { accounts: 2, goals: 2, assistantQuestions: 10, imports: 1 },
}

export const PREMIUM_FEATURES = [
  'Tudo do plano Grátis',
  'Contas e cartões ilimitados',
  'Metas ilimitadas',
  'Importação de extrato do banco sem limite',
  'Assistente sem limite de perguntas',
  'Conta família: até 4 pessoas no mesmo orçamento',
]
