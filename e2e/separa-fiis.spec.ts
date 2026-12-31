import { expect, test } from '@playwright/test'
import type { Investment } from '../src/api/types'
import { allocation, investmentKind } from '../src/features/investments/fiis'

/** FIIs separados das ações, venham da XP (tipo EQUITY) ou da planilha da B3 (tipo MUTUAL_FUND). */

const investment = (change: Partial<Investment>): Investment => ({
  id: change.code ?? 'x',
  source: 'OPEN_FINANCE',
  name: change.code ?? 'x',
  type: 'EQUITY',
  balance: 100,
  updatedAt: '2026-12-31T12:00:00Z',
  ...change,
})

test('FIIs e ações ficam em classes diferentes', () => {
  const fromXp = investment({ code: 'XPLG11', subtype: 'REAL_ESTATE_FUND' })
  const fromB3 = investment({
    source: 'B3',
    code: 'HGLG11',
    name: 'HGLG11 - FII FICTICIO',
    type: 'MUTUAL_FUND',
  })
  const stock = investment({ code: 'PETR4', subtype: 'STOCK' })
  const unit = investment({ code: 'TAEE11', subtype: 'STOCK' })
  expect([fromXp, fromB3, stock, unit].map(investmentKind)).toEqual([
    'FII',
    'FII',
    'EQUITY',
    'EQUITY',
  ])
  expect(
    allocation([fromXp, fromB3, stock]).map((s) => [s.label, s.balance]),
  ).toEqual([
    ['Fundos imobiliários', 200],
    ['Ações', 100],
  ])
})
