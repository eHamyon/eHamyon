import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useAuth } from './auth'
import { requireSupabase, supabase } from './services/supabase'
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
import { readStoredLanguage, setCurrentLanguage, storeLanguage, tr, type Language } from './i18n'
import { currencyCodes, formatMoney as formatMoneyValue, isCurrencyCode, uid, type CurrencyCode, type ExchangeRates } from './utils'

interface FinanceContextValue {
  wallets: Wallet[]
  categories: Category[]
  transactions: Transaction[]
  debts: Debt[]
  recurringIncomes: RecurringIncome[]
  recurringExpenses: RecurringExpense[]
  budgets: Budget[]
  notifications: AppNotification[]
  language: Language
  theme: Theme
  currency: CurrencyCode
  exchangeRates: ExchangeRates
  exchangeRatesUpdatedAt: string
  exchangeRateError: string
  backgroundImage: string | null
  loading: boolean
  error: string | null
  setLanguage: (language: Language) => void
  setTheme: (theme: Theme) => void
  setCurrency: (currency: CurrencyCode) => void
  setBackgroundImage: (image: string | null) => void
  formatAmount: (amount: number) => string
  refresh: () => Promise<void>
  clearError: () => void
  addWallet: (name: string, balance?: number) => Promise<void>
  updateWallet: (id: string, name: string) => Promise<void>
  deleteWallet: (id: string) => Promise<void>
  saveTransaction: (transaction: Omit<Transaction, 'id' | 'createdAt'> & { id?: string }) => Promise<void>
  deleteTransaction: (id: string) => Promise<void>
  transfer: (sourceId: string, destinationId: string, amount: number) => Promise<string | null>
  saveDebt: (debt: Omit<Debt, 'id' | 'remaining' | 'status' | 'repayments' | 'createdAt'> & { id?: string }) => Promise<void>
  repayDebt: (id: string, amount: number) => Promise<string | null>
  deleteDebt: (id: string) => Promise<void>
  saveRecurringIncome: (item: Omit<RecurringIncome, 'id' | 'createdAt'> & { id?: string }) => Promise<void>
  saveRecurringExpense: (item: Omit<RecurringExpense, 'id' | 'createdAt'> & { id?: string }) => Promise<void>
  deleteRecurring: (kind: 'income' | 'expense', id: string) => Promise<void>
  saveBudget: (month: string, amount: number) => Promise<void>
  addNotification: (title: string, message: string, type: AppNotification['type']) => Promise<void>
  markNotificationsRead: () => Promise<void>
  addCategory: (name: string, type: 'income' | 'expense') => Promise<void>
  deleteCategory: (id: string) => Promise<void>
}

export type Theme = 'brand-light' | 'brand-dark' | 'ocean' | 'forest' | 'sunset' | 'violet' | 'sand' | 'graphite' | 'forest-night' | 'plum'

const themeIds: Theme[] = ['brand-light', 'brand-dark', 'ocean', 'forest', 'sunset', 'violet', 'sand', 'graphite', 'forest-night', 'plum']

interface FinanceData {
  wallets: Wallet[]
  categories: Category[]
  transactions: Transaction[]
  debts: Debt[]
  recurringIncomes: RecurringIncome[]
  recurringExpenses: RecurringExpense[]
  budgets: Budget[]
  notifications: AppNotification[]
}

const emptyData: FinanceData = {
  wallets: [],
  categories: [],
  transactions: [],
  debts: [],
  recurringIncomes: [],
  recurringExpenses: [],
  budgets: [],
  notifications: [],
}

const guestStorageKey = 'eh-local-guest-data-v1'
const ratesStorageKey = 'eh-rates'
const currencyStorageKey = 'eh-display-currency'
const backgroundStorageKey = 'eh-background-image'
const ratesUrl = 'https://api.exchangerate-api.com/v4/latest/UZS'
const ratesRefreshInterval = 6 * 60 * 60 * 1000

function normalizeExchangeRates(value: unknown): ExchangeRates {
  if (!value || typeof value !== 'object') return {}
  const record = value as Record<string, unknown>
  const rates: ExchangeRates = {}
  for (const code of currencyCodes) {
    if (code === 'UZS') continue
    const rate = record[code]
    if (typeof rate === 'number' && Number.isFinite(rate) && rate > 0) rates[code] = rate
  }
  return rates
}

function readCachedExchangeRates() {
  const cached = localStorage.getItem(ratesStorageKey)
  if (!cached) return { rates: {} as ExchangeRates, updatedAt: '' }
  try {
    const parsed: unknown = JSON.parse(cached)
    if (!parsed || typeof parsed !== 'object') return { rates: {} as ExchangeRates, updatedAt: '' }
    const record = parsed as Record<string, unknown>
    return {
      rates: normalizeExchangeRates(record.rates),
      updatedAt: typeof record.updated === 'string' ? record.updated : '',
    }
  } catch {
    return { rates: {} as ExchangeRates, updatedAt: '' }
  }
}

function createGuestData(): FinanceData {
  const createdAt = new Date().toISOString()
  return {
    ...emptyData,
    wallets: [
      { id: uid(), name: 'Naqd pul', balance: 0, color: '#116B4B', icon: 'cash', createdAt },
      { id: uid(), name: 'Bank karta', balance: 0, color: '#4F7893', icon: 'bank', createdAt },
      { id: uid(), name: 'Jamg‘arma', balance: 0, color: '#C39B49', icon: 'savings', createdAt },
    ],
    categories: [
      ...['Food', 'Transport', 'Education', 'Shopping', 'Health', 'Housing', 'Entertainment', 'Other']
        .map((name) => ({ id: uid(), name, type: 'expense' as const, custom: false })),
      ...['Salary', 'Gifts'].map((name) => ({ id: uid(), name, type: 'income' as const, custom: false })),
    ],
  }
}

function isFinanceData(value: unknown): value is FinanceData {
  if (!value || typeof value !== 'object') return false
  const record = value as Record<string, unknown>
  return ['wallets', 'categories', 'transactions', 'debts', 'recurringIncomes', 'recurringExpenses', 'budgets', 'notifications']
    .every((key) => Array.isArray(record[key]))
}

function loadGuestData(): FinanceData {
  const stored = localStorage.getItem(guestStorageKey)
  if (!stored) return createGuestData()
  const parsed: unknown = JSON.parse(stored)
  if (!isFinanceData(parsed)) throw new Error(tr('Lokal sinov ma’lumotlari noto‘g‘ri formatda.', 'The local test data has an invalid format.', 'Локальные тестовые данные имеют неверный формат.'))
  return parsed
}

function changeWalletBalance(wallets: Wallet[], walletId: string, amount: number) {
  return wallets.map((wallet) => wallet.id === walletId ? { ...wallet, balance: Math.max(0, wallet.balance + amount) } : wallet)
}

const FinanceContext = createContext<FinanceContextValue | null>(null)

function dbError(error: unknown) {
  const message = error instanceof Error ? error.message : ''
  if (/insufficient wallet balance/i.test(message)) return tr('Hamyonda mablag‘ yetarli emas.', 'Insufficient funds in the wallet.', 'Недостаточно средств в кошельке.')
  if (/wallet not found/i.test(message)) return tr('Hamyon topilmadi yoki unga kirish huquqi yo‘q.', 'Wallet not found or you do not have access to it.', 'Кошелёк не найден или нет доступа к нему.')
  if (/authentication required/i.test(message)) return tr('Sessiya tugagan. Qayta kiring.', 'Your session has expired. Please sign in again.', 'Сессия истекла. Войдите снова.')
  if (/failed to fetch|network/i.test(message)) return tr('Serverga ulanib bo‘lmadi. Internet aloqasini tekshiring.', 'Could not connect to the server. Check your internet connection.', 'Не удалось подключиться к серверу. Проверьте интернет.')
  return message || tr('Ma’lumotlarni yuklashda xatolik yuz berdi.', 'Something went wrong while loading your data.', 'Ошибка при загрузке данных.')
}

function mapWallet(row: Record<string, unknown>): Wallet {
  return {
    id: String(row.id),
    name: String(row.name),
    balance: Number(row.balance),
    color: String(row.color),
    icon: row.icon === 'bank' || row.icon === 'savings' ? row.icon : 'cash',
    createdAt: String(row.created_at),
  }
}

function mapCategory(row: Record<string, unknown>): Category {
  return {
    id: String(row.id),
    name: String(row.name),
    type: row.type === 'income' ? 'income' : 'expense',
    custom: Boolean(row.custom),
  }
}

function mapTransaction(row: Record<string, unknown>): Transaction {
  return {
    id: String(row.id),
    amount: Number(row.amount),
    type: row.type === 'income' ? 'income' : 'expense',
    category: String(row.category),
    customCategory: typeof row.custom_category === 'string' ? row.custom_category : undefined,
    walletId: String(row.wallet_id),
    date: String(row.date),
    description: typeof row.description === 'string' ? row.description : undefined,
    transferPairId: typeof row.transfer_pair_id === 'string' ? row.transfer_pair_id : undefined,
    debtId: typeof row.debt_id === 'string' ? row.debt_id : undefined,
    debtAction: row.debt_action === 'created' || row.debt_action === 'repaid' ? row.debt_action : undefined,
    createdAt: String(row.created_at),
  }
}

function mapDebt(row: Record<string, unknown>, repayments: Record<string, unknown>[]): Debt {
  return {
    id: String(row.id),
    person: String(row.person),
    amount: Number(row.amount),
    remaining: Number(row.remaining),
    type: row.type === 'lent' ? 'lent' : 'borrowed',
    walletId: String(row.wallet_id),
    date: String(row.date),
    dueDate: typeof row.due_date === 'string' ? row.due_date : undefined,
    description: typeof row.description === 'string' ? row.description : undefined,
    status: row.status === 'completed' ? 'completed' : 'active',
    repayments: repayments.filter((item) => item.debt_id === row.id).map((item) => ({
      id: String(item.id),
      amount: Number(item.amount),
      date: String(item.date),
    })),
    createdAt: String(row.created_at),
  }
}

function mapRecurringIncome(row: Record<string, unknown>): RecurringIncome {
  return {
    id: String(row.id),
    name: String(row.name),
    amount: Number(row.amount),
    walletId: String(row.wallet_id),
    category: String(row.category),
    recurrence: row.recurrence as RecurringIncome['recurrence'],
    nextDate: String(row.next_date),
    lastProcessed: typeof row.last_processed === 'string' ? row.last_processed : undefined,
    active: Boolean(row.active),
    createdAt: String(row.created_at),
  }
}

function mapRecurringExpense(row: Record<string, unknown>): RecurringExpense {
  return {
    id: String(row.id),
    name: String(row.name),
    amount: Number(row.amount),
    category: String(row.category),
    recurrence: row.recurrence as RecurringExpense['recurrence'],
    nextDate: String(row.next_date),
    active: Boolean(row.active),
    createdAt: String(row.created_at),
  }
}

function mapBudget(row: Record<string, unknown>): Budget {
  return {
    id: String(row.id),
    month: String(row.month),
    amount: Number(row.amount),
    threshold80: Boolean(row.threshold_80),
    threshold100: Boolean(row.threshold_100),
    thresholdOver: Boolean(row.threshold_over),
    createdAt: String(row.created_at),
  }
}

function mapNotification(row: Record<string, unknown>): AppNotification {
  return {
    id: String(row.id),
    title: String(row.title),
    message: String(row.message),
    type: row.type as AppNotification['type'],
    read: Boolean(row.read),
    createdAt: String(row.created_at),
  }
}

export function FinanceProvider({ children }: { children: ReactNode }) {
  const { user, guestMode } = useAuth()
  const [data, setData] = useState<FinanceData>(emptyData)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [language, setLanguageState] = useState<Language>(() => {
    const stored = readStoredLanguage()
    setCurrentLanguage(stored)
    return stored
  })
  const [currency, setCurrencyState] = useState<CurrencyCode>(() => {
    const stored = localStorage.getItem(currencyStorageKey)
    return isCurrencyCode(stored) ? stored : 'UZS'
  })
  const [cachedRates] = useState(readCachedExchangeRates)
  const [exchangeRates, setExchangeRates] = useState<ExchangeRates>(cachedRates.rates)
  const [exchangeRatesUpdatedAt, setExchangeRatesUpdatedAt] = useState(cachedRates.updatedAt)
  const exchangeRatesUpdatedAtRef = useRef(cachedRates.updatedAt)
  const [exchangeRateError, setExchangeRateError] = useState('')
  const [backgroundImage, setBackgroundImageState] = useState<string | null>(() => localStorage.getItem(backgroundStorageKey))
  const [theme, setThemeState] = useState<Theme>(() => {
    const stored = localStorage.getItem('eh-theme')
    if (stored === 'midnight') return 'brand-dark' // older theme names
    return themeIds.find(id => id === stored) ?? 'brand-light'
  })

  useEffect(() => {
    const controller = new AbortController()
    let isRefreshing = false
    let hasRates = Object.keys(cachedRates.rates).length > 0
    const loadExchangeRates = async () => {
      if (isRefreshing) return
      isRefreshing = true
      try {
        const response = await fetch(ratesUrl, { signal: controller.signal })
        if (!response.ok) throw new Error('Valyuta kurslari serverdan olinmadi.')
        const payload: unknown = await response.json()
        const rates = payload && typeof payload === 'object'
          ? normalizeExchangeRates((payload as Record<string, unknown>).rates)
          : {}
        if (!rates.USD || !rates.EUR || !rates.RUB) throw new Error('Valyuta kurslari to‘liq emas.')
        const updatedAt = new Date().toISOString()
        setExchangeRates(rates)
        setExchangeRatesUpdatedAt(updatedAt)
        exchangeRatesUpdatedAtRef.current = updatedAt
        hasRates = true
        try {
          localStorage.setItem(ratesStorageKey, JSON.stringify({ rates, updated: updatedAt }))
          setExchangeRateError('')
        } catch {
          setExchangeRateError(tr('Kurslar yangilandi, lekin brauzerda saqlanmadi.', 'Rates were updated but could not be saved in the browser.', 'Курсы обновлены, но не сохранены в браузере.'))
        }
      } catch {
        if (!controller.signal.aborted) {
          setExchangeRateError(hasRates
            ? tr('Internetga ulanib bo‘lmadi. Oxirgi saqlangan valyuta kurslari ishlatilmoqda.', 'No internet connection. Using the last saved exchange rates.', 'Нет подключения к интернету. Используются последние сохранённые курсы.')
            : tr('Valyuta kurslari olinmadi. Internetga ulang va sahifani qayta oching.', 'Could not load exchange rates. Connect to the internet and reopen the page.', 'Не удалось загрузить курсы валют. Подключитесь к интернету и обновите страницу.'))
        }
      } finally {
        isRefreshing = false
      }
    }
    const refreshIfStale = () => {
      const updatedAt = Date.parse(exchangeRatesUpdatedAtRef.current)
      if (!Number.isFinite(updatedAt) || Date.now() - updatedAt >= ratesRefreshInterval) {
        void loadExchangeRates()
      }
    }
    void loadExchangeRates()
    const intervalId = window.setInterval(refreshIfStale, ratesRefreshInterval)
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') refreshIfStale()
    }
    window.addEventListener('focus', refreshIfStale)
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      window.clearInterval(intervalId)
      window.removeEventListener('focus', refreshIfStale)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      controller.abort()
    }
  }, [cachedRates])

  const refresh = useCallback(async () => {
    if (guestMode) {
      try {
        const guestData = loadGuestData()
        localStorage.setItem(guestStorageKey, JSON.stringify(guestData))
        setData(guestData)
        setError(null)
      } catch (reason) {
        setError(dbError(reason))
      } finally {
        setLoading(false)
      }
      return
    }
    if (!user) {
      setData(emptyData)
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const client = requireSupabase()
      const { error: recurringError } = await client.rpc('process_due_recurring_income')
      if (recurringError) throw recurringError
      const results = await Promise.all([
        client.from('wallets').select('*').order('created_at'),
        client.from('categories').select('*').order('name'),
        client.from('transactions').select('*').order('date', { ascending: false }),
        client.from('debts').select('*').order('created_at', { ascending: false }),
        client.from('debt_repayments').select('*').order('date', { ascending: false }),
        client.from('recurring_incomes').select('*').order('next_date'),
        client.from('recurring_expenses').select('*').order('next_date'),
        client.from('budgets').select('*').order('month', { ascending: false }),
        client.from('notifications').select('*').order('created_at', { ascending: false }),
      ])
      const failure = results.find((result) => result.error)
      if (failure?.error) throw failure.error
      const [walletRows, categoryRows, transactionRows, debtRows, repaymentRows, incomeRows, expenseRows, budgetRows, notificationRows] = results
      const repayments = (repaymentRows.data ?? []) as Record<string, unknown>[]
      setData({
        wallets: ((walletRows.data ?? []) as Record<string, unknown>[]).map(mapWallet),
        categories: ((categoryRows.data ?? []) as Record<string, unknown>[]).map(mapCategory),
        transactions: ((transactionRows.data ?? []) as Record<string, unknown>[]).map(mapTransaction),
        debts: ((debtRows.data ?? []) as Record<string, unknown>[]).map((row) => mapDebt(row, repayments)),
        recurringIncomes: ((incomeRows.data ?? []) as Record<string, unknown>[]).map(mapRecurringIncome),
        recurringExpenses: ((expenseRows.data ?? []) as Record<string, unknown>[]).map(mapRecurringExpense),
        budgets: ((budgetRows.data ?? []) as Record<string, unknown>[]).map(mapBudget),
        notifications: ((notificationRows.data ?? []) as Record<string, unknown>[]).map(mapNotification),
      })
    } catch (reason) {
      setError(dbError(reason))
    } finally {
      setLoading(false)
    }
  }, [guestMode, user])

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => {
    if (guestMode || !user || !supabase) return
    const client = supabase
    const channel = client.channel(`finance-${user.id}`)
    for (const table of ['wallets', 'categories', 'transactions', 'debts', 'debt_repayments', 'recurring_incomes', 'recurring_expenses', 'budgets', 'notifications']) {
      channel.on('postgres_changes', {
        event: '*',
        schema: 'public',
        table,
        filter: `user_id=eq.${user.id}`,
      }, () => { void refresh() })
    }
    channel.subscribe()
    return () => { void client.removeChannel(channel) }
  }, [guestMode, user, refresh])

  const persistGuestData = (next: FinanceData) => {
    localStorage.setItem(guestStorageKey, JSON.stringify(next))
    setData(next)
    setError(null)
  }

  const userId = () => {
    if (!user) throw new Error('Tizimga qayta kiring.')
    return user.id
  }
  const reportError = (reason: unknown): never => {
    const message = dbError(reason)
    setError(message)
    throw reason instanceof Error ? reason : new Error(message)
  }
  const setLanguage = (value: Language) => {
    setCurrentLanguage(value)
    storeLanguage(value)
    setLanguageState(value)
  }
  const setTheme = (value: Theme) => {
    setThemeState(value)
    localStorage.setItem('eh-theme', value)
  }
  const setCurrency = (value: CurrencyCode) => {
    localStorage.setItem(currencyStorageKey, value)
    setCurrencyState(value)
  }
  const setBackgroundImage = (value: string | null) => {
    if (value) localStorage.setItem(backgroundStorageKey, value)
    else localStorage.removeItem(backgroundStorageKey)
    setBackgroundImageState(value)
  }
  const addWallet = async (name: string, balance = 0) => {
    if (guestMode) {
      persistGuestData({
        ...data,
        wallets: [...data.wallets, {
          id: uid(), name: name.trim(), balance: Math.max(0, Math.trunc(balance)),
          color: '#116B4B', icon: 'cash', createdAt: new Date().toISOString(),
        }],
      })
      return
    }
    const { error: rpcError } = await requireSupabase().rpc('create_wallet', {
      p_name: name.trim(),
      p_balance: Math.trunc(balance),
      p_color: '#116B4B',
      p_icon: 'cash',
    })
    if (rpcError) reportError(rpcError)
    await refresh()
  }
  const updateWallet = async (id: string, name: string) => {
    if (guestMode) {
      persistGuestData({ ...data, wallets: data.wallets.map((wallet) => wallet.id === id ? { ...wallet, name: name.trim() } : wallet) })
      return
    }
    const { error: updateError } = await requireSupabase().from('wallets')
      .update({ name: name.trim() }).eq('id', id).eq('user_id', userId())
    if (updateError) reportError(updateError)
    await refresh()
  }
  const deleteWallet = async (id: string) => {
    if (guestMode) {
      if (data.transactions.some((item) => item.walletId === id)
        || data.debts.some((item) => item.walletId === id)
        || data.recurringIncomes.some((item) => item.walletId === id)) {
        reportError(new Error(tr('Operatsiyalari yoki qarzlari bor hamyonni o‘chirib bo‘lmaydi.', 'A wallet with transactions or debts cannot be deleted.', 'Нельзя удалить кошелёк, в котором есть операции или долги.')))
      }
      persistGuestData({ ...data, wallets: data.wallets.filter((wallet) => wallet.id !== id) })
      return
    }
    const client = requireSupabase()
    const [transactions, debts, incomes] = await Promise.all([
      client.from('transactions').select('id').eq('wallet_id', id).limit(1),
      client.from('debts').select('id').eq('wallet_id', id).limit(1),
      client.from('recurring_incomes').select('id').eq('wallet_id', id).limit(1),
    ])
    if (transactions.error) reportError(transactions.error)
    if (debts.error) reportError(debts.error)
    if (incomes.error) reportError(incomes.error)
    if (transactions.data?.length || debts.data?.length || incomes.data?.length) reportError(new Error(tr('Operatsiyalari yoki qarzlari bor hamyonni o‘chirib bo‘lmaydi.', 'A wallet with transactions or debts cannot be deleted.', 'Нельзя удалить кошелёк, в котором есть операции или долги.')))
    const { error: deleteError } = await client.from('wallets').delete().eq('id', id).eq('user_id', userId())
    if (deleteError) reportError(deleteError)
    await refresh()
  }
  const saveTransaction = async (transaction: Omit<Transaction, 'id' | 'createdAt'> & { id?: string }) => {
    if (guestMode) {
      if (!Number.isInteger(transaction.amount) || transaction.amount <= 0) reportError(new Error(tr('Summa musbat butun son bo‘lishi kerak.', 'The amount must be a positive whole number.', 'Сумма должна быть положительным целым числом.')))
      const previous = data.transactions.find((item) => item.id === transaction.id)
      let wallets = data.wallets
      if (previous) wallets = changeWalletBalance(wallets, previous.walletId, previous.type === 'income' ? -previous.amount : previous.amount)
      const target = wallets.find((wallet) => wallet.id === transaction.walletId)
      if (!target) return reportError(new Error('Hamyon topilmadi.'))
      if (transaction.type === 'expense' && target.balance < transaction.amount) {
        reportError(new Error(tr('Hamyonda mablag‘ yetarli emas.', 'Insufficient funds in the wallet.', 'Недостаточно средств в кошельке.')))
      }
      wallets = changeWalletBalance(wallets, transaction.walletId, transaction.type === 'income' ? transaction.amount : -transaction.amount)
      const saved: Transaction = { ...transaction, id: transaction.id ?? uid(), createdAt: previous?.createdAt ?? new Date().toISOString() }
      persistGuestData({
        ...data,
        wallets,
        transactions: previous
          ? data.transactions.map((item) => item.id === previous.id ? saved : item)
          : [saved, ...data.transactions],
      })
      return
    }
    const { error: rpcError } = await requireSupabase().rpc('save_finance_transaction', {
      p_id: transaction.id ?? uid(),
      p_wallet_id: transaction.walletId,
      p_amount: Math.trunc(transaction.amount),
      p_type: transaction.type,
      p_category: transaction.category,
      p_custom_category: transaction.customCategory ?? null,
      p_date: transaction.date,
      p_description: transaction.description ?? null,
    })
    if (rpcError) reportError(rpcError)
    await refresh()
  }
  const deleteTransaction = async (id: string) => {
    if (guestMode) {
      const transaction = data.transactions.find((item) => item.id === id)
      const wallets = transaction
        ? changeWalletBalance(data.wallets, transaction.walletId, transaction.type === 'income' ? -transaction.amount : transaction.amount)
        : data.wallets
      persistGuestData({ ...data, wallets, transactions: data.transactions.filter((item) => item.id !== id) })
      return
    }
    const { error: rpcError } = await requireSupabase().rpc('delete_finance_transaction', { p_id: id })
    if (rpcError) reportError(rpcError)
    await refresh()
  }
  const transfer = async (sourceId: string, destinationId: string, amount: number) => {
    if (sourceId === destinationId) return 'same'
    if (guestMode) {
      if (!Number.isInteger(amount) || amount <= 0) reportError(new Error(tr('Summa musbat butun son bo‘lishi kerak.', 'The amount must be a positive whole number.', 'Сумма должна быть положительным целым числом.')))
      const source = data.wallets.find((wallet) => wallet.id === sourceId)
      if (!source || source.balance < amount) return 'insufficient'
      persistGuestData({
        ...data,
        wallets: changeWalletBalance(changeWalletBalance(data.wallets, sourceId, -amount), destinationId, amount),
      })
      return null
    }
    const { error: rpcError } = await requireSupabase().rpc('transfer_between_wallets', {
      p_source_wallet_id: sourceId,
      p_destination_wallet_id: destinationId,
      p_amount: Math.trunc(amount),
    })
    if (rpcError) {
      if (/insufficient/i.test(rpcError.message)) return 'insufficient'
      reportError(rpcError)
    }
    await refresh()
    return null
  }
  const saveDebt = async (debt: Omit<Debt, 'id' | 'remaining' | 'status' | 'repayments' | 'createdAt'> & { id?: string }) => {
    if (guestMode) {
      if (!Number.isInteger(debt.amount) || debt.amount <= 0) reportError(new Error(tr('Summa musbat butun son bo‘lishi kerak.', 'The amount must be a positive whole number.', 'Сумма должна быть положительным целым числом.')))
      const wallet = data.wallets.find((item) => item.id === debt.walletId)
      if (!wallet) return reportError(new Error('Hamyon topilmadi.'))
      if (debt.type === 'lent' && wallet.balance < debt.amount) reportError(new Error(tr('Hamyonda mablag‘ yetarli emas.', 'Insufficient funds in the wallet.', 'Недостаточно средств в кошельке.')))
      const existing = data.debts.find((item) => item.id === debt.id)
      const saved: Debt = {
        ...debt,
        id: debt.id ?? uid(),
        remaining: debt.amount,
        status: 'active',
        repayments: existing?.repayments ?? [],
        createdAt: existing?.createdAt ?? new Date().toISOString(),
      }
      let wallets = data.wallets
      if (existing) wallets = changeWalletBalance(wallets, existing.walletId, existing.type === 'borrowed' ? -existing.amount : existing.amount)
      wallets = changeWalletBalance(wallets, debt.walletId, debt.type === 'borrowed' ? debt.amount : -debt.amount)
      persistGuestData({
        ...data,
        wallets,
        debts: existing ? data.debts.map((item) => item.id === existing.id ? saved : item) : [saved, ...data.debts],
      })
      return
    }
    const { error: rpcError } = await requireSupabase().rpc('create_finance_debt', {
      p_person: debt.person.trim(),
      p_amount: Math.trunc(debt.amount),
      p_type: debt.type,
      p_wallet_id: debt.walletId,
      p_date: debt.date,
      p_due_date: debt.dueDate ?? null,
      p_description: debt.description ?? null,
    })
    if (rpcError) reportError(rpcError)
    await refresh()
  }
  const repayDebt = async (id: string, amount: number) => {
    if (guestMode) {
      const debt = data.debts.find((item) => item.id === id)
      if (!debt || debt.remaining < amount) return 'insufficient'
      const wallet = data.wallets.find((item) => item.id === debt.walletId)
      if (!wallet || (debt.type === 'borrowed' && wallet.balance < amount)) return 'insufficient'
      const remaining = debt.remaining - amount
      const repayment = { id: uid(), amount, date: new Date().toISOString() }
      const wallets = changeWalletBalance(data.wallets, debt.walletId, debt.type === 'borrowed' ? -amount : amount)
      persistGuestData({
        ...data,
        wallets,
        debts: data.debts.map((item) => item.id === id ? {
          ...item,
          remaining,
          status: remaining === 0 ? 'completed' : 'active',
          repayments: [...item.repayments, repayment],
        } : item),
      })
      return null
    }
    const { error: rpcError } = await requireSupabase().rpc('repay_finance_debt', {
      p_debt_id: id,
      p_amount: Math.trunc(amount),
    })
    if (rpcError) {
      if (/insufficient/i.test(rpcError.message)) return 'insufficient'
      reportError(rpcError)
    }
    await refresh()
    return null
  }
  const deleteDebt = async (id: string) => {
    if (guestMode) {
      const debt = data.debts.find((item) => item.id === id)
      const wallets = debt
        ? changeWalletBalance(data.wallets, debt.walletId, debt.type === 'borrowed' ? -debt.remaining : debt.remaining)
        : data.wallets
      persistGuestData({ ...data, wallets, debts: data.debts.filter((item) => item.id !== id) })
      return
    }
    const { error: rpcError } = await requireSupabase().rpc('delete_finance_debt', { p_debt_id: id })
    if (rpcError) reportError(rpcError)
    await refresh()
  }
  const saveRecurringIncome = async (item: Omit<RecurringIncome, 'id' | 'createdAt'> & { id?: string }) => {
    if (guestMode) {
      const id = item.id ?? uid()
      const existing = data.recurringIncomes.find((entry) => entry.id === id)
      const saved = { ...item, id, createdAt: existing?.createdAt ?? new Date().toISOString() }
      persistGuestData({
        ...data,
        recurringIncomes: existing
          ? data.recurringIncomes.map((entry) => entry.id === id ? saved : entry)
          : [saved, ...data.recurringIncomes],
      })
      return
    }
    const id = item.id ?? uid()
    const { error: upsertError } = await requireSupabase().from('recurring_incomes').upsert({
      id, user_id: userId(), name: item.name, amount: Math.trunc(item.amount), wallet_id: item.walletId,
      category: item.category, recurrence: item.recurrence, next_date: item.nextDate,
      last_processed: item.lastProcessed ?? null, active: item.active,
    })
    if (upsertError) reportError(upsertError)
    await refresh()
  }
  const saveRecurringExpense = async (item: Omit<RecurringExpense, 'id' | 'createdAt'> & { id?: string }) => {
    if (guestMode) {
      const id = item.id ?? uid()
      const existing = data.recurringExpenses.find((entry) => entry.id === id)
      const saved = { ...item, id, createdAt: existing?.createdAt ?? new Date().toISOString() }
      persistGuestData({
        ...data,
        recurringExpenses: existing
          ? data.recurringExpenses.map((entry) => entry.id === id ? saved : entry)
          : [saved, ...data.recurringExpenses],
      })
      return
    }
    const { error: upsertError } = await requireSupabase().from('recurring_expenses').upsert({
      id: item.id ?? uid(), user_id: userId(), name: item.name, amount: Math.trunc(item.amount),
      category: item.category, recurrence: item.recurrence, next_date: item.nextDate, active: item.active,
    })
    if (upsertError) reportError(upsertError)
    await refresh()
  }
  const deleteRecurring = async (kind: 'income' | 'expense', id: string) => {
    if (guestMode) {
      persistGuestData(kind === 'income'
        ? { ...data, recurringIncomes: data.recurringIncomes.filter((item) => item.id !== id) }
        : { ...data, recurringExpenses: data.recurringExpenses.filter((item) => item.id !== id) })
      return
    }
    const table = kind === 'income' ? 'recurring_incomes' : 'recurring_expenses'
    const { error: deleteError } = await requireSupabase().from(table).delete().eq('id', id).eq('user_id', userId())
    if (deleteError) reportError(deleteError)
    await refresh()
  }
  const saveBudget = async (month: string, amount: number) => {
    if (guestMode) {
      const existing = data.budgets.find((budget) => budget.month === month)
      const saved: Budget = {
        id: existing?.id ?? uid(),
        month,
        amount: Math.trunc(amount),
        threshold80: existing?.threshold80 ?? true,
        threshold100: existing?.threshold100 ?? true,
        thresholdOver: existing?.thresholdOver ?? true,
        createdAt: existing?.createdAt ?? new Date().toISOString(),
      }
      persistGuestData({
        ...data,
        budgets: existing ? data.budgets.map((budget) => budget.month === month ? saved : budget) : [saved, ...data.budgets],
      })
      return
    }
    const { error: upsertError } = await requireSupabase().from('budgets').upsert({
      user_id: userId(), month, amount: Math.trunc(amount),
    }, { onConflict: 'user_id,month' })
    if (upsertError) reportError(upsertError)
    await refresh()
  }
  const addNotification = async (title: string, message: string, type: AppNotification['type']) => {
    if (guestMode) {
      persistGuestData({
        ...data,
        notifications: [{ id: uid(), title, message, type, read: false, createdAt: new Date().toISOString() }, ...data.notifications],
      })
      return
    }
    const { error: insertError } = await requireSupabase().from('notifications').insert({
      user_id: userId(), title, message, type,
    })
    if (insertError) reportError(insertError)
    await refresh()
  }
  const markNotificationsRead = async () => {
    if (guestMode) {
      persistGuestData({ ...data, notifications: data.notifications.map((item) => ({ ...item, read: true })) })
      return
    }
    const { error: updateError } = await requireSupabase().from('notifications')
      .update({ read: true }).eq('user_id', userId()).eq('read', false)
    if (updateError) reportError(updateError)
    await refresh()
  }
  const addCategory = async (name: string, type: 'income' | 'expense') => {
    if (guestMode) {
      persistGuestData({ ...data, categories: [...data.categories, { id: uid(), name: name.trim(), type, custom: true }] })
      return
    }
    const { error: insertError } = await requireSupabase().from('categories').insert({
      user_id: userId(), name: name.trim(), type, custom: true,
    })
    if (insertError) reportError(insertError)
    await refresh()
  }
  const deleteCategory = async (id: string) => {
    if (guestMode) {
      persistGuestData({ ...data, categories: data.categories.filter((item) => item.id !== id || !item.custom) })
      return
    }
    const { error: deleteError } = await requireSupabase().from('categories')
      .delete().eq('id', id).eq('user_id', userId()).eq('custom', true)
    if (deleteError) reportError(deleteError)
    await refresh()
  }

  const value: FinanceContextValue = {
    ...data, language, theme, currency, exchangeRates, exchangeRatesUpdatedAt, exchangeRateError, backgroundImage, loading, error,
    setLanguage, setTheme, setCurrency, setBackgroundImage,
    formatAmount: (amount) => formatMoneyValue(amount, currency, exchangeRates, language),
    refresh, clearError: () => setError(null),
    addWallet, updateWallet, deleteWallet, saveTransaction, deleteTransaction, transfer,
    saveDebt, repayDebt, deleteDebt, saveRecurringIncome, saveRecurringExpense, deleteRecurring,
    saveBudget, addNotification, markNotificationsRead, addCategory, deleteCategory,
  }

  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>
}

export function useFinance() {
  const value = useContext(FinanceContext)
  if (!value) throw new Error('useFinance must be used inside FinanceProvider')
  return value
}
