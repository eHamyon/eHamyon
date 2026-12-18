import Dexie, { type EntityTable } from 'dexie'
import type {
  AppNotification,
  Budget,
  Category,
  Debt,
  RecurringExpense,
  RecurringIncome,
  Transaction,
  Wallet,
} from './types'

export class EHamyonDB extends Dexie {
  wallets!: EntityTable<Wallet, 'id'>
  categories!: EntityTable<Category, 'id'>
  transactions!: EntityTable<Transaction, 'id'>
  debts!: EntityTable<Debt, 'id'>
  recurringIncomes!: EntityTable<RecurringIncome, 'id'>
  recurringExpenses!: EntityTable<RecurringExpense, 'id'>
  budgets!: EntityTable<Budget, 'id'>
  notifications!: EntityTable<AppNotification, 'id'>

  constructor() {
    super('EHamyonDB')
    this.version(1).stores({
      wallets: 'id, name, createdAt',
      categories: 'id, name, type',
      transactions: 'id, type, category, walletId, date, createdAt',
      debts: 'id, type, walletId, date, dueDate, status',
      recurringIncomes: 'id, recurrence, nextDate, active',
      recurringExpenses: 'id, recurrence, nextDate, active',
      budgets: 'id, month',
      notifications: 'id, type, read, createdAt',
    })
  }
}

export const db = new EHamyonDB()
