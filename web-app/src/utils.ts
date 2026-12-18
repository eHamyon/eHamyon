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

export function formatMoney(amount: number, currency: CurrencyCode = 'UZS', rates: ExchangeRates = {}) {
  if (currency === 'UZS') return new Intl.NumberFormat('uz-UZ').format(amount) + ' so\u2018m'
  const converted = convertCurrency(amount, 'UZS', currency, rates)
  if (converted === null) return `— ${currency}`
  return `${new Intl.NumberFormat('uz-UZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(converted)} ${currency}`
}

export function formatCompactMoney(amount: number, currency: CurrencyCode, rates: ExchangeRates) {
  const converted = convertCurrency(amount, 'UZS', currency, rates)
  if (converted === null) return `— ${currency}`
  const compact = new Intl.NumberFormat('uz-UZ', { notation: 'compact', maximumFractionDigits: 1 }).format(converted)
  return currency === 'UZS' ? compact : `${compact} ${currency}`
}

export function formatDate(value: string) {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) throw new Error('Invalid date')
  return `${String(date.getDate()).padStart(2, '0')}.${String(date.getMonth() + 1).padStart(2, '0')}.${date.getFullYear()}`
}

export function formatDateTime(value: string) {
  const date = new Date(value)
  const time = new Intl.DateTimeFormat('uz-UZ', { hour: '2-digit', minute: '2-digit' }).format(date)
  return `${formatDate(value)} ${time}`
}

export function formatMonth(value: string) {
  const [year, month] = value.split('-')
  const names = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr']
  return `${names[Number(month) - 1]} ${year}`
}

export function formatCategory(value: string) {
  const labels: Record<string, string> = {
    Food: 'Oziq-ovqat',
    Transport: 'Yo‘l xarajatlari',
    Education: 'Ta’lim',
    Shopping: 'Xaridlar',
    Health: 'Sog‘liq',
    Housing: 'Uy-joy',
    Entertainment: 'Ko‘ngilochar',
    Salary: 'Maosh',
    Gifts: 'Sovg‘alar',
    Other: 'Boshqa',
    Transfer: 'O‘tkazma',
    Debt: 'Qarz',
  }
  return labels[value] ?? value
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

export function formatRecurrence(value: 'daily' | 'weekly' | 'monthly') {
  const labels = { daily: 'Har kuni', weekly: 'Har hafta', monthly: 'Har oy' }
  return labels[value]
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
