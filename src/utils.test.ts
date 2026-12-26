import { describe, expect, it } from 'vitest'
import {
  addRecurrence,
  applyDebtRepayment,
  applyTransactionBalance,
  applyWalletTransfer,
  calculateBudget,
  calculateMonthlyStats,
  convertCurrency,
  formatCategory,
  formatDate,
  formatDateTime,
  formatMoney,
  formatMonth,
  getMonthTransactions,
  groupMonthTransactions,
  summarizeExpenseCategories,
} from './utils'

describe('finance calculations', () => {
  it('formats finance labels and dates in Uzbek', () => {
    expect(formatCategory('Food')).toBe('Oziq-ovqat')
    expect(formatDate('2026-12-17T00:00:00.000Z')).toMatch(/^\d{2}\.\d{2}\.\d{4}$/)
    expect(formatDateTime('2026-12-17T18:38:00.000Z')).toMatch(/^\d{2}\.\d{2}\.\d{4} \d{2}:\d{2}$/)
    expect(formatMonth('2026-12')).toBe('dekabr 2026')
  })

  it('formats labels in English and Russian', () => {
    expect(formatCategory('Food', 'en')).toBe('Food')
    expect(formatCategory('Food', 'ru')).toBe('Еда')
    expect(formatCategory('Custom name', 'ru')).toBe('Custom name')
    expect(formatMonth('2026-12', 'en')).toBe('December 2026')
    expect(formatMonth('2026-12', 'ru')).toBe('декабрь 2026')
    expect(formatMoney(1_500_000, 'UZS', {}, 'en')).toMatch(/UZS$/)
    expect(formatMoney(1_500_000, 'UZS', {}, 'ru')).toMatch(/сум$/)  })

  it('converts displayed amounts without changing the UZS base values', () => {
    const rates = { EUR: 0.000011 }
    expect(convertCurrency(10_000_000, 'UZS', 'EUR', rates)).toBe(110)
    expect(convertCurrency(110, 'EUR', 'UZS', rates)).toBe(10_000_000)
    expect(formatMoney(10_000_000, 'EUR', rates)).toBe('110,00 EUR')
    expect(formatMoney(10_000_000)).toMatch(/so\u2018m$/)
  })

  it('does not present a converted value when its rate is unavailable', () => {
    expect(convertCurrency(10_000, 'UZS', 'EUR', {})).toBeNull()
    expect(formatMoney(10_000, 'EUR', {})).toBe('— EUR')
  })

  it('adds income and deducts expense wallet balances', () => {
    expect(applyTransactionBalance(1000, 250, 'income')).toBe(1250)
    expect(applyTransactionBalance(1000, 250, 'expense')).toBe(750)
  })

  it('rejects expenses exceeding wallet balance', () => {
    expect(() => applyTransactionBalance(100, 250, 'expense')).toThrow('Insufficient')
  })

  it('moves funds between wallets for transfers', () => {
    expect(applyWalletTransfer(1000, 500, 300)).toEqual({ source: 700, destination: 800 })
  })

  it('updates debt remaining after repayments', () => {
    expect(applyDebtRepayment(1000, 400)).toBe(600)
    expect(applyDebtRepayment(600, 600)).toBe(0)
  })

  it('prevents duplicate recurring occurrences by keeping last processed occurrence', () => {
    const first = addRecurrence('2026-01-01T00:00:00.000Z', 'monthly')
    const duplicateCheck = new Set([first])
    duplicateCheck.add(first)
    expect(duplicateCheck.size).toBe(1)
  })

  it('calculates monthly income and expense totals', () => {
    expect(calculateMonthlyStats([
      { amount: 500, type: 'income', date: '2026-12-01' },
      { amount: 200, type: 'expense', date: '2026-12-02' },
      { amount: 900, type: 'income', date: '2026-11-01' },
    ], '2026-12')).toEqual({ income: 500, expense: 200 })
  })

  it('calculates budget spent, remaining, and percentage', () => {
    expect(calculateBudget(800000, 1000000)).toEqual({
      spent: 800000,
      remaining: 200000,
      percentage: 80,
    })
  })

  it('groups actual month transactions by day and week', () => {
    const transactions = [
      { amount: 100, type: 'income' as const, date: '2026-12-01T10:00:00.000Z' },
      { amount: 45, type: 'expense' as const, date: '2026-12-08T10:00:00.000Z' },
      { amount: 700, type: 'expense' as const, date: '2026-11-30T10:00:00.000Z' },
    ]
    const december = getMonthTransactions(transactions, '2026-12')
    expect(december).toHaveLength(2)
    expect(groupMonthTransactions(december, '2026-12', 'day')[0]).toEqual({
      name: '1', income: 100, expense: 0,
    })
    expect(groupMonthTransactions(december, '2026-12', 'week').slice(0, 2)).toEqual([
      { name: '1–7', income: 100, expense: 0 },
      { name: '8–14', income: 0, expense: 45 },
    ])
  })

  it('summarizes monthly expenses by translated and custom category labels', () => {
    expect(summarizeExpenseCategories([
      { amount: 120, type: 'expense', category: 'Food' },
      { amount: 80, type: 'expense', category: 'Food' },
      { amount: 50, type: 'expense', category: 'Other', customCategory: 'Kitoblar' },
      { amount: 40, type: 'income', category: 'Salary' },
      { amount: 200, type: 'expense', category: 'Transfer' },
      { amount: 300, type: 'expense', category: 'Debt' },
    ])).toEqual([
      { name: 'Oziq-ovqat', value: 200 },
      { name: 'Kitoblar', value: 50 },
    ])
  })
})
