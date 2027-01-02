import { expect, test } from '@playwright/test'
import type { Investment } from '../src/api/types'
import {
  detailedAllocation,
  sectorLabel,
} from '../src/features/investments/subclasses'

/** Divisão da carteira aberta em subcategorias (números fictícios). */

const investment = (
  name: string,
  balance: number,
  change: Partial<Investment> = {},
): Investment => ({
  id: name,
  source: 'OPEN_FINANCE',
  name,
  code: name,
  type: 'EQUITY',
  subtype: 'STOCK',
  balance,
  updatedAt: '2027-01-01T12:00:00Z',
  ...change,
})
const fii = (name: string, balance: number, change?: Partial<Investment>) =>
  investment(name, balance, { subtype: 'REAL_ESTATE_FUND', ...change })
const title = (name: string, balance: number, subtype?: string) =>
  investment(name, balance, { type: 'FIXED_INCOME', code: undefined, subtype })

const view = (investments: Array<Investment>) =>
  detailedAllocation(investments).map((s) => [
    s.label,
    s.balance,
    s.parts.map((p) => [p.label, p.balance]),
  ])

test('cada classe abre nas suas subcategorias', () => {
  expect(
    view([
      fii('XPLG11', 300),
      fii('HGRE11', 100),
      fii('KNSC11', 350),
      // Trocou de código e não está na lista: vale o tipo que a API leu.
      fii('PCIP11', 50, { fundType: 'PAPER' }),
      fii('ZZZZ11', 10),
      investment('BBAS3', 200, { sector: 'Bancos' }),
      investment('TAEE4', 90, { sector: 'Emp. Adm. Part. - Energia Elétrica' }),
      investment('JBSS32', 20),
      title('Tesouro IPCA+ 2035', 40, 'TREASURY'),
      title('Tesouro Selic 2029', 20),
      title('CDB - NU FINANCEIRA', 70, 'CDB'),
      title('RDB Nubank', 5),
    ]),
  ).toEqual([
    [
      'Fundos imobiliários',
      810,
      [
        ['Tijolo (imóveis)', 400],
        ['Papel (CRIs e outros títulos)', 400],
        ['Não classificados', 10],
      ],
    ],
    [
      'Ações',
      310,
      [
        ['Bancos', 200],
        ['Energia Elétrica', 90],
        ['BDRs (exterior)', 20],
      ],
    ],
    [
      'Renda fixa',
      135,
      [
        ['CDB', 70],
        ['Tesouro Direto', 60],
        ['RDB', 5],
      ],
    ],
  ])
})

test('sem nada a dizer, a classe fica fechada', () => {
  expect(
    view([
      investment('PETR4', 100),
      investment('BTC', 50, { type: 'CRYPTO', subtype: undefined }),
      investment('COE X', 20, { type: 'COE', subtype: 'STRUCTURED_NOTE' }),
    ]),
  ).toEqual([
    ['Ações', 100, []],
    ['Cripto', 50, []],
    ['COE', 20, []],
  ])
})

test('o setor da CVM fica legível', () => {
  expect(sectorLabel('Emp. Adm. Part. - Energia Elétrica')).toBe(
    'Energia Elétrica',
  )
  expect(sectorLabel('Emp. Adm. Part. - Sem Setor Principal')).toBe('Holdings')
  expect(sectorLabel('Petróleo e Gás')).toBe('Petróleo e Gás')
  expect(sectorLabel(undefined)).toBeUndefined()
})
