import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  Bell, LayoutDashboard, ArrowLeftRight, ChartNoAxesCombined, WalletCards, Settings,
  Plus, ArrowDownLeft, ArrowUpRight, Search, ChevronRight,
  Banknote, CreditCard, PiggyBank, X, Trash2, Pencil, Repeat2, Eye, EyeOff,
  CircleDollarSign, ReceiptText, CalendarClock, Check, LogOut, LockKeyhole,
} from 'lucide-react'
import {
  Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipContentProps,
} from 'recharts'
import { FinanceProvider, useFinance, type Theme } from './store'
import { useAuth } from './auth'
import { authErrorText, authText, t } from './i18n'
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

function Logo() {
  return <div className="logo-wrap"><img className="brand-logo" src={`${import.meta.env.BASE_URL}eHamyon_logo.jpg`} alt="eHamyon logotipi"/><span>eHamyon</span></div>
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
  const greeting = hour >= 5 && hour < 12 ? 'Xayrli tong'
    : hour >= 12 && hour < 18 ? 'Xayrli kun'
      : hour >= 18 && hour < 22 ? 'Xayrli kech' : 'Xayrli tun'
  const firstName = profile?.full_name.trim().split(/\s+/)[0] || profile?.username || user?.user_metadata.username || 'foydalanuvchi'
  return <>{greeting}, {firstName}!</>
}

function ModalShell({ title, onClose, children }: { title:string; onClose:()=>void; children:React.ReactNode }) {
  return <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
    <div className="modal">
      <div className="modal-head"><h3>{title}</h3><button className="icon-btn" onClick={onClose} aria-label="Yopish"><X size={20}/></button></div>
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
  const periodLabel = labelText.includes('–') ? `${labelText} kunlar` : `${labelText}-kun`
  return <div className="finance-tooltip" role="status">
    <p className="finance-tooltip-heading">{periodLabel}</p>
    {rows.map((item) => {
      const income = item.dataKey === 'income'
      return <div className={`finance-tooltip-row ${income ? 'income' : 'expense'}`} key={String(item.dataKey)}>
        <span><i/>{income ? 'Kirim' : 'Chiqim'}</span>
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
  const name = typeof wallet.payload?.name === 'string' ? wallet.payload.name : 'Hamyon'
  return <div className="finance-tooltip" role="status">
    <p className="finance-tooltip-heading">{name}</p>
    <div className="finance-tooltip-row balance"><span><i/>Balans</span><strong>{formatAmount(Number(wallet.value ?? 0))}</strong></div>
  </div>
}

function ExpenseCategoryTooltip({
  active,
  payload,
  formatAmount,
}: TooltipContentProps & { formatAmount: (amount: number) => string }) {
  const category = payload?.[0]
  if (!active || !category) return null
  const name = String(category.name ?? 'Toifa')
  const color = String(category.color ?? category.payload?.color ?? 'var(--accent)')
  return <div className="finance-tooltip" role="status">
    <p className="finance-tooltip-heading">{name}</p>
    <div className="finance-tooltip-row"><span><i style={{ backgroundColor: color }}/>Chiqim</span><strong>{formatAmount(Number(category.value ?? 0))}</strong></div>
  </div>
}

async function compressBackgroundImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Rasm faylini tanlang.')
  if (file.size > 15 * 1024 * 1024) throw new Error('Rasm hajmi 15 MB dan oshmasin.')
  const image = await createImageBitmap(file)
  try {
    const scale = Math.min(1, 1600 / image.width, 1600 / image.height)
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.width * scale))
    canvas.height = Math.max(1, Math.round(image.height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Rasmni tayyorlab bo‘lmadi.')
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((result) => {
        if (result) resolve(result)
        else reject(new Error('Rasmni ixchamlashtirib bo‘lmadi.'))
      }, 'image/webp', 0.82)
    })
    if (blob.size > 2 * 1024 * 1024) throw new Error('Rasmni kichikroq qilib tanlang.')
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Rasmni o‘qib bo‘lmadi.'))
      reader.onerror = () => reject(new Error('Rasmni o‘qib bo‘lmadi.'))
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
  if (auth.loading) return <div className="auth-loading" role="status"><span className="loading-spinner"/> Hisob tekshirilmoqda…</div>
  if (auth.guestMode) return <AuthenticatedApp/>
  if (!auth.configured || !auth.session) return <AuthPage configured={auth.configured}/>
  return <AuthenticatedApp/>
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
  const [notice,setNotice]=useState('')
  const submit=async(e:FormEvent)=>{
    e.preventDefault()
    setSubmitting(true)
    auth.clearError()
    setNotice('')
    try {
      if(mode==='register') {
        const requiresConfirmation=await auth.register(email,username,password)
        if(requiresConfirmation) setNotice(authText(lang,'emailConfirmation'))
      } else {
        await auth.login(username,password)
      }
    } catch { /* The auth provider exposes a safe, user-facing message. */ }
    finally { setSubmitting(false) }
  }
  return <main className="auth-screen">
    <div className="auth-brand"><Logo/></div>
    <section className="auth-panel">
      <div className="auth-heading"><span className="auth-eyebrow">{authText(lang,'tagline')}</span><h1>{configured?authText(lang,mode==='login'?'signIn':'signUp'):'Bulut sozlamalari kerak'}</h1><p>{configured?authText(lang,'secureSync'):'Supabase ulanishi mavjud bo‘lmaguncha kirish faollashtirilmaydi.'}</p></div>
      {!configured?<div className="config-notice"><strong>Supabase sozlanmagan</strong><p><code>.env.example</code> faylidan <code>.env.local</code> yarating va loyiha URL hamda publishable/anon kalitini kiriting. Maxfiy service-role kalitini frontendga qo‘ymang.</p><p>So‘ng dasturchi serverini qayta ishga tushiring.</p></div>:
        <form className="auth-form" onSubmit={submit}>
          {mode==='register'&&<label>{authText(lang,'email')}<input type="email" autoComplete="email" required maxLength={254} value={email} onChange={e=>setEmail(e.target.value)} placeholder="name@example.com"/></label>}
          <label>{authText(lang,'username')}<input autoComplete="username" required minLength={3} maxLength={30} pattern="(?:[A-Za-z0-9._]|-){3,30}" value={username} onChange={e=>setUsername(e.target.value)} placeholder="username"/></label>
          <PasswordInput label={authText(lang,'password')} autoComplete={mode==='login'?'current-password':'new-password'} language={lang} value={password} onChange={setPassword} placeholder={authText(lang,'passwordHint')}/>
          {auth.error&&<p className="auth-error" role="alert">{authErrorText(auth.error,lang)}</p>}
          {notice&&<p className="auth-notice" role="status">{notice}</p>}
          <button type="submit" className="primary auth-submit" disabled={submitting}>{submitting&&<span className="loading-spinner"/>}{submitting?authText(lang,'submitting'):authText(lang,mode==='login'?'submitLogin':'submitRegister')}</button>
          <p className="auth-switch">{authText(lang,mode==='login'?'noAccount':'hasAccount')} <button type="button" onClick={()=>{auth.clearError();setNotice('');setMode(mode==='login'?'register':'login')}}>{authText(lang,mode==='login'?'registerLink':'loginLink')}</button></p>
        </form>}
      <p className="auth-security">{authText(lang,'securityNote')}</p>
    </section>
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
      'brand-light': '#116B4B',
      'brand-dark': '#101A16',
      midnight: '#10131C',
      pure: '#F7F8F6',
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
            <button className="top-settings" onClick={() => { setPage('more'); setMorePage('settings') }}>
              <Settings size={18}/><span>Sozlamalar</span>
            </button>
            {!auth.guestMode&&<button className="top-profile" onClick={() => { setPage('more'); setMorePage('settings') }} aria-label="Hisob sozlamalari">
              <span className="avatar">{(auth.profile?.full_name||auth.profile?.username||'e').slice(0,2).toUpperCase()}</span>
              <span>{auth.profile?.full_name||auth.profile?.username||'Hisob'}</span>
            </button>}
          </div>
        </header>
        {auth.guestMode&&<div className="app-error" role="status">Mahalliy mehmon rejimi: ma’lumotlar faqat shu brauzerda saqlanadi, akkaunt bilan sinxronlanmaydi.</div>}
        {finance.currency!=='UZS'&&finance.exchangeRateError&&<div className="app-error" role="status">{finance.exchangeRateError}</div>}
        {finance.loading&&<div className="loading-strip" role="status"><span className="loading-spinner"/> Hisob ma’lumotlari yangilanmoqda…</div>}
        {finance.error&&<div className="app-error" role="alert"><span>{finance.error}</span><button onClick={()=>void finance.refresh()}>Qayta urinish</button><button className="error-dismiss" aria-label="Yopish" onClick={finance.clearError}>×</button></div>}
        {page === 'home' && <Dashboard openModal={openAdd} openTransactions={() => setPage('transactions')} />}
        {page === 'transactions' && <TransactionsPage onEdit={(item) => { setEditing(item); setModal(item.type) }} />}
        {page === 'statistics' && <StatisticsPage />}
        {page === 'budgets' && <BudgetsPage />}
        {page === 'more' && <MorePage morePage={morePage} setMorePage={setMorePage} openModal={setModal} />}
      </main>

      <nav className="bottom-nav" aria-label="Asosiy menyu">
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

function Dashboard({ openModal, openTransactions }: { openModal:(m:Modal)=>void; openTransactions:()=>void }) {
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
    <div className="greeting"><div><p><PersonalGreeting/></p><h1>Boshqaruv paneli</h1></div></div>
    <section className="balance-card">
      <div className="balance-top"><span>Umumiy balans</span><button className="icon-btn light" aria-label={balanceVisible?'Balansni yashirish':'Balansni ko‘rsatish'} aria-pressed={balanceVisible} onClick={() => setBalanceVisible((visible) => !visible)}>{balanceVisible?<Eye size={18}/>:<EyeOff size={18}/>}</button></div>
      <h2>{balanceVisible?f.formatAmount(balance):'••••••••'}</h2>
      <div className="balance-summary">
        <div><span className="summary-icon income"><ArrowDownLeft size={18}/></span><div><small>Kirim</small><strong>{balanceVisible?f.formatAmount(stats.income):'••••••'}</strong></div></div>
        <div><span className="summary-icon expense"><ArrowUpRight size={18}/></span><div><small>Chiqim</small><strong>{balanceVisible?f.formatAmount(stats.expense):'••••••'}</strong></div></div>
      </div>
    </section>

    <section className="quick-section">
      <div className="section-head"><h3>Tezkor amallar</h3></div>
      <div className="quick-actions">
        <button className="quick-income" onClick={() => openModal('income')}><span className="quick-icon green"><Plus size={20}/></span><span>Kirim qo‘shish</span></button>
        <button className="quick-expense" onClick={() => openModal('expense')}><span className="quick-icon red"><ArrowUpRight size={20}/></span><span>Chiqim qo‘shish</span></button>
        <button className="quick-transfer" onClick={() => openModal('transfer')}><span className="quick-icon blue"><ArrowLeftRight size={20}/></span><span>Pul o‘tkazish</span></button>
      </div>
    </section>

    <section className="chart-card dashboard-trend">
      <div className="chart-heading"><div><h3>Oylik tahlil</h3><p>{formatMonth(month)}</p></div><div className="chart-controls"><span className="chart-legend income-legend">Kirim</span><span className="chart-legend expense-legend">Chiqim</span></div></div>
      <div className="monthly-totals"><div><span>Jami kirim</span><strong className="income-text">{f.formatAmount(stats.income)}</strong></div><div><span>Jami chiqim</span><strong className="expense-text">{f.formatAmount(stats.expense)}</strong></div></div>
      <ResponsiveContainer width="100%" height={220}><LineChart data={chartRows} margin={{top:12,right:8,left:0,bottom:0}}><CartesianGrid strokeDasharray="3 3" vertical={false}/><XAxis dataKey="name" tickLine={false}/><YAxis tickFormatter={value=>formatCompactMoney(Number(value),f.currency,f.exchangeRates)} width={72} tickLine={false}/><Tooltip content={(props)=><FinanceChartTooltip {...props} formatAmount={f.formatAmount}/>} cursor={{stroke:'var(--muted)',strokeDasharray:'4 4',strokeWidth:1}} offset={12} reverseDirection={{y:true}} isAnimationActive={false}/><Line name="Kirim" dataKey="income" type="monotone" stroke="var(--chart-income)" strokeWidth={2.5} dot={false} activeDot={{r:4}}/><Line name="Chiqim" dataKey="expense" type="monotone" stroke="var(--chart-expense)" strokeWidth={2.5} dot={false} activeDot={{r:4}}/></LineChart></ResponsiveContainer>
      {!monthTransactions.length&&<p className="chart-empty">Bu oyda operatsiya yo‘q. Ma’lumot qo‘shilgach, tahlil shu yerda ko‘rinadi.</p>}
    </section>

    <section>
      <div className="section-head"><h3>Hamyonlar</h3><button onClick={() => openModal('wallet')}>Hammasi <ChevronRight size={16}/></button></div>
      <div className="wallet-grid">
        {f.wallets.map(w => <article className="wallet-card" key={w.id}>
          <div className="wallet-icon" style={{background: w.color+'18', color:w.color}}>{walletIcon(w.icon)}</div>
          <div><span>{w.name}</span><strong>{f.formatAmount(w.balance)}</strong></div>
        </article>)}
      </div>
    </section>

    <section>
      <div className="section-head"><h3>Oylik byudjet</h3><span>{progress.toFixed(0)}%</span></div>
      <div className="budget-card">
        <div className="budget-row"><strong>{f.formatAmount(stats.expense)}</strong><span>{budget ? ` / ${f.formatAmount(budget.amount)}` : ' Byudjet belgilanmagan'}</span></div>
        <div className="progress"><div style={{width:`${progress}%`}} /></div>
        <small>{budget ? `${f.formatAmount(Math.max(budget.amount - stats.expense,0))} qoldi` : 'Byudjetlar bo‘limida belgilang'}</small>
      </div>
    </section>

    <section>
      <div className="section-head"><h3>Oxirgi operatsiyalar</h3><button onClick={openTransactions}>Hammasi <ChevronRight size={16}/></button></div>
      <div className="transaction-list">
        {f.transactions.slice(0,5).map(item => <TransactionRow key={item.id} item={item} />)}
        {!f.transactions.length && <div className="empty">Hozircha operatsiyalar yo‘q</div>}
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
    {(onEdit || onDelete) && <div className="row-actions"><button className="icon-btn" onClick={() => onEdit?.(item)} aria-label="Tahrirlash"><Pencil size={16}/></button><button className="icon-btn danger" onClick={() => onDelete?.(item)} aria-label="O‘chirish"><Trash2 size={16}/></button></div>}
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
    <div className="page-title"><div><p>Moliyaviy tarix</p><h1>Operatsiyalar</h1></div></div>
    <div className="toolbar">
      <label className="search"><Search size={18}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Qidirish"/></label>
      <select value={type} onChange={e=>setType(e.target.value)}><option value="all">Hammasi</option><option value="income">Kirim</option><option value="expense">Chiqim</option></select>
      <select value={wallet} onChange={e=>setWallet(e.target.value)}><option value="all">Barcha hamyonlar</option>{f.wallets.map(w=><option key={w.id} value={w.id}>{w.name}</option>)}</select>
      <select value={category} onChange={e=>setCategory(e.target.value)}><option value="all">Barcha toifalar</option>{f.categories.map(c=><option key={c.id} value={c.name}>{formatCategory(c.name)}</option>)}</select>
    </div>
    <div className="transaction-list wide">
      {filtered.map(item => <TransactionRow key={item.id} item={item} onEdit={onEdit} onDelete={(item)=>void f.deleteTransaction(item.id).catch(error=>alert(error instanceof Error?error.message:'Tranzaksiya o‘chirilmadi'))} />)}
      {!filtered.length && <div className="empty">Operatsiyalar topilmadi</div>}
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
    <div className="page-title"><div><p>Moliyaviy tahlil</p><h1>Tahlil</h1></div><label className="month-picker"><span>Oy</span><input aria-label="Tanlangan oy" type="month" value={selectedMonth} onChange={e=>setSelectedMonth(e.target.value)}/></label></div>
    <div className="stats-grid">
      <article className="stat-card"><span>Oylik kirim</span><strong className="green-text">{f.formatAmount(totals.income)}</strong></article>
      <article className="stat-card"><span>Oylik chiqim</span><strong className="red-text">{f.formatAmount(totals.expense)}</strong></article>
      <article className="stat-card"><span>Daromad farqi</span><strong className={net<0?'red-text':'green-text'}>{f.formatAmount(net)}</strong></article>
    </div>
    <div className="chart-grid">
      <article className="chart-card monthly-chart">
        <div className="chart-heading"><div><h3>Kirim va chiqim</h3><p>{formatMonth(selectedMonth)}</p></div><div className="chart-controls"><span className="chart-legend income-legend">Kirim</span><span className="chart-legend expense-legend">Chiqim</span><div className="chart-toggle"><button className={grouping==='day'?'active':''} onClick={()=>setGrouping('day')}>Kun</button><button className={grouping==='week'?'active':''} onClick={()=>setGrouping('week')}>Hafta</button></div></div></div>
        <div className="monthly-totals"><div><span>Kirim jami</span><strong className="income-text">{f.formatAmount(totals.income)}</strong></div><div><span>Chiqim jami</span><strong className="expense-text">{f.formatAmount(totals.expense)}</strong></div></div>
        <ResponsiveContainer width="100%" height={260}><LineChart data={chartRows} margin={{top:8,right:8,left:0,bottom:0}}><CartesianGrid strokeDasharray="3 3" vertical={false}/><XAxis dataKey="name" interval={grouping==='day'?3:0} tickLine={false}/><YAxis tickFormatter={value=>formatCompactMoney(Number(value),f.currency,f.exchangeRates)} width={72} tickLine={false}/><Tooltip content={(props)=><FinanceChartTooltip {...props} formatAmount={f.formatAmount}/>} cursor={{stroke:'var(--muted)',strokeDasharray:'4 4',strokeWidth:1}} offset={12} reverseDirection={{y:true}} isAnimationActive={false}/><Line name="Kirim" dataKey="income" type="monotone" stroke="var(--chart-income)" strokeWidth={2.5} dot={false} activeDot={{r:4}}/><Line name="Chiqim" dataKey="expense" type="monotone" stroke="var(--chart-expense)" strokeWidth={2.5} dot={false} activeDot={{r:4}}/></LineChart></ResponsiveContainer>
        {!monthTransactions.length&&<p className="chart-empty">Bu oyda kirim yoki chiqim qayd etilmagan.</p>}
      </article>
      <article className="chart-card category-card">
        <div className="category-card-heading">
          <div><h3>Chiqimlar toifalar bo‘yicha</h3><p>{formatMonth(selectedMonth)}</p></div>
          <div className="category-total"><span>Jami chiqim</span><strong>{f.formatAmount(categoryTotal)}</strong></div>
        </div>
        <div className={`category-breakdown${categoryData.length ? '' : ' is-empty'}`}>
          <div className={`category-chart-area${categoryData.length ? '' : ' is-empty'}`}>
            {categoryData.length
              ? <ResponsiveContainer width="100%" height={180}><PieChart><Pie data={categoryData} dataKey="value" nameKey="name" innerRadius={53} outerRadius={77} paddingAngle={3} stroke="var(--surface)" strokeWidth={2}>{categoryData.map(category=><Cell key={category.name} fill={category.color}/>)}</Pie><Tooltip content={props=><ExpenseCategoryTooltip {...props} formatAmount={f.formatAmount}/>} isAnimationActive={false}/></PieChart></ResponsiveContainer>
              : <div className="category-empty-ring"/>}
            <div className="category-donut-center"><strong>{formatCompactMoney(categoryTotal,f.currency,f.exchangeRates)}</strong><span>{categoryData.length?'Jami chiqim':'Hozircha yo‘q'}</span></div>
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
              : <p className="category-empty-message" role="status">Tanlangan oyda chiqim qayd etilmagan.</p>}
          </div>
        </div>
      </article>
      <article className="chart-card full wallet-balance-chart"><h3>Hamyonlar bo‘yicha balans</h3><ResponsiveContainer width="100%" height={240}><BarChart data={f.wallets.map(w=>({name:w.name,balance:w.balance,color:w.color}))} margin={{top:12,right:12,left:0,bottom:4}}><CartesianGrid strokeDasharray="3 3" vertical={false}/><XAxis dataKey="name" tickLine={false}/><YAxis tickFormatter={value=>formatCompactMoney(Number(value),f.currency,f.exchangeRates)} width={72} tickLine={false}/><Tooltip content={(props)=><WalletBalanceTooltip {...props} formatAmount={f.formatAmount}/>} cursor={{fill:'var(--accent-soft)',opacity:.45}} offset={12} isAnimationActive={false}/><Bar dataKey="balance" name="Balans" radius={[8,8,0,0]} maxBarSize={64}>{f.wallets.map(wallet=><Cell key={wallet.id} fill={wallet.color}/>)}</Bar></BarChart></ResponsiveContainer></article>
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
  const submit=(e:FormEvent)=>{e.preventDefault();const value=Number(amount);if(value>0) void f.saveBudget(month,value).catch(error=>alert(error instanceof Error?error.message:'Budjet saqlanmadi'))}
  return <div className="page"><div className="page-title"><div><p>{formatMonth(monthKey())}</p><h1>Byudjetlar</h1></div></div>
    <div className="budget-layout">
      <section className="budget-main">
        <div className="budget-ring" style={{'--progress':`${Math.min(pct,100)*3.6}deg`} as React.CSSProperties}><div><strong>{pct.toFixed(0)}%</strong><span>sarflandi</span></div></div>
        <div className="budget-numbers"><div><span>Byudjet</span><strong>{f.formatAmount(budget)}</strong></div><div><span>Sarflandi</span><strong className="red-text">{f.formatAmount(spent)}</strong></div><div><span>Qoldiq</span><strong className="green-text">{f.formatAmount(Math.max(budget-spent,0))}</strong></div></div>
      </section>
      <form className="card-form" onSubmit={submit}><h3>Oylik byudjet</h3><label>Byudjet summasi (so‘m)<input type="number" min="0" step="1" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="0"/></label><button className="primary" type="submit">Saqlash</button></form>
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
    {key:'wallets',icon:WalletCards,title:'Hamyonlar',sub:`${f.wallets.length} ta hamyon`},
    {key:'debts',icon:ReceiptText,title:'Qarzlar',sub:'Qarz va qarzdorliklar'},
    {key:'recurring',icon:Repeat2,title:'Takrorlanuvchi to‘lovlar',sub:'Daromad va eslatmalar'},
    {key:'converter',icon:CircleDollarSign,title:'Valyuta ayirboshlash',sub:'Ma’lumot uchun'},
  ]
  return <div className="page"><div className="page-title"><div><p>Qo‘shimcha imkoniyatlar</p><h1>Yana</h1></div></div>
    <div className="menu-list">{items.map(item=>{const Icon=item.icon;return <button key={item.key} onClick={()=>setMorePage(item.key)}><span className="menu-icon"><Icon size={20}/></span><div><strong>{item.title}</strong><small>{item.sub}</small></div><ChevronRight size={18}/></button>})}</div>
    <h3 className="list-label">Xabarnomalar</h3>
    <div className="notifications"><button onClick={()=>void f.markNotificationsRead().catch(error=>alert(error instanceof Error?error.message:'Bildirishnomalar yangilanmadi'))}><Bell size={19}/><div><strong>Barcha bildirishnomalar</strong><small>{f.notifications.filter(n=>!n.read).length} ta o‘qilmagan</small></div></button></div>
    <button className="settings-link" onClick={()=>setMorePage('settings')}><Settings size={19}/><span>Sozlamalar</span><ChevronRight size={18}/></button>
  </div>
}

function BackHeader({title,back}:{title:string;back:()=>void}){return <div className="back-head"><button className="icon-btn" aria-label="Orqaga" onClick={back}><ChevronRight size={20}/></button><h1>{title}</h1></div>}

function WalletsPage({back,openModal}:{back:()=>void;openModal:(m:Modal)=>void}) {
  const f=useFinance(); const [renaming,setRenaming]=useState<string|null>(null); const [name,setName]=useState('')
  return <div className="page"><BackHeader title="Hamyonlar" back={back}/><button className="primary compact" onClick={()=>openModal('wallet')}><Plus size={18}/> Hamyon qo‘shish</button>
    <div className="wallet-manager">{f.wallets.map(w=><article key={w.id}><div className="wallet-icon" style={{background:w.color+'18',color:w.color}}>{w.icon==='bank'?<CreditCard/>:w.icon==='savings'?<PiggyBank/>:<Banknote/>}</div>{renaming===w.id?<form onSubmit={e=>{e.preventDefault();void f.updateWallet(w.id,name).then(()=>setRenaming(null)).catch(error=>alert(error instanceof Error?error.message:'Hamyon yangilanmadi'))}}><input autoFocus value={name} onChange={e=>setName(e.target.value)}/><button type="submit"><Check size={16}/></button></form>:<div className="wallet-manager-main"><strong>{w.name}</strong><span>{f.formatAmount(w.balance)}</span></div>}<div className="row-actions"><button className="icon-btn" onClick={()=>{setRenaming(w.id);setName(w.name)}}><Pencil size={16}/></button><button className="icon-btn danger" onClick={()=>{if(confirm('Hamyon o‘chirilsinmi?'))void f.deleteWallet(w.id).catch(error=>alert(error instanceof Error?error.message:'Hamyon o‘chirilmadi'))}}><Trash2 size={16}/></button></div></article>)}</div>
  </div>
}

function DebtsPage({back,openModal}:{back:()=>void;openModal:(m:Modal)=>void}) {
  const f=useFinance(); const [tab,setTab]=useState<'borrowed'|'lent'>('borrowed'); const [repay,setRepay]=useState<{id:string;amount:string}|null>(null)
  const list=f.debts.filter(d=>d.type===tab)
  const submit=async(e:FormEvent)=>{e.preventDefault();if(!repay)return;const value=Math.trunc(Number(repay.amount));const debt=f.debts.find(d=>d.id===repay.id);if(!debt||value<=0||value>debt.remaining){alert('Noto‘g‘ri summa');return}try{const result=await f.repayDebt(repay.id,value);if(result==='insufficient'){alert('Hamyonda mablag‘ yetarli emas.');return}setRepay(null)}catch(error){alert(error instanceof Error?error.message:'To‘lov saqlanmadi')}}
  return <div className="page"><BackHeader title="Qarzlar" back={back}/><div className="tabs"><button className={tab==='borrowed'?'active':''} onClick={()=>setTab('borrowed')}>Men qarzdorman</button><button className={tab==='lent'?'active':''} onClick={()=>setTab('lent')}>Menga qarzdor</button></div>
    <button className="primary compact" onClick={()=>openModal('debt')}><Plus size={18}/> Qarz qo‘shish</button>
    <div className="debt-list">{list.map(d=><article key={d.id}><div className={`debt-mark ${d.type}`}>{d.type==='borrowed'?<ArrowUpRight/>:<ArrowDownLeft/>}</div><div className="debt-main"><strong>{d.person}</strong><span>{d.description||formatDate(d.date)}</span><small>Jami {f.formatAmount(d.amount)}</small></div><div className="debt-balance"><strong>{f.formatAmount(d.remaining)}</strong><span className={d.status==='completed'?'completed':''}>{d.status==='completed'?'To‘langan':'Faol'}</span></div><div className="row-actions">{d.status==='active'&&<button className="icon-btn" onClick={()=>setRepay({id:d.id,amount:String(d.remaining)})} title="To‘lov"><Check size={16}/></button>}<button className="icon-btn danger" onClick={()=>{if(confirm('Qarz o‘chirilsinmi?'))void f.deleteDebt(d.id).catch(error=>alert(error instanceof Error?error.message:'Qarz o‘chirilmadi'))}}><Trash2 size={16}/></button></div></article>)}{!list.length&&<div className="empty">Bu bo‘limda qarz yo‘q</div>}</div>
    {repay&&<ModalShell title="Qarz bo‘yicha to‘lov" onClose={()=>setRepay(null)}><form className="modal-form" onSubmit={submit}><label>To‘lov summasi (so‘m)<input type="number" min="1" value={repay.amount} onChange={e=>setRepay({...repay,amount:e.target.value})}/></label><button className="primary" type="submit">To‘lovni saqlash</button></form></ModalShell>}
  </div>
}

function RecurringPage({back,openModal}:{back:()=>void;openModal:(m:Modal)=>void}) {
  const f=useFinance()
  return <div className="page"><BackHeader title="Takrorlanuvchi" back={back}/><div className="recurring-actions"><button className="primary compact" onClick={()=>openModal('recurringIncome')}><Plus size={18}/> Kirim</button><button className="secondary compact" onClick={()=>openModal('recurringExpense')}><Plus size={18}/> Xarajat eslatmasi</button></div>
    <h3 className="list-label">Takrorlanuvchi kirimlar</h3><div className="recurring-list">{f.recurringIncomes.map(r=><article key={r.id}><span className="menu-icon"><Repeat2 size={18}/></span><div><strong>{r.name}</strong><small>{formatRecurrence(r.recurrence)} · {f.formatAmount(r.amount)}</small></div><button className="icon-btn danger" onClick={()=>void f.deleteRecurring('income',r.id).catch(error=>alert(error instanceof Error?error.message:'Kirim o‘chirilmadi'))}><Trash2 size={16}/></button></article>)}{!f.recurringIncomes.length&&<div className="empty">Takrorlanuvchi kirim yo‘q</div>}</div>
    <h3 className="list-label">Xarajat eslatmalari</h3><div className="recurring-list">{f.recurringExpenses.map(r=><article key={r.id}><span className="menu-icon amber"><CalendarClock size={18}/></span><div><strong>{r.name}</strong><small>{formatRecurrence(r.recurrence)} · {f.formatAmount(r.amount)} · {formatDate(r.nextDate)}</small></div><button className="icon-btn danger" onClick={()=>void f.deleteRecurring('expense',r.id).catch(error=>alert(error instanceof Error?error.message:'Eslatma o‘chirilmadi'))}><Trash2 size={16}/></button></article>)}{!f.recurringExpenses.length&&<div className="empty">Eslatma yo‘q</div>}</div>
  </div>
}

function ConverterPage({back}:{back:()=>void}) {
  const f=useFinance()
  const [amount,setAmount]=useState('1000000'); const [from,setFrom]=useState<CurrencyCode>('UZS'); const [to,setTo]=useState<CurrencyCode>('USD')
  const converted=convertCurrency(Number(amount),from,to,f.exchangeRates)
  const result=converted===null?'—':new Intl.NumberFormat('uz-UZ',{minimumFractionDigits:to==='UZS'?0:2,maximumFractionDigits:to==='UZS'?0:2}).format(converted)
  return <div className="page"><BackHeader title="Valyuta ayirboshlash" back={back}/><div className="converter-card"><div className="convert-input"><span>Summa</span><input type="number" value={amount} onChange={e=>setAmount(e.target.value)}/><select value={from} onChange={e=>{if(isCurrencyCode(e.target.value))setFrom(e.target.value)}}>{currencyCodes.map(c=><option key={c}>{c}</option>)}</select></div><div className="convert-divider"><ArrowLeftRight size={19}/></div><div className="convert-input"><span>Natija</span><strong>{result} {to}</strong><select value={to} onChange={e=>{if(isCurrencyCode(e.target.value))setTo(e.target.value)}}>{currencyCodes.map(c=><option key={c}>{c}</option>)}</select></div>{f.exchangeRateError&&<p className="error-text" role="status">{f.exchangeRateError}</p>}<small className="rate-note">Kurs ma’lumot uchun beriladi. Oxirgi yangilanish: {f.exchangeRatesUpdatedAt?formatDateTime(f.exchangeRatesUpdatedAt):'—'}</small></div></div>
}

function SettingsPage({back}:{back:()=>void}) {
  const f=useFinance()
  const auth=useAuth()
  const lang=f.language
  const [fullName,setFullName]=useState(auth.profile?.full_name??'')
  const [currentPassword,setCurrentPassword]=useState('')
  const [newPassword,setNewPassword]=useState('')
  const [feedback,setFeedback]=useState('')
  const [actionError,setActionError]=useState('')
  const [saving,setSaving]=useState(false)
  const wallpaperInput=useRef<HTMLInputElement>(null)
  const [wallpaperError,setWallpaperError]=useState('')
  const [savingWallpaper,setSavingWallpaper]=useState(false)
  useEffect(()=>setFullName(auth.profile?.full_name??''),[auth.profile?.full_name])
  const saveProfile=async(e:FormEvent)=>{
    e.preventDefault();setSaving(true);setFeedback('');setActionError('')
    try{await auth.updateProfile(fullName);setFeedback('Profil saqlandi.')}
    catch(error){setActionError(error instanceof Error?error.message:'Profil saqlanmadi.')}
    finally{setSaving(false)}
  }
  const savePassword=async(e:FormEvent)=>{
    e.preventDefault();setSaving(true);setFeedback('');setActionError('')
    try{await auth.changePassword(currentPassword,newPassword);setCurrentPassword('');setNewPassword('');setFeedback('Parol muvaffaqiyatli yangilandi.')}
    catch(error){setActionError(error instanceof Error?error.message:'Parolni yangilab bo‘lmadi.')}
    finally{setSaving(false)}
  }
  const logout=async()=>{
    setSaving(true);setActionError('')
    try{await auth.logout()}
    catch(error){setActionError(error instanceof Error?error.message:'Hisobdan chiqib bo‘lmadi.')}
    finally{setSaving(false)}
  }
  const saveWallpaper=async(event:React.ChangeEvent<HTMLInputElement>)=>{
    const input=event.currentTarget
    const file=input.files?.[0]
    if(!file)return
    setSavingWallpaper(true);setWallpaperError('')
    try{f.setBackgroundImage(await compressBackgroundImage(file))}
    catch(error){setWallpaperError(error instanceof Error?error.message:'Orqa fon rasmini saqlab bo‘lmadi.')}
    finally{setSavingWallpaper(false);input.value=''}
  }
  const removeWallpaper=()=>{
    try{f.setBackgroundImage(null);setWallpaperError('')}
    catch{setWallpaperError('Orqa fon rasmini olib tashlab bo‘lmadi.')}
  }
  const themes: {id:Theme;name:string;description:string;canvas:string;surface:string;accent:string;ink:string}[]=[
    {id:'brand-light',name:'Yorug‘',description:'Ochiq va sokin ranglar',canvas:'#F8FAFC',surface:'#FFFFFF',accent:'#2563EB',ink:'#0F172A'},
    {id:'brand-dark',name:'Qorong‘i',description:'Ko‘zga qulay tungi ko‘rinish',canvas:'#0B1220',surface:'#111C2E',accent:'#3B82F6',ink:'#F8FAFC'},
  ]
  return <div className="page"><BackHeader title="Sozlamalar" back={back}/>
    {auth.guestMode&&<section className="settings-card account-notice"><h3>Mahalliy mehmon rejimi</h3><p>Bu rejim faqat VS Code’dagi ishlab chiqish serverida ishlaydi. Ma’lumotlar shu brauzerda saqlanadi va Supabase akkauntingizga yuborilmaydi.</p></section>}
    {!auth.guestMode&&<>
    <section className="settings-card"><h3>Profil ma’lumotlari</h3><form className="settings-form" onSubmit={saveProfile}><label>To‘liq ism<input required maxLength={100} value={fullName} onChange={e=>setFullName(e.target.value)}/></label><label>Foydalanuvchi nomi<input readOnly value={auth.profile?.username??''}/></label><button className="primary compact" disabled={saving} type="submit">{saving?'Saqlanmoqda…':'Profilni saqlash'}</button></form></section>
    <section className="settings-card"><h3>Hisob xavfsizligi</h3><form className="settings-form" onSubmit={savePassword}><PasswordInput label="Joriy parol" autoComplete="current-password" language={lang} value={currentPassword} onChange={setCurrentPassword}/><PasswordInput label="Yangi parol" autoComplete="new-password" language={lang} value={newPassword} onChange={setNewPassword} placeholder={authText(lang,'passwordHint')}/><button className="secondary compact" disabled={saving} type="submit"><LockKeyhole size={16}/> Parolni yangilash</button></form></section>
    </>}
    <section className="settings-card theme-settings"><div className="settings-section-head"><div><h3>Mavzu</h3><p>Ilova ko‘rinishini o‘zingizga moslang</p></div><span className="theme-current">{themes.find(theme=>theme.id===f.theme)?.name}</span></div>
      <div className="theme-grid">{themes.map(theme=><button type="button" key={theme.id} className={`theme-option ${f.theme===theme.id?'selected':''}`} aria-pressed={f.theme===theme.id} onClick={()=>f.setTheme(theme.id)}>
        <span className="theme-preview" style={{'--preview-bg':theme.canvas,'--preview-surface':theme.surface,'--preview-accent':theme.accent,'--preview-ink':theme.ink} as React.CSSProperties}><span className="preview-sidebar"/><span className="preview-main"><span className="preview-top"/><span className="preview-balance"/><span className="preview-row"><i/><i/><i/></span></span></span>
        <span className="theme-option-copy"><span><strong>{theme.name}</strong><small>{theme.description}</small></span><span className="theme-check">{f.theme===theme.id&&<Check size={14}/>}</span></span>
      </button>)}</div>
    </section>
    <section className="settings-card currency-settings">
      <div className="settings-section-head"><div><h3>Umumiy valyuta</h3><p>Barcha summalar shu valyutada ko‘rsatiladi. Ma’lumotlar hisobda o‘zbek so‘mida saqlanadi.</p></div></div>
      <label>Ko‘rsatish valyutasi<select value={f.currency} onChange={event=>{
        if(!isCurrencyCode(event.target.value)) return
        try {
          f.setCurrency(event.target.value)
          setFeedback('')
          setActionError('')
        } catch {
          setActionError('Valyuta tanlovini brauzerda saqlab bo‘lmadi.')
        }
      }}>{currencyCodes.map(code=><option key={code} value={code}>{code==='UZS'?'O‘zbek so‘mi (UZS)':code==='USD'?'AQSH dollari (USD)':code==='EUR'?'Yevro (EUR)':'Rossiya rubli (RUB)'}</option>)}</select></label>
      <small>{f.exchangeRatesUpdatedAt?`Oxirgi kurs yangilanishi: ${formatDateTime(f.exchangeRatesUpdatedAt)}`:'Valyuta kurslari tekshirilmoqda…'}</small>
      {f.exchangeRateError&&<p className="error-text" role="status">{f.exchangeRateError}</p>}
    </section>
    <section className="settings-card wallpaper-settings">
      <div><h3>Orqa fon rasmi</h3><p>Kompyuteringizdan rasm tanlang. Rasm faqat shu brauzerda saqlanadi.</p></div>
      {f.backgroundImage&&<img className="wallpaper-preview" src={f.backgroundImage} alt="Tanlangan orqa fon rasmi"/>}
      <input ref={wallpaperInput} className="wallpaper-file-input" type="file" accept="image/*" aria-label="Orqa fon rasmi fayli" onChange={saveWallpaper}/>
      <div className="wallpaper-actions">
        <button className="primary compact" type="button" disabled={savingWallpaper} onClick={()=>wallpaperInput.current?.click()}>{savingWallpaper?'Rasm tayyorlanmoqda…':f.backgroundImage?'Rasmni almashtirish':'Rasm tanlash'}</button>
        {f.backgroundImage&&<button className="secondary compact" type="button" disabled={savingWallpaper} onClick={removeWallpaper}>Rasmni olib tashlash</button>}
      </div>
      {wallpaperError&&<p className="error-text" role="alert">{wallpaperError}</p>}
      <small>Rasm avtomatik ixchamlashtiriladi; eng katta fayl hajmi 15 MB.</small>
    </section>
    {(feedback||actionError)&&<p className={actionError?'settings-error':'settings-success'} role={actionError?'alert':'status'}>{actionError||feedback}</p>}
    {!auth.guestMode&&<><section className="settings-card account-notice"><h3>Ma’lumotlaringiz</h3><p>Moliyaviy ma’lumotlar Supabase hisobingizda saqlanadi va faqat shu hisob orqali o‘qiladi. Bu brauzerdagi oldingi mahalliy yozuvlar avtomatik ravishda hisobga ko‘chirilmaydi.</p></section>
    <button className="logout-button" disabled={saving} onClick={()=>void logout()}><LogOut size={17}/> Hisobdan chiqish</button></>}
  </div>
}

function TransactionModal({type,editing,onClose}:{type:'income'|'expense';editing:Transaction|null;onClose:()=>void}) {
  const f=useFinance()
  const [amount,setAmount]=useState(editing?String(editing.amount):'')
  const [walletId,setWalletId]=useState(editing?.walletId||f.wallets[0]?.id||'')
  const [category,setCategory]=useState(editing?.category|| (type==='income'?'Salary':'Food'))
  const [customCategory,setCustomCategory]=useState(editing?.customCategory||'')
  const [date,setDate]=useState(editing?.date?editing.date.slice(0,16):new Date().toISOString().slice(0,16))
  const [description,setDescription]=useState(editing?.description||'')
  const submit=async(e:FormEvent)=>{e.preventDefault();const value=Math.trunc(Number(amount));if(!value||value<0||!walletId)return;try{await f.saveTransaction({id:editing?.id,amount:value,type,category,walletId,date:new Date(date).toISOString(),description,customCategory:category==='Other'?customCategory:undefined});onClose()}catch(error){alert(error instanceof Error?error.message:'Operatsiya bajarilmadi')}}
  const categories=f.categories.filter(c=>c.type===type)
  return <ModalShell title={editing?(type==='income'?'Kirimni tahrirlash':'Chiqimni tahrirlash'):(type==='income'?'Kirim qo‘shish':'Chiqim qo‘shish')} onClose={onClose}><form className="modal-form" onSubmit={submit}><label>Summa<div className="amount-input"><span>UZS</span><input type="number" min="1" step="1" required value={amount} onChange={e=>setAmount(e.target.value)} placeholder="0"/></div></label><label>Hamyon<select required value={walletId} onChange={e=>setWalletId(e.target.value)}>{f.wallets.map(w=><option key={w.id} value={w.id}>{w.name} — {f.formatAmount(w.balance)}</option>)}</select></label><label>Toifa<select value={category} onChange={e=>setCategory(e.target.value)}>{categories.map(c=><option key={c.id} value={c.name}>{formatCategory(c.name)}</option>)}</select></label>{category==='Other'&&<label>Maxsus toifa nomi<input value={customCategory} onChange={e=>setCustomCategory(e.target.value)} required/></label>}<label>Sana va vaqt<input type="datetime-local" required value={date} onChange={e=>setDate(e.target.value)}/></label><label>Izoh (ixtiyoriy)<input value={description} onChange={e=>setDescription(e.target.value)} placeholder="Masalan, bozor xaridi"/></label><button className="primary" type="submit">Saqlash</button></form></ModalShell>
}

function WalletModal({onClose}:{onClose:()=>void}) {
  const f=useFinance(); const [name,setName]=useState(''); const [balance,setBalance]=useState('')
  const submit=async(e:FormEvent)=>{e.preventDefault();try{await f.addWallet(name,Math.trunc(Number(balance)||0));onClose()}catch(error){alert(error instanceof Error?error.message:'Hamyon yaratilmadi')}}
  return <ModalShell title="Yangi hamyon" onClose={onClose}><form className="modal-form" onSubmit={submit}><label>Hamyon nomi<input required value={name} onChange={e=>setName(e.target.value)} placeholder="Masalan, Pul to‘lovi"/></label><label>Boshlang‘ich balans (so‘m, ixtiyoriy)<input type="number" min="0" step="1" value={balance} onChange={e=>setBalance(e.target.value)} placeholder="0"/></label><button className="primary" type="submit">Hamyon yaratish</button></form></ModalShell>
}

function TransferModal({onClose}:{onClose:()=>void}) {
  const f=useFinance(); const [source,setSource]=useState(f.wallets[0]?.id||''); const [destination,setDestination]=useState(f.wallets[1]?.id||''); const [amount,setAmount]=useState('')
  const submit=async(e:FormEvent)=>{e.preventDefault();try{const result=await f.transfer(source,destination,Math.trunc(Number(amount)));if(result==='same')alert('Bir xil hamyon orasida o‘tkazish mumkin emas');else if(result==='insufficient')alert('Yetarli mablag‘ yo‘q');else if(result)alert('O‘tkazish bajarilmadi');else onClose()}catch(error){alert(error instanceof Error?error.message:'O‘tkazish bajarilmadi')}}
  return <ModalShell title="Hamyonlar orasida o‘tkazish" onClose={onClose}><form className="modal-form" onSubmit={submit}><label>Qayerdan<select value={source} onChange={e=>setSource(e.target.value)}>{f.wallets.map(w=><option key={w.id} value={w.id}>{w.name} — {f.formatAmount(w.balance)}</option>)}</select></label><label>Qayerga<select value={destination} onChange={e=>setDestination(e.target.value)}>{f.wallets.map(w=><option key={w.id} value={w.id}>{w.name}</option>)}</select></label><label>Summa (so‘m)<input type="number" min="1" step="1" required value={amount} onChange={e=>setAmount(e.target.value)}/></label><button className="primary" type="submit">O‘tkazish</button></form></ModalShell>
}

function DebtModal({onClose}:{onClose:()=>void}) {
  const f=useFinance(); const [type,setType]=useState<'borrowed'|'lent'>('borrowed'); const [person,setPerson]=useState(''); const [amount,setAmount]=useState(''); const [walletId,setWalletId]=useState(f.wallets[0]?.id||''); const [date,setDate]=useState(new Date().toISOString().slice(0,10)); const [due,setDue]=useState(''); const [description,setDescription]=useState('')
  const submit=async(e:FormEvent)=>{e.preventDefault();const value=Math.trunc(Number(amount));if(value<=0)return;try{await f.saveDebt({person,amount:value,type,walletId,date:new Date(date).toISOString(),dueDate:due?new Date(due).toISOString():undefined,description});onClose()}catch(error){alert(error instanceof Error?error.message:'Qarz saqlanmadi')}}
  return <ModalShell title="Yangi qarz" onClose={onClose}><form className="modal-form" onSubmit={submit}><div className="segmented"><button type="button" className={type==='borrowed'?'active':''} onClick={()=>setType('borrowed')}>Men qarzdorman</button><button type="button" className={type==='lent'?'active':''} onClick={()=>setType('lent')}>Menga qarzdor</button></div><label>Shaxs<input required value={person} onChange={e=>setPerson(e.target.value)} placeholder="Ism yoki familiya"/></label><label>Summa (so‘m)<input type="number" min="1" step="1" required value={amount} onChange={e=>setAmount(e.target.value)}/></label><label>Hamyon<select value={walletId} onChange={e=>setWalletId(e.target.value)}>{f.wallets.map(w=><option key={w.id} value={w.id}>{w.name}</option>)}</select></label><label>Sana<input type="date" required value={date} onChange={e=>setDate(e.target.value)}/></label><label>To‘lov kuni (ixtiyoriy)<input type="date" value={due} onChange={e=>setDue(e.target.value)}/></label><label>Izoh<input value={description} onChange={e=>setDescription(e.target.value)}/></label><button className="primary" type="submit">Saqlash</button></form></ModalShell>
}

function RecurringIncomeModal({onClose}:{onClose:()=>void}) {
  const f=useFinance(); const [name,setName]=useState(''); const [amount,setAmount]=useState(''); const [walletId,setWalletId]=useState(f.wallets[0]?.id||''); const [recurrence,setRecurrence]=useState<'daily'|'weekly'|'monthly'>('monthly'); const [next,setNext]=useState(new Date().toISOString().slice(0,10))
  const submit=async(e:FormEvent)=>{e.preventDefault();const value=Math.trunc(Number(amount));if(value<=0)return;try{await f.saveRecurringIncome({name,amount:value,walletId,category:'Salary',recurrence,nextDate:new Date(next).toISOString(),active:true,lastProcessed:undefined});onClose()}catch(error){alert(error instanceof Error?error.message:'Takrorlanuvchi kirim saqlanmadi')}}
  return <ModalShell title="Takrorlanuvchi kirim" onClose={onClose}><form className="modal-form" onSubmit={submit}><label>Nomi<input required value={name} onChange={e=>setName(e.target.value)} placeholder="Oylik maosh"/></label><label>Summa (so‘m)<input type="number" min="1" required value={amount} onChange={e=>setAmount(e.target.value)}/></label><label>Hamyon<select value={walletId} onChange={e=>setWalletId(e.target.value)}>{f.wallets.map(w=><option key={w.id} value={w.id}>{w.name}</option>)}</select></label><label>Davriylik<select value={recurrence} onChange={e=>setRecurrence(e.target.value as any)}><option value="daily">Har kuni</option><option value="weekly">Har hafta</option><option value="monthly">Har oy</option></select></label><label>Boshlanish kuni<input type="date" required value={next} onChange={e=>setNext(e.target.value)}/></label><button className="primary" type="submit">Saqlash</button></form></ModalShell>
}

function RecurringExpenseModal({onClose}:{onClose:()=>void}) {
  const f=useFinance(); const [name,setName]=useState(''); const [amount,setAmount]=useState(''); const [category,setCategory]=useState('Housing'); const [recurrence,setRecurrence]=useState<'daily'|'weekly'|'monthly'>('monthly'); const [next,setNext]=useState(new Date().toISOString().slice(0,10))
  const submit=async(e:FormEvent)=>{e.preventDefault();const value=Math.trunc(Number(amount));if(value<=0)return;try{await f.saveRecurringExpense({name,amount:value,category,recurrence,nextDate:new Date(next).toISOString(),active:true});onClose()}catch(error){alert(error instanceof Error?error.message:'Eslatma saqlanmadi')}}
  return <ModalShell title="Xarajat eslatmasi" onClose={onClose}><form className="modal-form" onSubmit={submit}><label>Nomi<input required value={name} onChange={e=>setName(e.target.value)} placeholder="Internet to‘lovi"/></label><label>Summa (so‘m)<input type="number" min="1" required value={amount} onChange={e=>setAmount(e.target.value)}/></label><label>Toifa<select value={category} onChange={e=>setCategory(e.target.value)}>{f.categories.filter(c=>c.type==='expense').map(c=><option key={c.id} value={c.name}>{formatCategory(c.name)}</option>)}</select></label><label>Davriylik<select value={recurrence} onChange={e=>setRecurrence(e.target.value as any)}><option value="daily">Har kuni</option><option value="weekly">Har hafta</option><option value="monthly">Har oy</option></select></label><label>Keyingi sana<input type="date" required value={next} onChange={e=>setNext(e.target.value)}/></label><button className="primary" type="submit">Eslatma yaratish</button></form></ModalShell>
}
