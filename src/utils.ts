import { getLanguage, locales, type Language } from './i18n'

export const uid = () => crypto.randomUUID()

export const currencyCodes = ['UZS', 'USD', 'EUR', 'RUB'] as const
export type CurrencyCode = typeof currencyCodes[number]
export type ExchangeRates = Partial<Record<CurrencyCode, number>>

export function isCurrencyCode(value: string | null): value is CurrencyCode {
  return value !== null && currencyCodes.some((code) => code === value)
}

export function convertCurrency(amount: number, from: CurrencyCode, to: CurrencyCode, rates: ExchangeRates): number | null {
  if (!Number.isFinite(amount)) return null
  const fromRate = from === 'UZS' ? 1 : rates[from]
  const toRate = to === 'UZS' ? 1 : rates[to]
  if (!fromRate || !toRate || !Number.isFinite(fromRate) || !Number.isFinite(toRate)) return null
  return amount / fromRate * toRate
}

const uzsSuffix: Record<Language, string> = { uz: ' so\u2018m', en: ' UZS', ru: ' сум' }

export function formatMoney(amount: number, currency: CurrencyCode = 'UZS', rates: ExchangeRates = {}, language: Language = getLanguage()) {
  const locale = locales[language]
  if (currency === 'UZS') return new Intl.NumberFormat(locale).format(amount) + uzsSuffix[language]
  const converted = convertCurrency(amount, 'UZS', currency, rates)
  if (converted === null) return `— ${currency}`
  return `${new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(converted)} ${currency}`
}

export function formatCompactMoney(amount: number, currency: CurrencyCode, rates: ExchangeRates, language: Language = getLanguage()) {
  const converted = convertCurrency(amount, 'UZS', currency, rates)
  if (converted === null) return `— ${currency}`
  const compact = new Intl.NumberFormat(locales[language], { notation: 'compact', maximumFractionDigits: 1 }).format(converted)
  return currency === 'UZS' ? compact : `${compact} ${currency}`
}

export function formatDate(value: string) {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) throw new Error('Invalid date')
  return `${String(date.getDate()).padStart(2, '0')}.${String(date.getMonth() + 1).padStart(2, '0')}.${date.getFullYear()}`
}

export function formatDateTime(value: string, language: Language = getLanguage()) {
  const date = new Date(value)
  const time = new Intl.DateTimeFormat(locales[language], { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date)
  return `${formatDate(value)} ${time}`
}

const monthNames: Record<Language, string[]> = {
  uz: ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  ru: ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'],
}

export function formatMonth(value: string, language: Language = getLanguage()) {
  const [year, month] = value.split('-')
  return `${monthNames[language][Number(month) - 1]} ${year}`
}

const categoryLabels: Record<Language, Record<string, string>> = {
  uz: {
    Food: 'Oziq-ovqat', Transport: 'Yo‘l xarajatlari', Education: 'Ta’lim', Shopping: 'Xaridlar', Health: 'Sog‘liq',
    Housing: 'Uy-joy', Entertainment: 'Ko‘ngilochar', Salary: 'Maosh', Gifts: 'Sovg‘alar', Other: 'Boshqa',
    Transfer: 'O‘tkazma', Debt: 'Qarz',
  },
  en: {
    Food: 'Food', Transport: 'Transport', Education: 'Education', Shopping: 'Shopping', Health: 'Health',
    Housing: 'Housing', Entertainment: 'Entertainment', Salary: 'Salary', Gifts: 'Gifts', Other: 'Other',
    Transfer: 'Transfer', Debt: 'Debt',
  },
  ru: {
    Food: 'Еда', Transport: 'Транспорт', Education: 'Образование', Shopping: 'Покупки', Health: 'Здоровье',
    Housing: 'Жильё', Entertainment: 'Развлечения', Salary: 'Зарплата', Gifts: 'Подарки', Other: 'Другое',
    Transfer: 'Перевод', Debt: 'Долг',
  },
}

export function formatCategory(value: string, language: Language = getLanguage()) {
  return categoryLabels[language][value] ?? value
}

export function summarizeExpenseCategories(
  transactions: { amount: number; type: 'income' | 'expense'; category: string; customCategory?: string }[],
) {
  const totals = new Map<string, number>()
  for (const transaction of transactions) {
    if (transaction.type !== 'expense' || transaction.category === 'Transfer' || transaction.category === 'Debt') continue
    const name = transaction.customCategory?.trim() || formatCategory(transaction.category)
    totals.set(name, (totals.get(name) ?? 0) + transaction.amount)
  }
  return Array.from(totals, ([name, value]) => ({ name, value }))
    .sort((left, right) => right.value - left.value)
}

const recurrenceLabels: Record<Language, Record<'daily' | 'weekly' | 'monthly', string>> = {
  uz: { daily: 'Har kuni', weekly: 'Har hafta', monthly: 'Har oy' },
  en: { daily: 'Every day', weekly: 'Every week', monthly: 'Every month' },
  ru: { daily: 'Каждый день', weekly: 'Каждую неделю', monthly: 'Каждый месяц' },
}

export function formatRecurrence(value: 'daily' | 'weekly' | 'monthly', language: Language = getLanguage()) {
  return recurrenceLabels[language][value]
}

export function monthKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

export function addRecurrence(date: string, recurrence: 'daily' | 'weekly' | 'monthly') {
  const d = new Date(date)
  if (recurrence === 'daily') d.setDate(d.getDate() + 1)
  if (recurrence === 'weekly') d.setDate(d.getDate() + 7)
  if (recurrence === 'monthly') d.setMonth(d.getMonth() + 1)
  return d.toISOString()
}

export function calculateMonthlyStats(transactions: { amount: number; type: 'income' | 'expense'; date: string }[], month: string) {
  const filtered = transactions.filter((t) => t.date.startsWith(month))
  return filtered.reduce(
    (sum, t) => ({ ...sum, [t.type]: sum[t.type] + t.amount }),
    { income: 0, expense: 0 },
  )
}

export interface MonthlyChartPoint {
  name: string
  income: number
  expense: number
}

export function getMonthTransactions<T extends { date: string }>(transactions: T[], month: string) {
  return transactions.filter((transaction) => {
    const date = new Date(transaction.date)
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}` === month
  })
}

export function groupMonthTransactions(
  transactions: { amount: number; type: 'income' | 'expense'; date: string }[],
  month: string,
  grouping: 'day' | 'week',
): MonthlyChartPoint[] {
  const [year, monthNumber] = month.split('-').map(Number)
  const daysInMonth = new Date(year, monthNumber, 0).getDate()
  const dailyRows = Array.from({ length: daysInMonth }, (_, index) => {
    const day = index + 1
    return {
      name: String(day),
      income: 0,
      expense: 0,
      day,
    }
  })
  for (const transaction of transactions) {
    const day = new Date(transaction.date).getDate()
    const bucket = dailyRows[day - 1]
    if (bucket) bucket[transaction.type] += transaction.amount
  }
  if (grouping === 'day') return dailyRows.map(({ name, income, expense }) => ({ name, income, expense }))
  const weeklyRows: MonthlyChartPoint[] = []
  for (let start = 1; start <= daysInMonth; start += 7) {
    const end = Math.min(start + 6, daysInMonth)
    const slice = dailyRows.slice(start - 1, end)
    weeklyRows.push({
      name: `${start}–${end}`,
      income: slice.reduce((sum, day) => sum + day.income, 0),
      expense: slice.reduce((sum, day) => sum + day.expense, 0),
    })
  }
  return weeklyRows
}

export function applyTransactionBalance(balance: number, amount: number, type: 'income' | 'expense') {
  const result = type === 'income' ? balance + amount : balance - amount
  if (!Number.isInteger(amount) || amount < 0) throw new Error('Invalid amount')
  if (result < 0) throw new Error('Insufficient wallet balance')
  return result
}

export function applyWalletTransfer(source: number, destination: number, amount: number) {
  if (!Number.isInteger(amount) || amount <= 0) throw new Error('Invalid amount')
  if (source < amount) throw new Error('Insufficient wallet balance')
  return { source: source - amount, destination: destination + amount }
}

export function applyDebtRepayment(remaining: number, amount: number) {
  if (!Number.isInteger(amount) || amount <= 0) throw new Error('Invalid amount')
  if (amount > remaining) throw new Error('Repayment exceeds remaining debt')
  return remaining - amount
}

export function calculateBudget(spent: number, budget: number) {
  const remaining = budget - spent
  return {
    spent,
    remaining,
    percentage: budget > 0 ? (spent / budget) * 100 : 0,
  }
}

/** Budget progress: green up to 70%, orange up to 90%, red above. Same in every theme. */
export const budgetColor = (percent: number) => percent > 90 ? '#dc2626' : percent > 70 ? '#ea580c' : '#16a34a'

/** "YYYY-MM-DDTHH:mm" in the device's own time zone, for date inputs. */
export const toLocalInput = (value?: string) => {
  const date = value ? new Date(value) : new Date()
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}
