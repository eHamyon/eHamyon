import { useEffect, useLayoutEffect, useRef, useState, type ChangeEvent, type FormEvent, type InputHTMLAttributes } from 'react'
import {
  Bell, LayoutDashboard, ArrowLeftRight, ChartNoAxesCombined, WalletCards, Settings,
  Plus, ArrowDownLeft, ArrowUpRight, Search, ChevronRight,
  Banknote, CreditCard, PiggyBank, X, Trash2, Pencil, Repeat2, Eye, EyeOff,
  CircleDollarSign, ReceiptText, CalendarClock, Check, LogOut, LockKeyhole, Mail, ExternalLink,
} from 'lucide-react'
import {
  Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipContentProps,
} from 'recharts'
import { FinanceProvider, useFinance, type Theme } from './store'
import { useAuth } from './auth'
import { FontPicker } from './FontPicker'
import { budgetColor, toLocalInput } from './utils'
import { authErrorText, authText, getLanguage, languages, locales, t, tr, type Language } from './i18n'
import { convertCurrency, currencyCodes, formatCategory, formatCompactMoney, formatDate, formatDateTime, formatMonth, formatRecurrence, getMonthTransactions, groupMonthTransactions, isCurrencyCode, monthKey, summarizeExpenseCategories, type CurrencyCode } from './utils'
import type { Transaction } from './types'

type Page = 'home' | 'transactions' | 'statistics' | 'budgets' | 'more'
type Modal = 'income' | 'expense' | 'wallet' | 'transfer' | 'debt' | 'recurringIncome' | 'recurringExpense' | null

const nav = [
  { id:'home' as Page, icon:LayoutDashboard },
  { id:'transactions' as Page, icon:ArrowLeftRight },
  { id:'statistics' as Page, icon:ChartNoAxesCombined },
  { id:'budgets' as Page, icon:WalletCards },
  { id:'more' as Page, icon:Settings },
]

/** 1234567 -> "1 234 567" (uz, ru) or "1,234,567" (en). Keeps a decimal part when there is one. */
function formatAmountInput(value: string, language: Language) {
  if (!value) return ''
  const [integer, fraction] = value.split('.')
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, language === 'en' ? ',' : ' ')
  return fraction === undefined ? grouped : `${grouped}${language === 'en' ? '.' : ','}${fraction}`
}

/** Text field for money. `value` and `onChange` use a plain number string (e.g. "1250000"); the field shows it grouped while you type. */
function AmountInput({ value, onChange, allowDecimal = false, ...rest }: {
  value: string
  onChange: (value: string) => void
  allowDecimal?: boolean
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type' | 'inputMode'>) {
  const input = useRef<HTMLInputElement>(null)
  const caret = useRef<number | null>(null)
  const [, refresh] = useState(0)
  const display = formatAmountInput(value, getLanguage())
  useLayoutEffect(() => {
    if (caret.current !== null && input.current) {
      input.current.setSelectionRange(caret.current, caret.current)
      caret.current = null
    }
  })
  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const raw = event.target.value
    const position = event.target.selectionStart ?? raw.length
    let cleaned = allowDecimal
      ? raw.replace(/,/g, getLanguage() === 'en' ? '' : '.').replace(/[^\d.]/g, '')
      : raw.replace(/\D/g, '')
    if (allowDecimal) {
      const dot = cleaned.indexOf('.')
      if (dot >= 0) cleaned = cleaned.slice(0, dot + 1) + cleaned.slice(dot + 1).replace(/\./g, '')
      cleaned = cleaned.replace(/^\./, '0.')
    }
    cleaned = cleaned.replace(/^0+(?=\d)/, '')
    if (cleaned.replace('.', '').length > 15) return
    const formatted = formatAmountInput(cleaned, getLanguage())
    if (position >= raw.length) caret.current = formatted.length
    else {
      const digitsBefore = raw.slice(0, position).replace(/\D/g, '').length
      let seen = 0
      let next = 0
      while (next < formatted.length && seen < digitsBefore) { if (/\d/.test(formatted[next])) seen += 1; next += 1 }
      caret.current = next
    }
    onChange(cleaned)
    refresh(count => count + 1)
  }
  return <input {...rest} ref={input} type="text" inputMode={allowDecimal ? 'decimal' : 'numeric'} autoComplete="off" value={display} onChange={handleChange}/>
}

function authMessage(error: unknown, fallback: string) {
  if (error instanceof Error && /^[A-Z_]+$/.test(error.message)) return authErrorText(error.message, getLanguage())
  return error instanceof Error ? error.message : fallback
}

function LanguageSwitcher({ variant = 'compact' }: { variant?: 'compact' | 'card' }) {
  const f = useFinance()
  return <div className={`lang-switch ${variant}`} role="group" aria-label={tr('Til', 'Language', 'Язык')}>
    {languages.map(option => <button key={option.id} type="button" className={f.language === option.id ? 'active' : ''} aria-pressed={f.language === option.id} title={option.label} lang={option.id} onClick={() => f.setLanguage(option.id as Language)}>{variant === 'card' ? option.label : option.short}</button>)}
  </div>
}

function Logo() {
  return <div className="logo-wrap"><img className="brand-logo" src={`${import.meta.env.BASE_URL}eHamyon_logo.jpg`} alt={tr('eHamyon logotipi', 'eHamyon logo', 'Логотип eHamyon')}/><span>eHamyon</span></div>
}

function PasswordInput({
  label,
  value,
  onChange,
  autoComplete,
  language,
  placeholder,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  autoComplete: string
  language: 'uz' | 'en' | 'ru'
  placeholder?: string
}) {
  const [visible, setVisible] = useState(false)
  return <label className="password-field">{label}
    <span className="password-control">
      <input type={visible ? 'text' : 'password'} autoComplete={autoComplete} required minLength={8} value={value} onChange={event => onChange(event.target.value)} placeholder={placeholder}/>
      <button type="button" aria-label={authText(language, visible ? 'hidePassword' : 'showPassword')} aria-pressed={visible} title={authText(language, visible ? 'hidePassword' : 'showPassword')} onClick={() => setVisible(current => !current)}>
        {visible ? <EyeOff size={17}/> : <Eye size={17}/>}
      </button>
    </span>
  </label>
}

function PersonalGreeting() {
  const { profile, user } = useAuth()
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(timer)
  }, [])
  const hour = now.getHours()
  const greeting = hour >= 5 && hour < 12 ? tr('Xayrli tong', 'Good morning', 'Доброе утро')
    : hour >= 12 && hour < 18 ? tr('Xayrli kun', 'Good afternoon', 'Добрый день')
      : hour >= 18 && hour < 22 ? tr('Xayrli kech', 'Good evening', 'Добрый вечер') : tr('Xayrli tun', 'Good night', 'Доброй ночи')
  const firstName = profile?.full_name.trim().split(/\s+/)[0] || profile?.username || user?.user_metadata.username || tr('foydalanuvchi', 'there', 'пользователь')
  return <>{greeting}, {firstName}!</>
}

function ModalShell({ title, onClose, children }: { title:string; onClose:()=>void; children:React.ReactNode }) {
  return <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
    <div className="modal">
      <div className="modal-head"><h3>{title}</h3><button className="icon-btn" onClick={onClose} aria-label={tr('Yopish', 'Close', 'Закрыть')}><X size={20}/></button></div>
      {children}
    </div>
  </div>
}

function FinanceChartTooltip({
  active,
  payload,
  label,
  formatAmount,
}: TooltipContentProps & { formatAmount: (amount: number) => string }) {
  if (!active || !payload?.length) return null
  const rows = payload.filter((item) => item.dataKey === 'income' || item.dataKey === 'expense')
  if (!rows.length) return null
  const labelText = String(label ?? '')
  const periodLabel = labelText.includes('–') ? tr(`${labelText} kunlar`, `Days ${labelText}`, `Дни ${labelText}`) : tr(`${labelText}-kun`, `Day ${labelText}`, `День ${labelText}`)
  return <div className="finance-tooltip" role="status">
    <p className="finance-tooltip-heading">{periodLabel}</p>
    {rows.map((item) => {
      const income = item.dataKey === 'income'
      return <div className={`finance-tooltip-row ${income ? 'income' : 'expense'}`} key={String(item.dataKey)}>
        <span><i/>{income ? tr('Kirim', 'Income', 'Доход') : tr('Chiqim', 'Expense', 'Расход')}</span>
        <strong>{formatAmount(Number(item.value ?? 0))}</strong>
      </div>
    })}
  </div>
}

function WalletBalanceTooltip({
  active,
  payload,
  formatAmount,
}: TooltipContentProps & { formatAmount: (amount: number) => string }) {
  const wallet = payload?.find((item) => item.dataKey === 'balance')
  if (!active || !wallet) return null
  const name = typeof wallet.payload?.name === 'string' ? wallet.payload.name : tr('Hamyon', 'Wallet', 'Кошелёк')
  return <div className="finance-tooltip" role="status">
    <p className="finance-tooltip-heading">{name}</p>
    <div className="finance-tooltip-row balance"><span><i/>{tr('Balans', 'Balance', 'Баланс')}</span><strong>{formatAmount(Number(wallet.value ?? 0))}</strong></div>
  </div>
}

function ExpenseCategoryTooltip({
  active,
  payload,
  formatAmount,
}: TooltipContentProps & { formatAmount: (amount: number) => string }) {
  const category = payload?.[0]
  if (!active || !category) return null
  const name = String(category.name ?? tr('Toifa', 'Category', 'Категория'))
  const color = String(category.color ?? category.payload?.color ?? 'var(--accent)')
  return <div className="finance-tooltip" role="status">
    <p className="finance-tooltip-heading">{name}</p>
    <div className="finance-tooltip-row"><span><i style={{ backgroundColor: color }}/>{tr('Chiqim', 'Expense', 'Расход')}</span><strong>{formatAmount(Number(category.value ?? 0))}</strong></div>
  </div>
}

async function compressBackgroundImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error(tr('Rasm faylini tanlang.', 'Please choose an image file.', 'Выберите файл изображения.'))
  if (file.size > 15 * 1024 * 1024) throw new Error(tr('Rasm hajmi 15 MB dan oshmasin.', 'The image must not be larger than 15 MB.', 'Размер изображения не должен превышать 15 МБ.'))
  const image = await createImageBitmap(file)
  try {
    const scale = Math.min(1, 1600 / image.width, 1600 / image.height)
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.width * scale))
    canvas.height = Math.max(1, Math.round(image.height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error(tr('Rasmni tayyorlab bo‘lmadi.', 'Could not prepare the image.', 'Не удалось подготовить изображение.'))
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((result) => {
        if (result) resolve(result)
        else reject(new Error(tr('Rasmni ixchamlashtirib bo‘lmadi.', 'Could not compress the image.', 'Не удалось сжать изображение.')))
      }, 'image/webp', 0.82)
    })
    if (blob.size > 2 * 1024 * 1024) throw new Error(tr('Rasmni kichikroq qilib tanlang.', 'Choose a smaller image.', 'Выберите изображение меньшего размера.'))
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error(tr('Rasmni o‘qib bo‘lmadi.', 'Could not read the image.', 'Не удалось прочитать изображение.')))
      reader.onerror = () => reject(new Error(tr('Rasmni o‘qib bo‘lmadi.', 'Could not read the image.', 'Не удалось прочитать изображение.')))
      reader.readAsDataURL(blob)
    })
  } finally {
    image.close()
  }
}

export default function App() {
  return <FinanceProvider><AuthGate/></FinanceProvider>
}

function AuthGate() {
  const auth = useAuth()
  if (auth.loading) return <div className="auth-loading" role="status"><span className="loading-spinner"/> {tr('Hisob tekshirilmoqda…', 'Checking your account…', 'Проверка аккаунта…')}</div>
  if (auth.guestMode) return <AuthenticatedApp/>
  if (!auth.configured || !auth.session) return <AuthPage configured={auth.configured}/>
  return <AuthenticatedApp/>
}

function mailProvider(email: string) {
  const domain = email.split('@')[1]?.toLowerCase() ?? ''
  const providers: [RegExp, string, string][] = [
    [/^(gmail|googlemail)\.com$/, 'Gmail', 'https://mail.google.com/'],
    [/^(outlook|hotmail|live|msn)\./, 'Outlook', 'https://outlook.live.com/mail/'],
    [/^yahoo\./, 'Yahoo Mail', 'https://mail.yahoo.com/'],
    [/^(icloud|me)\.com$/, 'iCloud Mail', 'https://www.icloud.com/mail'],
    [/^(mail|inbox|list|bk)\.ru$/, 'Mail.ru', 'https://e.mail.ru/'],
    [/^(yandex\.(ru|com|uz|kz|by|ua)|ya\.ru)$/, 'Yandex Mail', 'https://mail.yandex.com/'],
    [/^(proton\.me|protonmail\.com)$/, 'Proton Mail', 'https://mail.proton.me/'],
  ]
  const match = providers.find(([pattern]) => pattern.test(domain))
  return match ? { name: match[1], url: match[2] } : null
}

/** Shown right after sign-up (and when an unconfirmed account tries to sign in): tells the person to open their email now. */
function ConfirmEmailDialog({ email, onClose }: { email: string; onClose: () => void }) {
  const provider = email ? mailProvider(email) : null
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return <div className="auth-dialog-backdrop" onClick={event => { if (event.target === event.currentTarget) onClose() }}>
    <div className="auth-dialog" role="dialog" aria-modal="true" aria-labelledby="auth-dialog-title">
      <div className="auth-dialog-icon"><Mail size={26}/></div>
      <h2 id="auth-dialog-title">{email ? tr('Emailingizni tekshiring', 'Check your email', 'Проверьте почту') : tr('Emailingizni tasdiqlang', 'Confirm your email', 'Подтвердите почту')}</h2>
      <p>{email
        ? tr(<>Tasdiqlash havolasini <strong>{email}</strong> manziliga yubordik. Emailingizni hoziroq oching va havolani bosing, keyin tizimga kiring.</>,
             <>We sent a confirmation link to <strong>{email}</strong>. Open your email right away and click the link, then sign in.</>,
             <>Мы отправили ссылку для подтверждения на <strong>{email}</strong>. Откройте почту прямо сейчас, перейдите по ссылке, затем войдите.</>)
        : tr('Emailingiz hali tasdiqlanmagan. Ro‘yxatdan o‘tishda yuborilgan xatni oching, havolani bosing va qayta kiring.',
             'Your email is not confirmed yet. Open the message we sent when you registered, click the link, then sign in again.',
             'Ваша почта ещё не подтверждена. Откройте письмо, отправленное при регистрации, перейдите по ссылке и войдите снова.')}</p>
      <p className="auth-dialog-hint">{tr('Xat kelmasa, “Spam” papkasini tekshiring.', 'Can’t find it? Check your spam folder.', 'Не нашли письмо? Проверьте папку «Спам».')}</p>
      <div className="auth-dialog-actions">
        {provider && <a className="primary" href={provider.url} target="_blank" rel="noopener noreferrer" autoFocus><ExternalLink size={16}/> {tr(`${provider.name} pochtasini ochish`, `Open ${provider.name}`, `Открыть ${provider.name}`)}</a>}
        <button type="button" className={provider ? 'secondary' : 'primary'} autoFocus={!provider} onClick={onClose}>{tr('Kirish sahifasiga o‘tish', 'Go to sign in', 'Перейти ко входу')}</button>
      </div>
    </div>
  </div>
}

function AuthPage({configured}:{configured:boolean}) {
  const auth=useAuth()
  const finance=useFinance()
  const lang=finance.language
  const [mode,setMode]=useState<'login'|'register'>('login')
  const [email,setEmail]=useState('')
  const [username,setUsername]=useState('')
  const [password,setPassword]=useState('')
  const [submitting,setSubmitting]=useState(false)
  const [confirmation,setConfirmation]=useState<{email:string}|null>(null)
  const submit=async(e:FormEvent)=>{
    e.preventDefault()
    setSubmitting(true)
    auth.clearError()
    try {
      if(mode==='register') {
        const requiresConfirmation=await auth.register(email,username,password)
        if(requiresConfirmation) setConfirmation({email:email.trim().toLowerCase()})
      } else {
        await auth.login(username,password)
      }
    } catch (reason) {
      // The auth provider already exposes a safe, user-facing message; an unconfirmed email gets the friendlier dialog instead.
      if (reason instanceof Error && reason.message === 'EMAIL_NOT_CONFIRMED') { auth.clearError(); setConfirmation({email:''}) }
    }
    finally { setSubmitting(false) }
  }
  return <main className="auth-screen">
    <div className="auth-lang"><LanguageSwitcher/></div>
    <div className="auth-brand"><Logo/></div>
    <section className="auth-panel">
      <div className="auth-heading"><span className="auth-eyebrow">{authText(lang,'tagline')}</span><h1>{configured?authText(lang,mode==='login'?'signIn':'signUp'):tr('Bulut sozlamalari kerak', 'Cloud setup required', 'Требуется настройка облака')}</h1><p>{configured?authText(lang,'secureSync'):tr('Supabase ulanishi mavjud bo‘lmaguncha kirish faollashtirilmaydi.', 'Sign-in stays disabled until a Supabase connection is available.', 'Вход недоступен, пока не настроено подключение к Supabase.')}</p></div>
      {!configured?<div className="config-notice"><strong>{tr('Supabase sozlanmagan', 'Supabase is not configured', 'Supabase не настроен')}</strong><p>{tr(<><code>.env.example</code> faylidan <code>.env.local</code> yarating va loyiha URL hamda publishable/anon kalitini kiriting. Maxfiy service-role kalitini frontendga qo‘ymang.</>, <>Create <code>.env.local</code> from <code>.env.example</code> and enter your project URL and publishable/anon key. Never put the service-role key in the frontend.</>, <>Создайте <code>.env.local</code> из <code>.env.example</code> и укажите URL проекта и publishable/anon ключ. Никогда не добавляйте service-role ключ во фронтенд.</>)}</p><p>{tr('So‘ng dasturchi serverini qayta ishga tushiring.', 'Then restart the development server.', 'Затем перезапустите сервер разработки.')}</p></div>:
        <form className="auth-form" onSubmit={submit}>
          {mode==='register'&&<label>{authText(lang,'email')}<input type="email" autoComplete="email" required maxLength={254} value={email} onChange={e=>setEmail(e.target.value)} placeholder="name@example.com"/></label>}
          <label>{authText(lang,'username')}<input autoComplete="username" required minLength={3} maxLength={30} pattern="(?:[A-Za-z0-9._]|-){3,30}" value={username} onChange={e=>setUsername(e.target.value)} placeholder="username"/></label>
          <PasswordInput label={authText(lang,'password')} autoComplete={mode==='login'?'current-password':'new-password'} language={lang} value={password} onChange={setPassword} placeholder={authText(lang,'passwordHint')}/>
          {auth.error&&<p className="auth-error" role="alert">{authErrorText(auth.error,lang)}</p>}
          <button type="submit" className="primary auth-submit" disabled={submitting}>{submitting&&<span className="loading-spinner"/>}{submitting?authText(lang,'submitting'):authText(lang,mode==='login'?'submitLogin':'submitRegister')}</button>
          <button type="button" className="secondary auth-submit" onClick={()=>void auth.loginWithGoogle().catch(()=>{})}>{tr('Google orqali kirish', 'Continue with Google', 'Войти через Google')}</button>
          <p className="auth-switch">{authText(lang,mode==='login'?'noAccount':'hasAccount')} <button type="button" onClick={()=>{auth.clearError();setMode(mode==='login'?'register':'login')}}>{authText(lang,mode==='login'?'registerLink':'loginLink')}</button></p>
        </form>}
      <p className="auth-security">{authText(lang,'securityNote')}</p>
    </section>
    {confirmation&&<ConfirmEmailDialog email={confirmation.email} onClose={()=>{setConfirmation(null);setMode('login');setPassword('');auth.clearError()}}/>}
  </main>
}

function AuthenticatedApp() {
  const finance = useFinance()
  const auth = useAuth()
  const [page, setPage] = useState<Page>('home')
  const [modal, setModal] = useState<Modal>(null)
  const [morePage, setMorePage] = useState<'menu'|'wallets'|'debts'|'recurring'|'converter'|'settings'>('menu')
  const [editing, setEditing] = useState<Transaction | null>(null)
  const lang = finance.language
  const openAdd = (type: Modal) => { setEditing(null); setModal(type) }
  useEffect(() => {
    const themeColors: Record<Theme, string> = {
      'brand-light': '#2563EB',
      'brand-dark': '#0B1220',
      ocean: '#0E7490',
      forest: '#166534',
      sunset: '#C2410C',
      violet: '#6D28D9',
      sand: '#854D0E',
      graphite: '#111214',
      'forest-night': '#0A1410',
      plum: '#140F1E',
    }
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', themeColors[finance.theme])
  }, [finance.theme])

  return (
    <div
      className="app"
      data-theme={finance.theme}
      data-wallpaper={finance.backgroundImage ? 'custom' : undefined}
      style={finance.backgroundImage ? { '--user-wallpaper': `url("${finance.backgroundImage}")` } as React.CSSProperties : undefined}
    >
      <main>
        <header className="topbar">
          <Logo />
          <div className="topbar-actions">
            <LanguageSwitcher/>
            <button className="top-settings" onClick={() => { setPage('more'); setMorePage('settings') }}>
              <Settings size={18}/><span>{tr('Sozlamalar', 'Settings', 'Настройки')}</span>
            </button>
            {!auth.guestMode&&<button className="top-profile" onClick={() => { setPage('more'); setMorePage('settings') }} aria-label={tr('Hisob sozlamalari', 'Account settings', 'Настройки аккаунта')}>
              <span className="avatar">{(auth.profile?.full_name||auth.profile?.username||'e').slice(0,2).toUpperCase()}</span>
              <span>{auth.profile?.full_name||auth.profile?.username||tr('Hisob', 'Account', 'Аккаунт')}</span>
            </button>}
          </div>
        </header>
        {auth.guestMode&&<div className="app-error" role="status">{tr('Mahalliy mehmon rejimi: ma’lumotlar faqat shu brauzerda saqlanadi, akkaunt bilan sinxronlanmaydi.', 'Local guest mode: data is saved only in this browser and is not synced with an account.', 'Локальный гостевой режим: данные хранятся только в этом браузере и не синхронизируются с аккаунтом.')}</div>}
        {finance.currency!=='UZS'&&finance.exchangeRateError&&<div className="app-error" role="status">{finance.exchangeRateError}</div>}
        {finance.loading&&<div className="loading-strip" role="status"><span className="loading-spinner"/> {tr('Hisob ma’lumotlari yangilanmoqda…', 'Updating your account data…', 'Обновление данных аккаунта…')}</div>}
        {finance.error&&<div className="app-error" role="alert"><span>{finance.error}</span><button onClick={()=>void finance.refresh()}>{tr('Qayta urinish', 'Try again', 'Повторить')}</button><button className="error-dismiss" aria-label={tr('Yopish', 'Close', 'Закрыть')} onClick={finance.clearError}>×</button></div>}
        {page === 'home' && <Dashboard openModal={openAdd} openTransactions={() => setPage('transactions')} openWallets={() => { setPage('more'); setMorePage('wallets') }} />}
        {page === 'transactions' && <TransactionsPage onEdit={(item) => { setEditing(item); setModal(item.type) }} />}
        {page === 'statistics' && <StatisticsPage />}
        {page === 'budgets' && <BudgetsPage />}
        {page === 'more' && <MorePage morePage={morePage} setMorePage={setMorePage} openModal={setModal} />}
      </main>

      <nav className="bottom-nav" aria-label={tr('Asosiy menyu', 'Main menu', 'Главное меню')}>
        {nav.map(({id,icon:Icon}) => <button key={id} className={page === id ? 'active' : ''} aria-current={page === id ? 'page' : undefined} onClick={() => { setPage(id); if(id==='more')setMorePage('menu') }}>
          <Icon size={19}/><span>{t(lang, id === 'more' ? 'more' : id === 'home' ? 'home' : id === 'statistics' ? 'statistics' : id === 'budgets' ? 'budgets' : 'transactions')}</span>
        </button>)}
      </nav>

      {(modal === 'income' || modal === 'expense') && <TransactionModal type={modal} editing={editing} onClose={() => setModal(null)} />}
      {modal === 'wallet' && <WalletModal onClose={() => setModal(null)} />}
      {modal === 'transfer' && <TransferModal onClose={() => setModal(null)} />}
      {modal === 'debt' && <DebtModal onClose={() => setModal(null)} />}
      {modal === 'recurringIncome' && <RecurringIncomeModal onClose={() => setModal(null)} />}
      {modal === 'recurringExpense' && <RecurringExpenseModal onClose={() => setModal(null)} />}
    </div>
  )
}

function Dashboard({ openModal, openTransactions, openWallets }: { openModal:(m:Modal)=>void; openTransactions:()=>void; openWallets:()=>void }) {
  const f = useFinance()
  const [balanceVisible, setBalanceVisible] = useState(true)
  const balance = f.wallets.reduce((sum,w) => sum + w.balance, 0)
  const month = monthKey()
  const monthTransactions = getMonthTransactions(f.transactions.filter(t => t.category !== 'Transfer' && t.category !== 'Debt'), month)
  const stats = monthTransactions.reduce((sum, item) => ({ ...sum, [item.type]: sum[item.type] + item.amount }), { income: 0, expense: 0 })
  const chartRows = groupMonthTransactions(monthTransactions, month, 'week')
  const budget = f.budgets.find(b => b.month === month)
  const progress = budget?.amount ? Math.min((stats.expense / budget.amount) * 100, 100) : 0
  const walletIcon = (icon:string) => icon === 'bank' ? <CreditCard/> : icon === 'savings' ? <PiggyBank/> : <Banknote/>

  return <div className="page dashboard">
    <div className="greeting"><div><p><PersonalGreeting/></p><h1>{tr('Boshqaruv paneli', 'Dashboard', 'Панель управления')}</h1></div></div>
    <section className="balance-card">
      <div className="balance-top"><span>{tr('Umumiy balans', 'Total balance', 'Общий баланс')}</span><button className="icon-btn light" aria-label={balanceVisible?tr('Balansni yashirish', 'Hide balance', 'Скрыть баланс'):tr('Balansni ko‘rsatish', 'Show balance', 'Показать баланс')} aria-pressed={balanceVisible} onClick={() => setBalanceVisible((visible) => !visible)}>{balanceVisible?<Eye size={18}/>:<EyeOff size={18}/>}</button></div>
      <h2>{balanceVisible?f.formatAmount(balance):'••••••••'}</h2>
      <div className="balance-summary">
        <div><span className="summary-icon income"><ArrowDownLeft size={18}/></span><div><small>{tr('Kirim', 'Income', 'Доход')}</small><strong>{balanceVisible?f.formatAmount(stats.income):'••••••'}</strong></div></div>
        <div><span className="summary-icon expense"><ArrowUpRight size={18}/></span><div><small>{tr('Chiqim', 'Expense', 'Расход')}</small><strong>{balanceVisible?f.formatAmount(stats.expense):'••••••'}</strong></div></div>
      </div>
    </section>

    <section className="quick-section">
      <div className="section-head"><h3>{tr('Tezkor amallar', 'Quick actions', 'Быстрые действия')}</h3></div>
      <div className="quick-actions">
        <button className="quick-income" onClick={() => openModal('income')}><span className="quick-icon green"><Plus size={20}/></span><span>{tr('Kirim qo‘shish', 'Add income', 'Добавить доход')}</span></button>
        <button className="quick-expense" onClick={() => openModal('expense')}><span className="quick-icon red"><ArrowUpRight size={20}/></span><span>{tr('Chiqim qo‘shish', 'Add expense', 'Добавить расход')}</span></button>
        <button className="quick-transfer" onClick={() => openModal('transfer')}><span className="quick-icon blue"><ArrowLeftRight size={20}/></span><span>{tr('Pul o‘tkazish', 'Transfer money', 'Перевод денег')}</span></button>
      </div>
    </section>

    <section className="chart-card dashboard-trend">
      <div className="chart-heading"><div><h3>{tr('Oylik tahlil', 'Monthly overview', 'Обзор за месяц')}</h3><p>{formatMonth(month)}</p></div><div className="chart-controls"><span className="chart-legend income-legend">{tr('Kirim', 'Income', 'Доход')}</span><span className="chart-legend expense-legend">{tr('Chiqim', 'Expense', 'Расход')}</span></div></div>
      <div className="monthly-totals"><div><span>{tr('Jami kirim', 'Total income', 'Всего доходов')}</span><strong className="income-text">{f.formatAmount(stats.income)}</strong></div><div><span>{tr('Jami chiqim', 'Total expenses', 'Всего расходов')}</span><strong className="expense-text">{f.formatAmount(stats.expense)}</strong></div></div>
      <ResponsiveContainer width="100%" height={220}><LineChart data={chartRows} margin={{top:12,right:8,left:0,bottom:0}}><CartesianGrid strokeDasharray="3 3" vertical={false}/><XAxis dataKey="name" tickLine={false}/><YAxis tickFormatter={value=>formatCompactMoney(Number(value),f.currency,f.exchangeRates)} width={72} tickLine={false}/><Tooltip content={(props)=><FinanceChartTooltip {...props} formatAmount={f.formatAmount}/>} cursor={{stroke:'var(--muted)',strokeDasharray:'4 4',strokeWidth:1}} offset={12} reverseDirection={{y:true}} isAnimationActive={false}/><Line name={tr('Kirim', 'Income', 'Доход')} dataKey="income" type="monotone" stroke="var(--chart-income)" strokeWidth={2.5} dot={false} activeDot={{r:4}}/><Line name={tr('Chiqim', 'Expense', 'Расход')} dataKey="expense" type="monotone" stroke="var(--chart-expense)" strokeWidth={2.5} dot={false} activeDot={{r:4}}/></LineChart></ResponsiveContainer>
      {!monthTransactions.length&&<p className="chart-empty">{tr('Bu oyda operatsiya yo‘q. Ma’lumot qo‘shilgach, tahlil shu yerda ko‘rinadi.', 'No transactions this month. Your overview will appear here once you add data.', 'В этом месяце нет операций. Обзор появится здесь после добавления данных.')}</p>}
    </section>

    <section>
      <div className="section-head"><h3>{tr('Hamyonlar', 'Wallets', 'Кошельки')}</h3><button onClick={openWallets}>{tr('Hammasi', 'All', 'Все')} <ChevronRight size={16}/></button></div>
      <div className="wallet-grid">
        {f.wallets.map(w => <article className="wallet-card" key={w.id}>
          <div className="wallet-icon" style={{background: w.color+'18', color:w.color}}>{walletIcon(w.icon)}</div>
          <div><span>{w.name}</span><strong>{f.formatAmount(w.balance)}</strong></div>
        </article>)}
      </div>
    </section>

    <section>
      <div className="section-head"><h3>{tr('Oylik byudjet', 'Monthly budget', 'Месячный бюджет')}</h3><span>{progress.toFixed(0)}%</span></div>
      <div className="budget-card">
        <div className="budget-row"><strong>{f.formatAmount(stats.expense)}</strong><span>{budget ? ` / ${f.formatAmount(budget.amount)}` : tr(' Byudjet belgilanmagan', ' No budget set', ' Бюджет не задан')}</span></div>
        <div className="progress"><div style={{width:`${progress}%`,background:budgetColor(progress)}} /></div>
        <small>{budget ? tr(`${f.formatAmount(Math.max(budget.amount - stats.expense,0))} qoldi`, `${f.formatAmount(Math.max(budget.amount - stats.expense,0))} left`, `Осталось ${f.formatAmount(Math.max(budget.amount - stats.expense,0))}`) : tr('Byudjetlar bo‘limida belgilang', 'Set it in the Budgets section', 'Задайте в разделе «Бюджеты»')}</small>
      </div>
    </section>

    <section>
      <div className="section-head"><h3>{tr('Oxirgi operatsiyalar', 'Recent transactions', 'Последние операции')}</h3><button onClick={openTransactions}>{tr('Hammasi', 'All', 'Все')} <ChevronRight size={16}/></button></div>
      <div className="transaction-list">
        {f.transactions.slice(0,5).map(item => <TransactionRow key={item.id} item={item} />)}
        {!f.transactions.length && <div className="empty">{tr('Hozircha operatsiyalar yo‘q', 'No transactions yet', 'Операций пока нет')}</div>}
      </div>
    </section>
  </div>
}

function TransactionRow({ item, onEdit, onDelete }: { item:Transaction; onEdit?:(i:Transaction)=>void; onDelete?:(i:Transaction)=>void }) {
  const f = useFinance()
  const wallet = f.wallets.find(w => w.id === item.walletId)
  return <article className="transaction-row">
    <div className={`tx-icon ${item.type}`}>{item.type === 'income' ? <ArrowDownLeft/> : <ArrowUpRight/>}</div>
    <div className="tx-main"><strong>{item.customCategory || formatCategory(item.category)}</strong><span>{item.description?`${item.description} · `:''}{wallet?.name} · {formatDate(item.date)}</span></div>
    <div className={`tx-amount ${item.type}`}>{item.type === 'income' ? '+' : '-'}{f.formatAmount(item.amount)}</div>
    {(onEdit || onDelete) && <div className="row-actions"><button className="icon-btn" onClick={() => onEdit?.(item)} aria-label={tr('Tahrirlash', 'Edit', 'Изменить')}><Pencil size={16}/></button><button className="icon-btn danger" onClick={() => onDelete?.(item)} aria-label={tr('O‘chirish', 'Delete', 'Удалить')}><Trash2 size={16}/></button></div>}
  </article>
}

function TransactionsPage({ onEdit }: { onEdit:(item:Transaction)=>void }) {
  const f = useFinance()
  const [search,setSearch] = useState('')
  const [type,setType] = useState('all')
  const [wallet,setWallet] = useState('all')
  const [category,setCategory] = useState('all')
  const filtered = f.transactions.filter(t =>
    (!search || `${t.category} ${t.description ?? ''}`.toLowerCase().includes(search.toLowerCase())) &&
    (type === 'all' || t.type === type) &&
    (wallet === 'all' || t.walletId === wallet) &&
    (category === 'all' || t.category === category)
  )
  return <div className="page">
    <div className="page-title"><div><p>{tr('Moliyaviy tarix', 'Financial history', 'История финансов')}</p><h1>{tr('Operatsiyalar', 'Transactions', 'Операции')}</h1></div></div>
    <div className="toolbar">
      <label className="search"><Search size={18}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder={tr('Qidirish', 'Search', 'Поиск')}/></label>
      <select value={type} onChange={e=>setType(e.target.value)}><option value="all">{tr('Hammasi', 'All', 'Все')}</option><option value="income">{tr('Kirim', 'Income', 'Доход')}</option><option value="expense">{tr('Chiqim', 'Expense', 'Расход')}</option></select>
      <select value={wallet} onChange={e=>setWallet(e.target.value)}><option value="all">{tr('Barcha hamyonlar', 'All wallets', 'Все кошельки')}</option>{f.wallets.map(w=><option key={w.id} value={w.id}>{w.name}</option>)}</select>
      <select value={category} onChange={e=>setCategory(e.target.value)}><option value="all">{tr('Barcha toifalar', 'All categories', 'Все категории')}</option>{f.categories.map(c=><option key={c.id} value={c.name}>{formatCategory(c.name)}</option>)}</select>
    </div>
    <div className="transaction-list wide">
      {filtered.map(item => <TransactionRow key={item.id} item={item} onEdit={onEdit} onDelete={(item)=>void f.deleteTransaction(item.id).catch(error=>alert(error instanceof Error?error.message:tr('Tranzaksiya o‘chirilmadi', 'Could not delete the transaction', 'Не удалось удалить операцию')))} />)}
      {!filtered.length && <div className="empty">{tr('Operatsiyalar topilmadi', 'No transactions found', 'Операции не найдены')}</div>}
    </div>
  </div>
}

function StatisticsPage() {
  const f = useFinance()
  const [selectedMonth,setSelectedMonth]=useState(monthKey())
  const [grouping,setGrouping]=useState<'day'|'week'>('day')
  const normal = f.transactions.filter(t => t.category !== 'Transfer' && t.category !== 'Debt')
  const monthTransactions=getMonthTransactions(normal,selectedMonth)
  const totals=monthTransactions.reduce((sum,t)=>({...sum,[t.type]:sum[t.type as 'income'|'expense']+t.amount}),{income:0,expense:0})
  const chartRows=groupMonthTransactions(monthTransactions,selectedMonth,grouping)
  const net=totals.income-totals.expense
  const categories = summarizeExpenseCategories(monthTransactions)
  const categoryTotal = categories.reduce((sum, category) => sum + category.value, 0)
  const colors=['#2563EB','#16A34A','#F59E0B','#DC2626','#8B5CF6','#0EA5E9','#14B8A6']
  const categoryData=categories.map((category,index)=>({...category,color:colors[index%colors.length]}))
  return <div className="page">
    <div className="page-title"><div><p>{tr('Moliyaviy tahlil', 'Financial analysis', 'Финансовый анализ')}</p><h1>{tr('Tahlil', 'Analytics', 'Аналитика')}</h1></div><label className="month-picker"><span>{tr('Oy', 'Month', 'Месяц')}</span><input aria-label={tr('Tanlangan oy', 'Selected month', 'Выбранный месяц')} type="month" value={selectedMonth} onChange={e=>setSelectedMonth(e.target.value)}/></label></div>
    <div className="stats-grid">
      <article className="stat-card"><span>{tr('Oylik kirim', 'Monthly income', 'Доходы за месяц')}</span><strong className="green-text">{f.formatAmount(totals.income)}</strong></article>
      <article className="stat-card"><span>{tr('Oylik chiqim', 'Monthly expenses', 'Расходы за месяц')}</span><strong className="red-text">{f.formatAmount(totals.expense)}</strong></article>
      <article className="stat-card"><span>{tr('Daromad farqi', 'Net result', 'Разница')}</span><strong className={net<0?'red-text':'green-text'}>{f.formatAmount(net)}</strong></article>
    </div>
    <div className="chart-grid">
      <article className="chart-card monthly-chart">
        <div className="chart-heading"><div><h3>{tr('Kirim va chiqim', 'Income and expenses', 'Доходы и расходы')}</h3><p>{formatMonth(selectedMonth)}</p></div><div className="chart-controls"><span className="chart-legend income-legend">{tr('Kirim', 'Income', 'Доход')}</span><span className="chart-legend expense-legend">{tr('Chiqim', 'Expense', 'Расход')}</span><div className="chart-toggle"><button className={grouping==='day'?'active':''} onClick={()=>setGrouping('day')}>{tr('Kun', 'Day', 'День')}</button><button className={grouping==='week'?'active':''} onClick={()=>setGrouping('week')}>{tr('Hafta', 'Week', 'Неделя')}</button></div></div></div>
        <div className="monthly-totals"><div><span>{tr('Kirim jami', 'Total income', 'Всего доходов')}</span><strong className="income-text">{f.formatAmount(totals.income)}</strong></div><div><span>{tr('Chiqim jami', 'Total expenses', 'Всего расходов')}</span><strong className="expense-text">{f.formatAmount(totals.expense)}</strong></div></div>
        <ResponsiveContainer width="100%" height={260}><LineChart data={chartRows} margin={{top:8,right:8,left:0,bottom:0}}><CartesianGrid strokeDasharray="3 3" vertical={false}/><XAxis dataKey="name" interval={grouping==='day'?3:0} tickLine={false}/><YAxis tickFormatter={value=>formatCompactMoney(Number(value),f.currency,f.exchangeRates)} width={72} tickLine={false}/><Tooltip content={(props)=><FinanceChartTooltip {...props} formatAmount={f.formatAmount}/>} cursor={{stroke:'var(--muted)',strokeDasharray:'4 4',strokeWidth:1}} offset={12} reverseDirection={{y:true}} isAnimationActive={false}/><Line name={tr('Kirim', 'Income', 'Доход')} dataKey="income" type="monotone" stroke="var(--chart-income)" strokeWidth={2.5} dot={false} activeDot={{r:4}}/><Line name={tr('Chiqim', 'Expense', 'Расход')} dataKey="expense" type="monotone" stroke="var(--chart-expense)" strokeWidth={2.5} dot={false} activeDot={{r:4}}/></LineChart></ResponsiveContainer>
        {!monthTransactions.length&&<p className="chart-empty">{tr('Bu oyda kirim yoki chiqim qayd etilmagan.', 'No income or expenses recorded this month.', 'В этом месяце доходы и расходы не записаны.')}</p>}
      </article>
      <article className="chart-card category-card">
        <div className="category-card-heading">
          <div><h3>{tr('Chiqimlar toifalar bo‘yicha', 'Expenses by category', 'Расходы по категориям')}</h3><p>{formatMonth(selectedMonth)}</p></div>
          <div className="category-total"><span>{tr('Jami chiqim', 'Total expenses', 'Всего расходов')}</span><strong>{f.formatAmount(categoryTotal)}</strong></div>
        </div>
        <div className={`category-breakdown${categoryData.length ? '' : ' is-empty'}`}>
          <div className={`category-chart-area${categoryData.length ? '' : ' is-empty'}`}>
            {categoryData.length
              ? <ResponsiveContainer width="100%" height={180}><PieChart><Pie data={categoryData} dataKey="value" nameKey="name" innerRadius={53} outerRadius={77} paddingAngle={3} stroke="var(--surface)" strokeWidth={2}>{categoryData.map(category=><Cell key={category.name} fill={category.color}/>)}</Pie><Tooltip content={props=><ExpenseCategoryTooltip {...props} formatAmount={f.formatAmount}/>} isAnimationActive={false}/></PieChart></ResponsiveContainer>
              : <div className="category-empty-ring"/>}
            <div className="category-donut-center"><strong>{formatCompactMoney(categoryTotal,f.currency,f.exchangeRates)}</strong><span>{categoryData.length?tr('Jami chiqim', 'Total expenses', 'Всего расходов'):tr('Hozircha yo‘q', 'None yet', 'Пока нет')}</span></div>
          </div>
          <div className="category-list">
            {categoryData.length
              ? categoryData.map(category=>{
                const percentage=Math.round(category.value/categoryTotal*100)
                return <div className="category-item" key={category.name}>
                  <div className="category-item-heading">
                    <span className="category-item-name"><i style={{backgroundColor:category.color}}/>{category.name}</span>
                    <strong>{f.formatAmount(category.value)}</strong>
                  </div>
                  <div className="category-item-progress"><span style={{width:`${percentage}%`,backgroundColor:category.color}}/><small>{percentage}%</small></div>
                </div>
              })
              : <p className="category-empty-message" role="status">{tr('Tanlangan oyda chiqim qayd etilmagan.', 'No expenses recorded in the selected month.', 'В выбранном месяце расходов нет.')}</p>}
          </div>
        </div>
      </article>
      <article className="chart-card full wallet-balance-chart"><h3>{tr('Hamyonlar bo‘yicha balans', 'Balance by wallet', 'Баланс по кошелькам')}</h3><ResponsiveContainer width="100%" height={240}><BarChart data={f.wallets.map(w=>({name:w.name,balance:w.balance,color:w.color}))} margin={{top:12,right:12,left:0,bottom:4}}><CartesianGrid strokeDasharray="3 3" vertical={false}/><XAxis dataKey="name" tickLine={false}/><YAxis tickFormatter={value=>formatCompactMoney(Number(value),f.currency,f.exchangeRates)} width={72} tickLine={false}/><Tooltip content={(props)=><WalletBalanceTooltip {...props} formatAmount={f.formatAmount}/>} cursor={{fill:'var(--accent-soft)',opacity:.45}} offset={12} isAnimationActive={false}/><Bar dataKey="balance" name={tr('Balans', 'Balance', 'Баланс')} radius={[8,8,0,0]} maxBarSize={64}>{f.wallets.map(wallet=><Cell key={wallet.id} fill={wallet.color}/>)}</Bar></BarChart></ResponsiveContainer></article>
    </div>
  </div>
}

function BudgetsPage() {
  const f=useFinance(); const [amount,setAmount]=useState(''); const month=monthKey()
  const existing=f.budgets.find(b=>b.month===month)
  useEffect(()=>{ if(existing) setAmount(String(existing.amount)) },[existing?.amount])
  const spent=f.transactions.filter(t=>t.date.startsWith(month)&&t.type==='expense'&&t.category!=='Transfer'&&t.category!=='Debt').reduce((s,t)=>s+t.amount,0)
  const budget=existing?.amount??0
  const pct=budget?spent/budget*100:0
  const submit=(e:FormEvent)=>{e.preventDefault();const value=Number(amount);if(value>0) void f.saveBudget(month,value).catch(error=>alert(error instanceof Error?error.message:tr('Budjet saqlanmadi', 'Could not save the budget', 'Не удалось сохранить бюджет')))}
  return <div className="page"><div className="page-title"><div><p>{formatMonth(monthKey())}</p><h1>{tr('Byudjetlar', 'Budgets', 'Бюджеты')}</h1></div></div>
    <div className="budget-layout">
      <section className="budget-main">
        <div className="budget-ring" style={{'--progress':`${Math.min(pct,100)*3.6}deg`,'--accent':budgetColor(pct)} as React.CSSProperties}><div><strong>{pct.toFixed(0)}%</strong><span>{tr('sarflandi', 'spent', 'потрачено')}</span></div></div>
        <div className="budget-numbers"><div><span>{tr('Byudjet', 'Budget', 'Бюджет')}</span><strong>{f.formatAmount(budget)}</strong></div><div><span>{tr('Sarflandi', 'Spent', 'Потрачено')}</span><strong className="red-text">{f.formatAmount(spent)}</strong></div><div><span>{tr('Qoldiq', 'Remaining', 'Остаток')}</span><strong className="green-text">{f.formatAmount(Math.max(budget-spent,0))}</strong></div></div>
      </section>
      <form className="card-form" onSubmit={submit}><h3>{tr('Oylik byudjet', 'Monthly budget', 'Месячный бюджет')}</h3><label>{tr('Byudjet summasi (so‘m)', 'Budget amount (UZS)', 'Сумма бюджета (сум)')}<AmountInput value={amount} onChange={setAmount} placeholder="0"/></label><button className="primary" type="submit">{tr('Saqlash', 'Save', 'Сохранить')}</button></form>
    </div>
  </div>
}

function MorePage({ morePage,setMorePage,openModal }: { morePage:string; setMorePage:(v:any)=>void; openModal:(m:Modal)=>void }) {
  const f=useFinance()
  if(morePage==='wallets') return <WalletsPage back={()=>setMorePage('menu')} openModal={openModal}/>
  if(morePage==='debts') return <DebtsPage back={()=>setMorePage('menu')} openModal={openModal}/>
  if(morePage==='recurring') return <RecurringPage back={()=>setMorePage('menu')} openModal={openModal}/>
  if(morePage==='converter') return <ConverterPage back={()=>setMorePage('menu')}/>
  if(morePage==='settings') return <SettingsPage back={()=>setMorePage('menu')}/>
  const items=[
    {key:'wallets',icon:WalletCards,title:tr('Hamyonlar', 'Wallets', 'Кошельки'),sub:tr(`${f.wallets.length} ta hamyon`, `Wallets: ${f.wallets.length}`, `Кошельков: ${f.wallets.length}`)},
    {key:'debts',icon:ReceiptText,title:tr('Qarzlar', 'Debts', 'Долги'),sub:tr('Qarz va qarzdorliklar', 'Money you owe and are owed', 'Долги и должники')},
    {key:'recurring',icon:Repeat2,title:tr('Takrorlanuvchi to‘lovlar', 'Recurring payments', 'Регулярные платежи'),sub:tr('Daromad va eslatmalar', 'Income and reminders', 'Доходы и напоминания')},
    {key:'converter',icon:CircleDollarSign,title:tr('Valyuta ayirboshlash', 'Currency converter', 'Конвертер валют'),sub:tr('Ma’lumot uchun', 'For reference only', 'Только для справки')},
  ]
  return <div className="page"><div className="page-title"><div><p>{tr('Qo‘shimcha imkoniyatlar', 'More features', 'Дополнительные возможности')}</p><h1>{tr('Yana', 'More', 'Ещё')}</h1></div></div>
    <div className="menu-list">{items.map(item=>{const Icon=item.icon;return <button key={item.key} onClick={()=>setMorePage(item.key)}><span className="menu-icon"><Icon size={20}/></span><div><strong>{item.title}</strong><small>{item.sub}</small></div><ChevronRight size={18}/></button>})}</div>
    <h3 className="list-label">{tr('Xabarnomalar', 'Notifications', 'Уведомления')}</h3>
    <div className="notifications"><button onClick={()=>void f.markNotificationsRead().catch(error=>alert(error instanceof Error?error.message:tr('Bildirishnomalar yangilanmadi', 'Could not update notifications', 'Не удалось обновить уведомления')))}><Bell size={19}/><div><strong>{tr('Barcha bildirishnomalar', 'All notifications', 'Все уведомления')}</strong><small>{tr(`${f.notifications.filter(n=>!n.read).length} ta o‘qilmagan`, `Unread: ${f.notifications.filter(n=>!n.read).length}`, `Непрочитано: ${f.notifications.filter(n=>!n.read).length}`)}</small></div></button></div>
    <button className="settings-link" onClick={()=>setMorePage('settings')}><Settings size={19}/><span>{tr('Sozlamalar', 'Settings', 'Настройки')}</span><ChevronRight size={18}/></button>
  </div>
}

function BackHeader({title,back}:{title:string;back:()=>void}){return <div className="back-head"><button className="icon-btn" aria-label={tr('Orqaga', 'Back', 'Назад')} onClick={back}><ChevronRight size={20}/></button><h1>{title}</h1></div>}

function WalletsPage({back,openModal}:{back:()=>void;openModal:(m:Modal)=>void}) {
  const f=useFinance(); const [renaming,setRenaming]=useState<string|null>(null); const [name,setName]=useState('')
  return <div className="page"><BackHeader title={tr('Hamyonlar', 'Wallets', 'Кошельки')} back={back}/><button className="primary compact" onClick={()=>openModal('wallet')}><Plus size={18}/> {tr('Hamyon qo‘shish', 'Add wallet', 'Добавить кошелёк')}</button>
    <div className="wallet-manager">{f.wallets.map(w=><article key={w.id}><div className="wallet-icon" style={{background:w.color+'18',color:w.color}}>{w.icon==='bank'?<CreditCard/>:w.icon==='savings'?<PiggyBank/>:<Banknote/>}</div>{renaming===w.id?<form onSubmit={e=>{e.preventDefault();void f.updateWallet(w.id,name).then(()=>setRenaming(null)).catch(error=>alert(error instanceof Error?error.message:tr('Hamyon yangilanmadi', 'Could not update the wallet', 'Не удалось обновить кошелёк')))}}><input autoFocus value={name} onChange={e=>setName(e.target.value)}/><button type="submit"><Check size={16}/></button></form>:<div className="wallet-manager-main"><strong>{w.name}</strong><span>{f.formatAmount(w.balance)}</span></div>}<div className="row-actions"><button className="icon-btn" onClick={()=>{setRenaming(w.id);setName(w.name)}}><Pencil size={16}/></button><button className="icon-btn danger" onClick={()=>{if(confirm(tr('Hamyon o‘chirilsinmi?', 'Delete this wallet?', 'Удалить кошелёк?')))void f.deleteWallet(w.id).catch(error=>alert(error instanceof Error?error.message:tr('Hamyon o‘chirilmadi', 'Could not delete the wallet', 'Не удалось удалить кошелёк')))}}><Trash2 size={16}/></button></div></article>)}</div>
  </div>
}

function DebtsPage({back,openModal}:{back:()=>void;openModal:(m:Modal)=>void}) {
  const f=useFinance(); const [tab,setTab]=useState<'borrowed'|'lent'>('borrowed'); const [repay,setRepay]=useState<{id:string;amount:string}|null>(null)
  const list=f.debts.filter(d=>d.type===tab)
  const submit=async(e:FormEvent)=>{e.preventDefault();if(!repay)return;const value=Math.trunc(Number(repay.amount));const debt=f.debts.find(d=>d.id===repay.id);if(!debt||value<=0||value>debt.remaining){alert(tr('Noto‘g‘ri summa', 'Invalid amount', 'Неверная сумма'));return}try{const result=await f.repayDebt(repay.id,value);if(result==='insufficient'){alert(tr('Hamyonda mablag‘ yetarli emas.', 'Insufficient funds in the wallet.', 'Недостаточно средств в кошельке.'));return}setRepay(null)}catch(error){alert(error instanceof Error?error.message:tr('To‘lov saqlanmadi', 'Could not save the payment', 'Не удалось сохранить платёж'))}}
  return <div className="page"><BackHeader title={tr('Qarzlar', 'Debts', 'Долги')} back={back}/><div className="tabs"><button className={tab==='borrowed'?'active':''} onClick={()=>setTab('borrowed')}>{tr('Men qarzdorman', 'I owe', 'Я должен')}</button><button className={tab==='lent'?'active':''} onClick={()=>setTab('lent')}>{tr('Menga qarzdor', 'Owed to me', 'Мне должны')}</button></div>
    <button className="primary compact" onClick={()=>openModal('debt')}><Plus size={18}/> {tr('Qarz qo‘shish', 'Add debt', 'Добавить долг')}</button>
    <div className="debt-list">{list.map(d=><article key={d.id}><div className={`debt-mark ${d.type}`}>{d.type==='borrowed'?<ArrowUpRight/>:<ArrowDownLeft/>}</div><div className="debt-main"><strong>{d.person}</strong><span>{d.description||formatDate(d.date)}</span><small>{tr('Jami', 'Total', 'Всего')} {f.formatAmount(d.amount)}</small></div><div className="debt-balance"><strong>{f.formatAmount(d.remaining)}</strong><span className={d.status==='completed'?'completed':''}>{d.status==='completed'?tr('To‘langan', 'Paid', 'Погашен'):tr('Faol', 'Active', 'Активен')}</span></div><div className="row-actions">{d.status==='active'&&<button className="icon-btn" onClick={()=>setRepay({id:d.id,amount:String(d.remaining)})} title={tr('To‘lov', 'Payment', 'Платёж')}><Check size={16}/></button>}<button className="icon-btn danger" onClick={()=>{if(confirm(tr('Qarz o‘chirilsinmi?', 'Delete this debt?', 'Удалить долг?')))void f.deleteDebt(d.id).catch(error=>alert(error instanceof Error?error.message:tr('Qarz o‘chirilmadi', 'Could not delete the debt', 'Не удалось удалить долг')))}}><Trash2 size={16}/></button></div></article>)}{!list.length&&<div className="empty">{tr('Bu bo‘limda qarz yo‘q', 'No debts in this section', 'В этом разделе долгов нет')}</div>}</div>
    {repay&&<ModalShell title={tr('Qarz bo‘yicha to‘lov', 'Debt payment', 'Платёж по долгу')} onClose={()=>setRepay(null)}><form className="modal-form" onSubmit={submit}><label>{tr('To‘lov summasi (so‘m)', 'Payment amount (UZS)', 'Сумма платежа (сум)')}<AmountInput required value={repay.amount} onChange={value=>setRepay({...repay,amount:value})}/></label><button className="primary" type="submit">{tr('To‘lovni saqlash', 'Save payment', 'Сохранить платёж')}</button></form></ModalShell>}
  </div>
}

function RecurringPage({back,openModal}:{back:()=>void;openModal:(m:Modal)=>void}) {
  const f=useFinance()
  return <div className="page"><BackHeader title={tr('Takrorlanuvchi', 'Recurring', 'Регулярные')} back={back}/><div className="recurring-actions"><button className="primary compact" onClick={()=>openModal('recurringIncome')}><Plus size={18}/> {tr('Kirim', 'Income', 'Доход')}</button><button className="secondary compact" onClick={()=>openModal('recurringExpense')}><Plus size={18}/> {tr('Xarajat eslatmasi', 'Expense reminder', 'Напоминание о расходе')}</button></div>
    <h3 className="list-label">{tr('Takrorlanuvchi kirimlar', 'Recurring income', 'Регулярные доходы')}</h3><div className="recurring-list">{f.recurringIncomes.map(r=><article key={r.id}><span className="menu-icon"><Repeat2 size={18}/></span><div><strong>{r.name}</strong><small>{formatRecurrence(r.recurrence)} · {f.formatAmount(r.amount)}</small></div><button className="icon-btn danger" onClick={()=>void f.deleteRecurring('income',r.id).catch(error=>alert(error instanceof Error?error.message:tr('Kirim o‘chirilmadi', 'Could not delete the income', 'Не удалось удалить доход')))}><Trash2 size={16}/></button></article>)}{!f.recurringIncomes.length&&<div className="empty">{tr('Takrorlanuvchi kirim yo‘q', 'No recurring income', 'Регулярных доходов нет')}</div>}</div>
    <h3 className="list-label">{tr('Xarajat eslatmalari', 'Expense reminders', 'Напоминания о расходах')}</h3><div className="recurring-list">{f.recurringExpenses.map(r=><article key={r.id}><span className="menu-icon amber"><CalendarClock size={18}/></span><div><strong>{r.name}</strong><small>{formatRecurrence(r.recurrence)} · {f.formatAmount(r.amount)} · {formatDate(r.nextDate)}</small></div><button className="icon-btn danger" onClick={()=>void f.deleteRecurring('expense',r.id).catch(error=>alert(error instanceof Error?error.message:tr('Eslatma o‘chirilmadi', 'Could not delete the reminder', 'Не удалось удалить напоминание')))}><Trash2 size={16}/></button></article>)}{!f.recurringExpenses.length&&<div className="empty">{tr('Eslatma yo‘q', 'No reminders', 'Напоминаний нет')}</div>}</div>
  </div>
}

function ConverterPage({back}:{back:()=>void}) {
  const f=useFinance()
  const [amount,setAmount]=useState('1000000'); const [from,setFrom]=useState<CurrencyCode>('UZS'); const [to,setTo]=useState<CurrencyCode>('USD')
  const converted=convertCurrency(Number(amount),from,to,f.exchangeRates)
  const result=converted===null?'—':new Intl.NumberFormat(locales[getLanguage()],{minimumFractionDigits:to==='UZS'?0:2,maximumFractionDigits:to==='UZS'?0:2}).format(converted)
  return <div className="page"><BackHeader title={tr('Valyuta ayirboshlash', 'Currency converter', 'Конвертер валют')} back={back}/><div className="converter-card"><div className="convert-input"><span>{tr('Summa', 'Amount', 'Сумма')}</span><AmountInput allowDecimal value={amount} onChange={setAmount}/><select value={from} onChange={e=>{if(isCurrencyCode(e.target.value))setFrom(e.target.value)}}>{currencyCodes.map(c=><option key={c}>{c}</option>)}</select></div><div className="convert-divider"><ArrowLeftRight size={19}/></div><div className="convert-input"><span>{tr('Natija', 'Result', 'Результат')}</span><strong>{result} {to}</strong><select value={to} onChange={e=>{if(isCurrencyCode(e.target.value))setTo(e.target.value)}}>{currencyCodes.map(c=><option key={c}>{c}</option>)}</select></div>{f.exchangeRateError&&<p className="error-text" role="status">{f.exchangeRateError}</p>}<small className="rate-note">{tr('Kurs ma’lumot uchun beriladi. Oxirgi yangilanish:', 'Rates are for reference only. Last updated:', 'Курсы приведены для справки. Последнее обновление:')} {f.exchangeRatesUpdatedAt?formatDateTime(f.exchangeRatesUpdatedAt):'—'}</small></div></div>
}

function SettingsPage({back}:{back:()=>void}) {
  const f=useFinance()
  const auth=useAuth()
  const lang=f.language
  const [fullName,setFullName]=useState(auth.profile?.full_name??'')
  const [currentPassword,setCurrentPassword]=useState('')
  const [newPassword,setNewPassword]=useState('')
  const [confirmPassword,setConfirmPassword]=useState('')
  const [feedback,setFeedback]=useState('')
  const [actionError,setActionError]=useState('')
  const [saving,setSaving]=useState(false)
  const wallpaperInput=useRef<HTMLInputElement>(null)
  const [wallpaperError,setWallpaperError]=useState('')
  const [savingWallpaper,setSavingWallpaper]=useState(false)
  useEffect(()=>setFullName(auth.profile?.full_name??''),[auth.profile?.full_name])
  const saveProfile=async(e:FormEvent)=>{
    e.preventDefault();setSaving(true);setFeedback('');setActionError('')
    try{await auth.updateProfile(fullName);setFeedback(tr('Profil saqlandi.', 'Profile saved.', 'Профиль сохранён.'))}
    catch(error){setActionError(authMessage(error,tr('Profil saqlanmadi.', 'Could not save the profile.', 'Не удалось сохранить профиль.')))}
    finally{setSaving(false)}
  }
  const savePassword=async(e:FormEvent)=>{
    e.preventDefault();setFeedback('');setActionError('')
    if(newPassword!==confirmPassword){setActionError(tr('Yangi parollar bir xil emas.', 'The new passwords do not match.', 'Новые пароли не совпадают.'));return}
    setSaving(true)
    try{await auth.changePassword(currentPassword,newPassword);setCurrentPassword('');setNewPassword('');setConfirmPassword('');setFeedback(tr('Parol muvaffaqiyatli yangilandi.', 'Password updated successfully.', 'Пароль успешно обновлён.'))}
    catch(error){setActionError(authMessage(error,tr('Parolni yangilab bo‘lmadi.', 'Could not update the password.', 'Не удалось обновить пароль.')))}
    finally{setSaving(false)}
  }
  const logout=async()=>{
    setSaving(true);setActionError('')
    try{await auth.logout()}
    catch(error){setActionError(authMessage(error,tr('Hisobdan chiqib bo‘lmadi.', 'Could not sign out.', 'Не удалось выйти из аккаунта.')))}
    finally{setSaving(false)}
  }
  const saveWallpaper=async(event:React.ChangeEvent<HTMLInputElement>)=>{
    const input=event.currentTarget
    const file=input.files?.[0]
    if(!file)return
    setSavingWallpaper(true);setWallpaperError('')
    try{f.setBackgroundImage(await compressBackgroundImage(file))}
    catch(error){setWallpaperError(error instanceof Error?error.message:tr('Orqa fon rasmini saqlab bo‘lmadi.', 'Could not save the background image.', 'Не удалось сохранить фоновое изображение.'))}
    finally{setSavingWallpaper(false);input.value=''}
  }
  const removeWallpaper=()=>{
    try{f.setBackgroundImage(null);setWallpaperError('')}
    catch{setWallpaperError(tr('Orqa fon rasmini olib tashlab bo‘lmadi.', 'Could not remove the background image.', 'Не удалось удалить фоновое изображение.'))}
  }
  const themes: {id:Theme;name:string;description:string;canvas:string;surface:string;accent:string;ink:string}[]=[
    {id:'brand-light',name:tr('Yorug‘', 'Light', 'Светлая'),description:tr('Ochiq va sokin ranglar', 'Bright and calm colours', 'Светлые и спокойные цвета'),canvas:'#F8FAFC',surface:'#FFFFFF',accent:'#2563EB',ink:'#0F172A'},
    {id:'brand-dark',name:tr('Qorong‘i', 'Dark', 'Тёмная'),description:tr('Ko‘zga qulay tungi ko‘rinish', 'Easy on the eyes at night', 'Комфортный вид для ночи'),canvas:'#0B1220',surface:'#111C2E',accent:'#3B82F6',ink:'#F8FAFC'},
    {id:'ocean',name:tr('Okean', 'Ocean', 'Океан'),description:tr('Sovuq feruza ranglar', 'Cool teal tones', 'Прохладные бирюзовые тона'),canvas:'#F0FAFB',surface:'#FFFFFF',accent:'#0891B2',ink:'#0F172A'},
    {id:'forest',name:tr('O‘rmon', 'Forest', 'Лес'),description:tr('Tabiiy yashil ranglar', 'Natural green tones', 'Природные зелёные тона'),canvas:'#F5FAF6',surface:'#FFFFFF',accent:'#15803D',ink:'#0F172A'},
    {id:'sunset',name:tr('Quyosh botishi', 'Sunset', 'Закат'),description:tr('Iliq to‘q sariq ranglar', 'Warm orange tones', 'Тёплые оранжевые тона'),canvas:'#FFFAF5',surface:'#FFFFFF',accent:'#EA580C',ink:'#0F172A'},
    {id:'violet',name:tr('Binafsha', 'Violet', 'Фиолетовая'),description:tr('Yumshoq binafsha ranglar', 'Soft purple tones', 'Мягкие фиолетовые тона'),canvas:'#FAF8FF',surface:'#FFFFFF',accent:'#7C3AED',ink:'#0F172A'},
    {id:'sand',name:tr('Qum', 'Sand', 'Песок'),description:tr('Iliq bej ranglar', 'Warm beige tones', 'Тёплые бежевые тона'),canvas:'#FAF7F2',surface:'#FFFDF9',accent:'#A16207',ink:'#1C1917'},
    {id:'graphite',name:tr('Grafit', 'Graphite', 'Графит'),description:tr('Neytral qora ko‘rinish', 'Neutral dark look', 'Нейтральный тёмный вид'),canvas:'#111214',surface:'#1A1C1F',accent:'#2DD4BF',ink:'#F8FAFC'},
    {id:'forest-night',name:tr('Yashil tun', 'Emerald night', 'Изумрудная ночь'),description:tr('Qorong‘i yashil ranglar', 'Deep green after dark', 'Глубокий зелёный ночью'),canvas:'#0A1410',surface:'#112119',accent:'#4ADE80',ink:'#F8FAFC'},
    {id:'plum',name:tr('Olxo‘ri', 'Plum', 'Слива'),description:tr('Qorong‘i binafsha ranglar', 'Deep purple after dark', 'Глубокий фиолетовый ночью'),canvas:'#140F1E',surface:'#1D1530',accent:'#A78BFA',ink:'#F8FAFC'},
  ]
  return <div className="page"><BackHeader title={tr('Sozlamalar', 'Settings', 'Настройки')} back={back}/>
    <section className="settings-card language-settings"><div className="settings-section-head"><div><h3>{tr('Til', 'Language', 'Язык')}</h3><p>{tr('Ilova tilini tanlang', 'Choose the app language', 'Выберите язык приложения')}</p></div></div><LanguageSwitcher variant="card"/></section>
    {auth.guestMode&&<section className="settings-card account-notice"><h3>{tr('Mahalliy mehmon rejimi', 'Local guest mode', 'Локальный гостевой режим')}</h3><p>{tr('Bu rejim faqat VS Code’dagi ishlab chiqish serverida ishlaydi. Ma’lumotlar shu brauzerda saqlanadi va Supabase akkauntingizga yuborilmaydi.', 'This mode only works on the development server. Data stays in this browser and is not sent to your Supabase account.', 'Этот режим работает только на сервере разработки. Данные остаются в этом браузере и не отправляются в ваш аккаунт Supabase.')}</p></section>}
    {!auth.guestMode&&<>
    <section className="settings-card"><h3>{tr('Profil ma’lumotlari', 'Profile details', 'Данные профиля')}</h3><form className="settings-form" onSubmit={saveProfile}><label>{tr('To‘liq ism', 'Full name', 'Полное имя')}<input required maxLength={100} value={fullName} onChange={e=>setFullName(e.target.value)}/></label><label>{tr('Foydalanuvchi nomi', 'Username', 'Имя пользователя')}<input readOnly value={auth.profile?.username??''}/></label><button className="primary compact" disabled={saving} type="submit">{saving?tr('Saqlanmoqda…', 'Saving…', 'Сохранение…'):tr('Profilni saqlash', 'Save profile', 'Сохранить профиль')}</button></form></section>
    {auth.user?.app_metadata.provider!=='google'&&<section className="settings-card"><h3>{tr('Hisob xavfsizligi', 'Account security', 'Безопасность аккаунта')}</h3><form className="settings-form" onSubmit={savePassword}><PasswordInput label={tr('Joriy parol', 'Current password', 'Текущий пароль')} autoComplete="current-password" language={lang} value={currentPassword} onChange={setCurrentPassword}/><PasswordInput label={tr('Yangi parol', 'New password', 'Новый пароль')} autoComplete="new-password" language={lang} value={newPassword} onChange={setNewPassword} placeholder={authText(lang,'passwordHint')}/><PasswordInput label={tr('Yangi parolni takrorlang', 'Confirm new password', 'Повторите новый пароль')} autoComplete="new-password" language={lang} value={confirmPassword} onChange={setConfirmPassword}/>{confirmPassword&&confirmPassword!==newPassword&&<small className="field-hint error">{tr('Parollar bir xil emas.', 'Passwords do not match.', 'Пароли не совпадают.')}</small>}{confirmPassword&&confirmPassword===newPassword&&<small className="field-hint ok"><Check size={13}/> {tr('Parollar mos keldi.', 'Passwords match.', 'Пароли совпадают.')}</small>}<button className="secondary compact" disabled={saving||!confirmPassword||confirmPassword!==newPassword} type="submit"><LockKeyhole size={16}/> {tr('Parolni yangilash', 'Update password', 'Обновить пароль')}</button></form></section>}
    </>}
    <FontPicker/>
    <section className="settings-card theme-settings"><div className="settings-section-head"><div><h3>{tr('Mavzu', 'Theme', 'Тема')}</h3><p>{tr('Ilova ko‘rinishini o‘zingizga moslang', 'Customise how the app looks', 'Настройте внешний вид приложения')}</p></div><span className="theme-current">{themes.find(theme=>theme.id===f.theme)?.name}</span></div>
      <div className="theme-grid">{themes.map(theme=><button type="button" key={theme.id} className={`theme-option ${f.theme===theme.id?'selected':''}`} aria-pressed={f.theme===theme.id} onClick={()=>f.setTheme(theme.id)}>
        <span className="theme-preview" style={{'--preview-bg':theme.canvas,'--preview-surface':theme.surface,'--preview-accent':theme.accent,'--preview-ink':theme.ink} as React.CSSProperties}><span className="preview-sidebar"/><span className="preview-main"><span className="preview-top"/><span className="preview-balance"/><span className="preview-row"><i/><i/><i/></span></span></span>
        <span className="theme-option-copy"><span><strong>{theme.name}</strong><small>{theme.description}</small></span><span className="theme-check">{f.theme===theme.id&&<Check size={14}/>}</span></span>
      </button>)}</div>
    </section>
    <section className="settings-card currency-settings">
      <div className="settings-section-head"><div><h3>{tr('Umumiy valyuta', 'Main currency', 'Основная валюта')}</h3><p>{tr('Barcha summalar shu valyutada ko‘rsatiladi. Ma’lumotlar hisobda o‘zbek so‘mida saqlanadi.', 'All amounts are shown in this currency. Data is stored in your account in Uzbek soms.', 'Все суммы отображаются в этой валюте. Данные хранятся в аккаунте в узбекских сумах.')}</p></div></div>
      <label>{tr('Ko‘rsatish valyutasi', 'Display currency', 'Валюта отображения')}<select value={f.currency} onChange={event=>{
        if(!isCurrencyCode(event.target.value)) return
        try {
          f.setCurrency(event.target.value)
          setFeedback('')
          setActionError('')
        } catch {
          setActionError(tr('Valyuta tanlovini brauzerda saqlab bo‘lmadi.', 'Could not save the currency choice in the browser.', 'Не удалось сохранить выбор валюты в браузере.'))
        }
      }}>{currencyCodes.map(code=><option key={code} value={code}>{code==='UZS'?tr('O‘zbek so‘mi (UZS)', 'Uzbek som (UZS)', 'Узбекский сум (UZS)'):code==='USD'?tr('AQSH dollari (USD)', 'US dollar (USD)', 'Доллар США (USD)'):code==='EUR'?tr('Yevro (EUR)', 'Euro (EUR)', 'Евро (EUR)'):tr('Rossiya rubli (RUB)', 'Russian rouble (RUB)', 'Российский рубль (RUB)')}</option>)}</select></label>
      <small>{f.exchangeRatesUpdatedAt?tr(`Oxirgi kurs yangilanishi: ${formatDateTime(f.exchangeRatesUpdatedAt)}`, `Rates last updated: ${formatDateTime(f.exchangeRatesUpdatedAt)}`, `Курсы обновлены: ${formatDateTime(f.exchangeRatesUpdatedAt)}`):tr('Valyuta kurslari tekshirilmoqda…', 'Checking exchange rates…', 'Проверка курсов валют…')}</small>
      {f.exchangeRateError&&<p className="error-text" role="status">{f.exchangeRateError}</p>}
    </section>
    <section className="settings-card wallpaper-settings">
      <div><h3>{tr('Orqa fon rasmi', 'Background image', 'Фоновое изображение')}</h3><p>{tr('Kompyuteringizdan rasm tanlang. Rasm faqat shu brauzerda saqlanadi.', 'Choose an image from your device. It is saved only in this browser.', 'Выберите изображение на устройстве. Оно сохраняется только в этом браузере.')}</p></div>
      {f.backgroundImage&&<img className="wallpaper-preview" src={f.backgroundImage} alt={tr('Tanlangan orqa fon rasmi', 'Selected background image', 'Выбранное фоновое изображение')}/>}
      <input ref={wallpaperInput} className="wallpaper-file-input" type="file" accept="image/*" aria-label={tr('Orqa fon rasmi fayli', 'Background image file', 'Файл фонового изображения')} onChange={saveWallpaper}/>
      <div className="wallpaper-actions">
        <button className="primary compact" type="button" disabled={savingWallpaper} onClick={()=>wallpaperInput.current?.click()}>{savingWallpaper?tr('Rasm tayyorlanmoqda…', 'Preparing image…', 'Подготовка изображения…'):f.backgroundImage?tr('Rasmni almashtirish', 'Replace image', 'Заменить изображение'):tr('Rasm tanlash', 'Choose image', 'Выбрать изображение')}</button>
        {f.backgroundImage&&<button className="secondary compact" type="button" disabled={savingWallpaper} onClick={removeWallpaper}>{tr('Rasmni olib tashlash', 'Remove image', 'Удалить изображение')}</button>}
      </div>
      {wallpaperError&&<p className="error-text" role="alert">{wallpaperError}</p>}
      <small>{tr('Rasm avtomatik ixchamlashtiriladi; eng katta fayl hajmi 15 MB.', 'The image is compressed automatically; the maximum file size is 15 MB.', 'Изображение сжимается автоматически; максимальный размер файла — 15 МБ.')}</small>
    </section>
    {(feedback||actionError)&&<p className={actionError?'settings-error':'settings-success'} role={actionError?'alert':'status'}>{actionError||feedback}</p>}
    {!auth.guestMode&&<><section className="settings-card account-notice"><h3>{tr('Ma’lumotlaringiz', 'Your data', 'Ваши данные')}</h3><p>{tr('Moliyaviy ma’lumotlar Supabase hisobingizda saqlanadi va faqat shu hisob orqali o‘qiladi. Bu brauzerdagi oldingi mahalliy yozuvlar avtomatik ravishda hisobga ko‘chirilmaydi.', 'Your financial data is stored in your Supabase account and can only be read through it. Earlier local records in this browser are not moved to your account automatically.', 'Финансовые данные хранятся в вашем аккаунте Supabase и доступны только через него. Прежние локальные записи в этом браузере не переносятся в аккаунт автоматически.')}</p></section>
    <button className="logout-button" disabled={saving} onClick={()=>void logout()}><LogOut size={17}/> {tr('Hisobdan chiqish', 'Sign out', 'Выйти')}</button></>}
  </div>
}

function TransactionModal({type,editing,onClose}:{type:'income'|'expense';editing:Transaction|null;onClose:()=>void}) {
  const f=useFinance()
  const [amount,setAmount]=useState(editing?String(editing.amount):'')
  const [walletId,setWalletId]=useState(editing?.walletId||f.wallets[0]?.id||'')
  const [category,setCategory]=useState(editing?.category|| (type==='income'?'Salary':'Food'))
  const [customCategory,setCustomCategory]=useState(editing?.customCategory||'')
  const [date,setDate]=useState(()=>toLocalInput(editing?.date))
  const [description,setDescription]=useState(editing?.description||'')
  const submit=async(e:FormEvent)=>{e.preventDefault();const value=Math.trunc(Number(amount));if(!value||value<0||!walletId)return;try{await f.saveTransaction({id:editing?.id,amount:value,type,category,walletId,date:new Date(date).toISOString(),description,customCategory:category==='Other'?customCategory:undefined});onClose()}catch(error){alert(error instanceof Error?error.message:tr('Operatsiya bajarilmadi', 'The operation failed', 'Операция не выполнена'))}}
  const categories=f.categories.filter(c=>c.type===type)
  return <ModalShell title={editing?(type==='income'?tr('Kirimni tahrirlash', 'Edit income', 'Изменить доход'):tr('Chiqimni tahrirlash', 'Edit expense', 'Изменить расход')):(type==='income'?tr('Kirim qo‘shish', 'Add income', 'Добавить доход'):tr('Chiqim qo‘shish', 'Add expense', 'Добавить расход'))} onClose={onClose}><form className="modal-form" onSubmit={submit}><label>{tr('Summa', 'Amount', 'Сумма')}<div className="amount-input"><span>UZS</span><AmountInput required value={amount} onChange={setAmount} placeholder="0"/></div></label><label>{tr('Hamyon', 'Wallet', 'Кошелёк')}<select required value={walletId} onChange={e=>setWalletId(e.target.value)}>{f.wallets.map(w=><option key={w.id} value={w.id}>{w.name} — {f.formatAmount(w.balance)}</option>)}</select></label><label>{tr('Toifa', 'Category', 'Категория')}<select value={category} onChange={e=>setCategory(e.target.value)}>{categories.map(c=><option key={c.id} value={c.name}>{formatCategory(c.name)}</option>)}</select></label>{category==='Other'&&<label>{tr('Maxsus toifa nomi', 'Custom category name', 'Название своей категории')}<input value={customCategory} onChange={e=>setCustomCategory(e.target.value)} required/></label>}<label>{tr('Sana va vaqt', 'Date and time', 'Дата и время')}<input type="datetime-local" required value={date} onChange={e=>setDate(e.target.value)}/></label><label>{tr('Izoh (ixtiyoriy)', 'Note (optional)', 'Заметка (необязательно)')}<input value={description} onChange={e=>setDescription(e.target.value)} placeholder={tr('Masalan, bozor xaridi', 'For example, groceries', 'Например, покупки на рынке')}/></label><button className="primary" type="submit">{tr('Saqlash', 'Save', 'Сохранить')}</button></form></ModalShell>
}

function WalletModal({onClose}:{onClose:()=>void}) {
  const f=useFinance(); const [name,setName]=useState(''); const [balance,setBalance]=useState('')
  const submit=async(e:FormEvent)=>{e.preventDefault();try{await f.addWallet(name,Math.trunc(Number(balance)||0));onClose()}catch(error){alert(error instanceof Error?error.message:tr('Hamyon yaratilmadi', 'Could not create the wallet', 'Не удалось создать кошелёк'))}}
  return <ModalShell title={tr('Yangi hamyon', 'New wallet', 'Новый кошелёк')} onClose={onClose}><form className="modal-form" onSubmit={submit}><label>{tr('Hamyon nomi', 'Wallet name', 'Название кошелька')}<input required value={name} onChange={e=>setName(e.target.value)} placeholder={tr('Masalan, Pul to‘lovi', 'For example, Cash', 'Например, Наличные')}/></label><label>{tr('Boshlang‘ich balans (so‘m, ixtiyoriy)', 'Starting balance (UZS, optional)', 'Начальный баланс (сум, необязательно)')}<AmountInput value={balance} onChange={setBalance} placeholder="0"/></label><button className="primary" type="submit">{tr('Hamyon yaratish', 'Create wallet', 'Создать кошелёк')}</button></form></ModalShell>
}

function TransferModal({onClose}:{onClose:()=>void}) {
  const f=useFinance(); const [source,setSource]=useState(f.wallets[0]?.id||''); const [destination,setDestination]=useState(f.wallets[1]?.id||''); const [amount,setAmount]=useState('')
  const submit=async(e:FormEvent)=>{e.preventDefault();try{const result=await f.transfer(source,destination,Math.trunc(Number(amount)));if(result==='same')alert(tr('Bir xil hamyon orasida o‘tkazish mumkin emas', 'You cannot transfer between the same wallet', 'Нельзя переводить между одним и тем же кошельком'));else if(result==='insufficient')alert(tr('Yetarli mablag‘ yo‘q', 'Insufficient funds', 'Недостаточно средств'));else if(result)alert(tr('O‘tkazish bajarilmadi', 'The transfer failed', 'Перевод не выполнен'));else onClose()}catch(error){alert(error instanceof Error?error.message:tr('O‘tkazish bajarilmadi', 'The transfer failed', 'Перевод не выполнен'))}}
  return <ModalShell title={tr('Hamyonlar orasida o‘tkazish', 'Transfer between wallets', 'Перевод между кошельками')} onClose={onClose}><form className="modal-form" onSubmit={submit}><label>{tr('Qayerdan', 'From', 'Откуда')}<select value={source} onChange={e=>setSource(e.target.value)}>{f.wallets.map(w=><option key={w.id} value={w.id}>{w.name} — {f.formatAmount(w.balance)}</option>)}</select></label><label>{tr('Qayerga', 'To', 'Куда')}<select value={destination} onChange={e=>setDestination(e.target.value)}>{f.wallets.map(w=><option key={w.id} value={w.id}>{w.name}</option>)}</select></label><label>{tr('Summa (so‘m)', 'Amount (UZS)', 'Сумма (сум)')}<AmountInput required value={amount} onChange={setAmount}/></label><button className="primary" type="submit">{tr('O‘tkazish', 'Transfer', 'Перевести')}</button></form></ModalShell>
}

function DebtModal({onClose}:{onClose:()=>void}) {
  const f=useFinance(); const [type,setType]=useState<'borrowed'|'lent'>('borrowed'); const [person,setPerson]=useState(''); const [amount,setAmount]=useState(''); const [walletId,setWalletId]=useState(f.wallets[0]?.id||''); const [date,setDate]=useState(toLocalInput().slice(0,10)); const [due,setDue]=useState(''); const [description,setDescription]=useState('')
  const submit=async(e:FormEvent)=>{e.preventDefault();const value=Math.trunc(Number(amount));if(value<=0)return;try{await f.saveDebt({person,amount:value,type,walletId,date:new Date(date).toISOString(),dueDate:due?new Date(due).toISOString():undefined,description});onClose()}catch(error){alert(error instanceof Error?error.message:tr('Qarz saqlanmadi', 'Could not save the debt', 'Не удалось сохранить долг'))}}
  return <ModalShell title={tr('Yangi qarz', 'New debt', 'Новый долг')} onClose={onClose}><form className="modal-form" onSubmit={submit}><div className="segmented"><button type="button" className={type==='borrowed'?'active':''} onClick={()=>setType('borrowed')}>{tr('Men qarzdorman', 'I owe', 'Я должен')}</button><button type="button" className={type==='lent'?'active':''} onClick={()=>setType('lent')}>{tr('Menga qarzdor', 'Owed to me', 'Мне должны')}</button></div><label>{tr('Shaxs', 'Person', 'Человек')}<input required value={person} onChange={e=>setPerson(e.target.value)} placeholder={tr('Ism yoki familiya', 'First or last name', 'Имя или фамилия')}/></label><label>{tr('Summa (so‘m)', 'Amount (UZS)', 'Сумма (сум)')}<AmountInput required value={amount} onChange={setAmount}/></label><label>{tr('Hamyon', 'Wallet', 'Кошелёк')}<select value={walletId} onChange={e=>setWalletId(e.target.value)}>{f.wallets.map(w=><option key={w.id} value={w.id}>{w.name}</option>)}</select></label><label>{tr('Sana', 'Date', 'Дата')}<input type="date" required value={date} onChange={e=>setDate(e.target.value)}/></label><label>{tr('To‘lov kuni (ixtiyoriy)', 'Due date (optional)', 'Срок оплаты (необязательно)')}<input type="date" value={due} onChange={e=>setDue(e.target.value)}/></label><label>{tr('Izoh', 'Note', 'Заметка')}<input value={description} onChange={e=>setDescription(e.target.value)}/></label><button className="primary" type="submit">{tr('Saqlash', 'Save', 'Сохранить')}</button></form></ModalShell>
}

function RecurringIncomeModal({onClose}:{onClose:()=>void}) {
  const f=useFinance(); const [name,setName]=useState(''); const [amount,setAmount]=useState(''); const [walletId,setWalletId]=useState(f.wallets[0]?.id||''); const [recurrence,setRecurrence]=useState<'daily'|'weekly'|'monthly'>('monthly'); const [next,setNext]=useState(toLocalInput().slice(0,10))
  const submit=async(e:FormEvent)=>{e.preventDefault();const value=Math.trunc(Number(amount));if(value<=0)return;try{await f.saveRecurringIncome({name,amount:value,walletId,category:'Salary',recurrence,nextDate:new Date(next).toISOString(),active:true,lastProcessed:undefined});onClose()}catch(error){alert(error instanceof Error?error.message:tr('Takrorlanuvchi kirim saqlanmadi', 'Could not save the recurring income', 'Не удалось сохранить регулярный доход'))}}
  return <ModalShell title={tr('Takrorlanuvchi kirim', 'Recurring income', 'Регулярный доход')} onClose={onClose}><form className="modal-form" onSubmit={submit}><label>{tr('Nomi', 'Name', 'Название')}<input required value={name} onChange={e=>setName(e.target.value)} placeholder={tr('Oylik maosh', 'Monthly salary', 'Ежемесячная зарплата')}/></label><label>{tr('Summa (so‘m)', 'Amount (UZS)', 'Сумма (сум)')}<AmountInput required value={amount} onChange={setAmount}/></label><label>{tr('Hamyon', 'Wallet', 'Кошелёк')}<select value={walletId} onChange={e=>setWalletId(e.target.value)}>{f.wallets.map(w=><option key={w.id} value={w.id}>{w.name}</option>)}</select></label><label>{tr('Davriylik', 'Frequency', 'Периодичность')}<select value={recurrence} onChange={e=>setRecurrence(e.target.value as any)}><option value="daily">{tr('Har kuni', 'Every day', 'Каждый день')}</option><option value="weekly">{tr('Har hafta', 'Every week', 'Каждую неделю')}</option><option value="monthly">{tr('Har oy', 'Every month', 'Каждый месяц')}</option></select></label><label>{tr('Boshlanish kuni', 'Start date', 'Дата начала')}<input type="date" required value={next} onChange={e=>setNext(e.target.value)}/></label><button className="primary" type="submit">{tr('Saqlash', 'Save', 'Сохранить')}</button></form></ModalShell>
}

function RecurringExpenseModal({onClose}:{onClose:()=>void}) {
  const f=useFinance(); const [name,setName]=useState(''); const [amount,setAmount]=useState(''); const [category,setCategory]=useState('Housing'); const [recurrence,setRecurrence]=useState<'daily'|'weekly'|'monthly'>('monthly'); const [next,setNext]=useState(toLocalInput().slice(0,10))
  const submit=async(e:FormEvent)=>{e.preventDefault();const value=Math.trunc(Number(amount));if(value<=0)return;try{await f.saveRecurringExpense({name,amount:value,category,recurrence,nextDate:new Date(next).toISOString(),active:true});onClose()}catch(error){alert(error instanceof Error?error.message:tr('Eslatma saqlanmadi', 'Could not save the reminder', 'Не удалось сохранить напоминание'))}}
  return <ModalShell title={tr('Xarajat eslatmasi', 'Expense reminder', 'Напоминание о расходе')} onClose={onClose}><form className="modal-form" onSubmit={submit}><label>{tr('Nomi', 'Name', 'Название')}<input required value={name} onChange={e=>setName(e.target.value)} placeholder={tr('Internet to‘lovi', 'Internet bill', 'Оплата интернета')}/></label><label>{tr('Summa (so‘m)', 'Amount (UZS)', 'Сумма (сум)')}<AmountInput required value={amount} onChange={setAmount}/></label><label>{tr('Toifa', 'Category', 'Категория')}<select value={category} onChange={e=>setCategory(e.target.value)}>{f.categories.filter(c=>c.type==='expense').map(c=><option key={c.id} value={c.name}>{formatCategory(c.name)}</option>)}</select></label><label>{tr('Davriylik', 'Frequency', 'Периодичность')}<select value={recurrence} onChange={e=>setRecurrence(e.target.value as any)}><option value="daily">{tr('Har kuni', 'Every day', 'Каждый день')}</option><option value="weekly">{tr('Har hafta', 'Every week', 'Каждую неделю')}</option><option value="monthly">{tr('Har oy', 'Every month', 'Каждый месяц')}</option></select></label><label>{tr('Keyingi sana', 'Next date', 'Следующая дата')}<input type="date" required value={next} onChange={e=>setNext(e.target.value)}/></label><button className="primary" type="submit">{tr('Eslatma yaratish', 'Create reminder', 'Создать напоминание')}</button></form></ModalShell>
}
