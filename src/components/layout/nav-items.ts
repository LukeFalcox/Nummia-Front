import {
  ArrowLeftRight,
  Bot,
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
  { to: '/dashboard', label: 'Home', icon: LayoutDashboard },
  { to: '/movimentacoes', label: 'Movimentações', icon: ArrowLeftRight },
  { to: '/relatorios', label: 'Relatórios', icon: ChartColumn },
  { to: '/contas', label: 'Financeiro', icon: Wallet },
  { to: '/categorias', label: 'Categorias e limites', icon: PieChart },
  { to: '/metas', label: 'Metas', icon: Target },
  { to: '/investimentos', label: 'Investimentos', icon: TrendingUp },
  { to: '/assistente', label: 'Assistente', icon: Bot },
]

export const secondaryNav: Array<NavItem> = [
  { to: '/planos', label: 'Planos', icon: Crown },
  { to: '/configuracoes', label: 'Configurações', icon: Settings },
]
