export type TransactionType = 'income' | 'expense'
export type DebtType = 'borrowed' | 'lent'
export type Recurrence = 'daily' | 'weekly' | 'monthly'

export interface Wallet {
  id: string
  name: string
  balance: number
  color: string
  icon: 'cash' | 'bank' | 'savings'
  createdAt: string
}

export interface Category {
  id: string
  name: string
  type: TransactionType
  custom?: boolean
}

export interface Transaction {
  id: string
  amount: number
  type: TransactionType
  category: string
  customCategory?: string
  walletId: string
  date: string
  description?: string
  transferPairId?: string
  debtId?: string
  debtAction?: 'created' | 'repaid'
  createdAt: string
}

export interface Debt {
  id: string
  person: string
  amount: number
  remaining: number
  type: DebtType
  walletId: string
  date: string
  dueDate?: string
  description?: string
  status: 'active' | 'completed'
  repayments: { id: string; amount: number; date: string }[]
  createdAt: string
}

export interface RecurringIncome {
  id: string
  name: string
  amount: number
  walletId: string
  category: string
  recurrence: Recurrence
  nextDate: string
  lastProcessed?: string
  active: boolean
  createdAt: string
}

export interface RecurringExpense {
  id: string
  name: string
  amount: number
  category: string
  recurrence: Recurrence
  nextDate: string
  active: boolean
  createdAt: string
}

export interface Budget {
  id: string
  month: string
  amount: number
  threshold80: boolean
  threshold100: boolean
  thresholdOver: boolean
  createdAt: string
}

export interface AppNotification {
  id: string
  title: string
  message: string
  type: 'budget' | 'wallet' | 'reminder' | 'debt'
  read: boolean
  createdAt: string
}
