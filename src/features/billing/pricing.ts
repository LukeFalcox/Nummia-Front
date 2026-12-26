/**
 * Preços e limites do plano Grátis mostrados no site. Precisam bater com o
 * application.yml do back e com o JSON-LD do index.html.
 */
export const PRICING = {
  monthly: 14.9,
  yearly: 149,
  /** `people`: pessoas na conta família, contando quem convida. */
  free: {
    accounts: 2,
    goals: 2,
    assistantQuestions: 10,
    imports: 5,
    people: 2,
  },
  premium: { people: 4 },
  /** Dias de Premium no cadastro, sem cartão (PREMIUM_TRIAL_DAYS no back). */
  trialDays: 14,
}

export const PREMIUM_FEATURES = [
  'Tudo do plano Grátis',
  'Contas e cartões ilimitados',
  'Metas ilimitadas',
  'Importação de extrato do banco sem limite',
  'Assistente sem limite de perguntas',
  `Conta família: até ${PRICING.premium.people} pessoas no mesmo orçamento`,
]
