import { toISODate } from '#/lib/utils'
import type { Statement } from './statement-parser'

/** Lançamentos inventados: [dias atrás, descrição, valor em centavos]. */
const ROWS: Array<[number, string, number]> = [
  [59, 'Salário Empresa Exemplo', 480000],
  [58, 'Pix enviado Aluguel', -145000],
  [57, 'Supermercado Bom Preço', -31240],
  [55, 'NETFLIX.COM', -4490],
  [54, 'IFD*IFOOD', -5480],
  [52, 'UBER *TRIP', -2390],
  [51, 'Drogaria Central', -6790],
  [50, 'Academia Corpo Ativo', -11990],
  [48, 'IFD*IFOOD', -7230],
  [47, 'Posto Avenida', -18000],
  [46, 'SPOTIFY', -2390],
  [44, 'UBER *TRIP', -1870],
  [43, 'Padaria Estrela', -1650],
  [41, 'Enel Energia', -18730],
  [40, 'IFD*IFOOD', -4890],
  [38, 'Shopee', -8990],
  [36, 'UBER *TRIP', -3120],
  [35, 'Padaria Estrela', -2210],
  [33, 'IFD*IFOOD', -6640],
  [29, 'Salário Empresa Exemplo', 480000],
  [28, 'Pix enviado Aluguel', -145000],
  [27, 'Supermercado Bom Preço', -28915],
  [25, 'NETFLIX.COM', -4490],
  [24, 'IFD*IFOOD', -5990],
  [22, 'UBER *TRIP', -2740],
  [20, 'Academia Corpo Ativo', -11990],
  [19, 'Restaurante Mar Azul', -28600],
  [17, 'IFD*IFOOD', -8120],
  [16, 'SPOTIFY', -2390],
  [15, 'Posto Avenida', -19500],
  [13, 'Padaria Estrela', -1890],
  [11, 'Enel Energia', -17680],
  [10, 'UBER *TRIP', -2260],
  [8, 'IFD*IFOOD', -5370],
  [6, 'Cinema Center', -7200],
  [4, 'Papelaria Central', -2450],
  [2, 'Banca da Praça', -1500],
  [1, 'UBER *TRIP', -2980],
]

/** Extrato de exemplo, para ver o Raio-X sem ter um arquivo à mão. */
export function sampleStatement(): Statement {
  const today = new Date()
  return {
    kind: 'bank',
    rows: ROWS.map(([daysAgo, description, cents]) => ({
      date: toISODate(
        new Date(
          today.getFullYear(),
          today.getMonth(),
          today.getDate() - daysAgo,
        ),
      ),
      description,
      cents,
    })),
  }
}
