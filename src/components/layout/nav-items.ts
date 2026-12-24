import {
  ArrowLeftRight,
  Bot,
  CalendarClock,
  ChartColumn,
  Crown,
  LayoutDashboard,
  PieChart,
  Settings,
  Target,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

export interface NavItem {
  to:
    | '/dashboard'
    | '/movimentacoes'
    | '/relatorios'
    | '/contas-a-pagar'
    | '/contas'
    | '/categorias'
    | '/metas'
    | '/investimentos'
    | '/assistente'
    | '/planos'
    | '/configuracoes'
  label: string
  icon: LucideIcon
}

export const mainNav: Array<NavItem> = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/movimentacoes', label: 'Movimentações', icon: ArrowLeftRight },
  { to: '/relatorios', label: 'Relatórios', icon: ChartColumn },
  {
    to: '/contas-a-pagar',
    label: 'Contas a pagar',
    icon: CalendarClock,
  },
  { to: '/contas', label: 'Contas e cartões', icon: Wallet },
  { to: '/categorias', label: 'Categorias e limites', icon: PieChart },
  { to: '/metas', label: 'Metas', icon: Target },
  { to: '/investimentos', label: 'Investimentos', icon: TrendingUp },
  { to: '/assistente', label: 'Assistente', icon: Bot },
]

export const secondaryNav: Array<NavItem> = [
  { to: '/planos', label: 'Planos', icon: Crown },
  { to: '/configuracoes', label: 'Configurações', icon: Settings },
]
