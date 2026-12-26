export type Language = 'uz' | 'en' | 'ru'

export const languages: { id: Language; short: string; label: string }[] = [
  { id: 'uz', short: 'UZ', label: 'O‘zbekcha' },
  { id: 'en', short: 'EN', label: 'English' },
  { id: 'ru', short: 'RU', label: 'Русский' },
]

export const locales: Record<Language, string> = { uz: 'uz-UZ', en: 'en-US', ru: 'ru-RU' }

const languageStorageKey = 'eh-language'
let currentLanguage: Language = 'uz'

export function getLanguage(): Language {
  return currentLanguage
}

export function setCurrentLanguage(language: Language) {
  currentLanguage = language
  if (typeof document !== 'undefined') document.documentElement.lang = language
}

export function readStoredLanguage(): Language {
  try {
    const stored = localStorage.getItem(languageStorageKey)
    if (stored === 'uz' || stored === 'en' || stored === 'ru') return stored
  } catch { /* storage can be unavailable (private mode); fall back to the default */ }
  return 'uz'
}

export function storeLanguage(language: Language) {
  try { localStorage.setItem(languageStorageKey, language) } catch { /* ignore */ }
}

/** Picks the text for the language that is currently selected: tr('Uzbek', 'English', 'Русский'). */
export function tr<T = string>(uz: T, en: T, ru: T): T {
  return currentLanguage === 'en' ? en : currentLanguage === 'ru' ? ru : uz
}

const authTranslations = {
  uz: {
    tagline: 'Shaxsiy moliya boshqaruvi',
    securityNote: 'Parol Supabase Auth orqali himoyalanadi; eHamyon parolingizni matn ko‘rinishida saqlamaydi.',
    signIn: 'Hisobingizga kiring',
    signUp: 'Hisob yarating',
    secureSync: 'Ma’lumotlaringiz qurilmalar o‘rtasida xavfsiz sinxronlanadi.',
    email: 'Email manzili',
    username: 'Foydalanuvchi nomi',
    password: 'Parol',
    passwordHint: 'Kamida 8 belgi',
    showPassword: 'Parolni ko‘rsatish',
    hidePassword: 'Parolni yashirish',
    submitLogin: 'Kirish',
    submitRegister: 'Ro‘yxatdan o‘tish',
    submitting: 'Kuting…',
    noAccount: 'Hisobingiz yo‘qmi?',
    hasAccount: 'Hisobingiz bormi?',
    createAccount: 'Hisob yaratish',
    registerLink: 'Ro‘yxatdan o‘tish',
    loginLink: 'Kirish',
    emailConfirmation: 'Hisob yaratildi. Kirishdan oldin emailingizni tasdiqlang.',
    emailUnconfirmed: 'Kirishdan oldin ro‘yxatdan o‘tgan emailingizni tasdiqlang.',
    invalidCredentials: 'Foydalanuvchi nomi yoki parol noto‘g‘ri.',
    tooManyAttempts: 'Kirish urinishlari ko‘payib ketdi. Birozdan keyin qayta urinib ko‘ring.',
    rateLimited: 'Urinishlar yoki tasdiqlash xatlari limiti tugadi. Biroz kutib, qayta urinib ko‘ring.',
    backendSetup: 'Supabase sozlamasi to‘liq emas. SQL sxemasini qo‘llang va username-login funksiyasini deploy qiling.',
    loginBackendUnavailable: 'Kirish serveri vaqtincha ishlamayapti. Supabase’da login funksiyasi va ma’lumotlar bazasi sozlamalarini tekshirish kerak.',
    authServiceError: 'Supabase Auth xatolik berdi. Email tasdiqlash va Auth sozlamalarini tekshiring.',
    emailTaken: 'Bu email manzili allaqachon ishlatilgan.',
    usernameTaken: 'Bu foydalanuvchi nomi band.',
    passwordShort: 'Parol kamida 8 ta belgidan iborat bo‘lsin.',
    usernameInvalid: 'Foydalanuvchi nomi 3–30 belgidan iborat bo‘lsin: lotin harflari, raqam, nuqta, _ yoki -.',
    networkError: 'Serverga ulanib bo‘lmadi. Internet aloqasini tekshiring.',
    currentPasswordInvalid: 'Joriy parol noto‘g‘ri.',
    unexpectedError: 'Kutilmagan xatolik. Qayta urinib ko‘ring.',
  },
  en: {
    tagline: 'Personal finance management',
    securityNote: 'Your password is protected by Supabase Auth and is never stored by eHamyon as plain text.',
    signIn: 'Sign in to your account',
    signUp: 'Create your account',
    secureSync: 'Your information syncs securely across your devices.',
    email: 'Email address',
    username: 'Username',
    password: 'Password',
    passwordHint: 'At least 8 characters',
    showPassword: 'Show password',
    hidePassword: 'Hide password',
    submitLogin: 'Sign in',
    submitRegister: 'Create account',
    submitting: 'Please wait…',
    noAccount: 'Don’t have an account?',
    hasAccount: 'Already have an account?',
    createAccount: 'Create account',
    registerLink: 'Sign up',
    loginLink: 'Sign in',
    emailConfirmation: 'Account created. Confirm your email before signing in.',
    emailUnconfirmed: 'Confirm your registration email before signing in.',
    invalidCredentials: 'Username or password is incorrect.',
    tooManyAttempts: 'Too many sign-in attempts. Please try again later.',
    rateLimited: 'The request or confirmation-email limit was reached. Wait a while, then try again.',
    backendSetup: 'Supabase setup is incomplete. Apply the SQL schema and deploy the username-login function.',
    loginBackendUnavailable: 'The sign-in service is unavailable. Check the Supabase login function and database configuration.',
    authServiceError: 'Supabase Auth returned an error. Check email confirmation and Auth settings.',
    emailTaken: 'This email address is already in use.',
    usernameTaken: 'This username is already taken.',
    passwordShort: 'Password must be at least 8 characters.',
    usernameInvalid: 'Username must be 3–30 characters using letters, numbers, dots, underscores or hyphens.',
    networkError: 'Could not reach the server. Check your internet connection.',
    currentPasswordInvalid: 'The current password is incorrect.',
    unexpectedError: 'Something went wrong. Please try again.',
  },
  ru: {
    tagline: 'Управление личными финансами',
    securityNote: 'Пароль защищён Supabase Auth и не хранится в eHamyon в открытом виде.',
    signIn: 'Войдите в аккаунт',
    signUp: 'Создайте аккаунт',
    secureSync: 'Ваши данные безопасно синхронизируются между устройствами.',
    email: 'Адрес электронной почты',
    username: 'Имя пользователя',
    password: 'Пароль',
    passwordHint: 'Не менее 8 символов',
    showPassword: 'Показать пароль',
    hidePassword: 'Скрыть пароль',
    submitLogin: 'Войти',
    submitRegister: 'Создать аккаунт',
    submitting: 'Подождите…',
    noAccount: 'Нет аккаунта?',
    hasAccount: 'Уже есть аккаунт?',
    createAccount: 'Создать аккаунт',
    registerLink: 'Регистрация',
    loginLink: 'Войти',
    emailConfirmation: 'Аккаунт создан. Подтвердите адрес электронной почты перед входом.',
    emailUnconfirmed: 'Подтвердите адрес регистрации перед входом.',
    invalidCredentials: 'Неверное имя пользователя или пароль.',
    tooManyAttempts: 'Слишком много попыток входа. Попробуйте позже.',
    rateLimited: 'Достигнут лимит запросов или писем подтверждения. Подождите и попробуйте снова.',
    backendSetup: 'Настройка Supabase не завершена. Примените SQL-схему и разверните функцию входа по имени.',
    loginBackendUnavailable: 'Сервис входа недоступен. Проверьте функцию входа и настройки базы данных Supabase.',
    authServiceError: 'Ошибка Supabase Auth. Проверьте подтверждение email и настройки Auth.',
    emailTaken: 'Этот адрес электронной почты уже используется.',
    usernameTaken: 'Это имя пользователя уже занято.',
    passwordShort: 'Пароль должен содержать не менее 8 символов.',
    usernameInvalid: 'Имя пользователя должно содержать 3–30 символов: латиницу, цифры, точку, _ или -.',
    networkError: 'Не удалось подключиться к серверу. Проверьте интернет.',
    currentPasswordInvalid: 'Текущий пароль указан неверно.',
    unexpectedError: 'Произошла ошибка. Попробуйте ещё раз.',
  },
} as const

export type AuthTranslationKey = keyof typeof authTranslations.uz

export function authText(language: Language, key: AuthTranslationKey) {
  return authTranslations[language][key]
}

export function authErrorText(error: string, language: Language) {
  const key: AuthTranslationKey = error === 'INVALID_CREDENTIALS' ? 'invalidCredentials'
    : error === 'CURRENT_PASSWORD_INVALID' ? 'currentPasswordInvalid'
    : error === 'PASSWORD_TOO_SHORT' ? 'passwordShort'
    : error === 'LOGIN_BACKEND_UNAVAILABLE' ? 'loginBackendUnavailable'
    : error === 'TOO_MANY_ATTEMPTS' ? 'tooManyAttempts'
      : error === 'RATE_LIMITED' ? 'rateLimited'
        : error === 'BACKEND_SETUP' ? 'backendSetup'
          : error === 'AUTH_SERVICE_ERROR' ? 'authServiceError'
    : error === 'EMAIL_NOT_CONFIRMED' ? 'emailUnconfirmed'
    : error === 'EMAIL_TAKEN' ? 'emailTaken'
      : error === 'USERNAME_TAKEN' ? 'usernameTaken'
        : error === 'INVALID_USERNAME' ? 'usernameInvalid'
        : error === 'PASSWORD_TOO_SHORT' ? 'passwordShort'
          : error === 'NETWORK_ERROR' ? 'networkError' : 'unexpectedError'
  return authText(language, key)
}

const translations = {
  uz: {
    home:'Bosh sahifa', transactions:'Operatsiyalar', statistics:'Tahlil', budgets:'Byudjetlar', more:'Boshqa',
    totalBalance:'Jami balans', income:'Kirim', expense:'Chiqim', quickActions:'Tezkor amallar',
    addIncome:'Kirim qo‘shish', addExpense:'Chiqim qo‘shish', wallets:'Hamyonlar', recent:'Oxirgi operatsiyalar',
    monthlyBudget:'Oylik byudjet', remaining:'Qoldiq', addWallet:'Hamyon qo‘shish', addTransaction:'Operatsiya',
    transfer:'Pul o‘tkazish', debts:'Qarzlar', recurring:'Takrorlanuvchi', converter:'Valyuta ayirboshlash',
    settings:'Sozlamalar', search:'Qidirish', filter:'Filtr', edit:'Tahrirlash', delete:'O‘chirish',
    amount:'Summa', category:'Kategoriya', wallet:'Hamyon', date:'Sana', description:'Izoh',
    save:'Saqlash', cancel:'Bekor qilish', noTransactions:'Operatsiyalar yo‘q', all:'Hammasi',
  },
  en: {
    home:'Home', transactions:'Transactions', statistics:'Analytics', budgets:'Budgets', more:'More',
    totalBalance:'Total balance', income:'Income', expense:'Expense', quickActions:'Quick actions',
    addIncome:'Add income', addExpense:'Add expense', wallets:'Wallets', recent:'Recent transactions',
    monthlyBudget:'Monthly budget', remaining:'Remaining', addWallet:'Add wallet', addTransaction:'Transaction',
    transfer:'Transfer', debts:'Debts', recurring:'Recurring', converter:'Currency converter',
    settings:'Settings', search:'Search', filter:'Filter', edit:'Edit', delete:'Delete',
    amount:'Amount', category:'Category', wallet:'Wallet', date:'Date', description:'Description',
    save:'Save', cancel:'Cancel', noTransactions:'No transactions', all:'All',
  },
  ru: {
    home:'Главная', transactions:'Операции', statistics:'Аналитика', budgets:'Бюджеты', more:'Ещё',
    totalBalance:'Общий баланс', income:'Доход', expense:'Расход', quickActions:'Быстрые действия',
    addIncome:'Добавить доход', addExpense:'Добавить расход', wallets:'Кошельки', recent:'Последние операции',
    monthlyBudget:'Месячный бюджет', remaining:'Осталось', addWallet:'Добавить кошелёк', addTransaction:'Операция',
    transfer:'Перевод', debts:'Долги', recurring:'Повторяющиеся', converter:'Конвертер валют',
    settings:'Настройки', search:'Поиск', filter:'Фильтр', edit:'Изменить', delete:'Удалить',
    amount:'Сумма', category:'Категория', wallet:'Кошелёк', date:'Дата', description:'Описание',
    save:'Сохранить', cancel:'Отмена', noTransactions:'Нет операций', all:'Все',
  },
} as const

export function t(language: Language, key: keyof typeof translations.uz) {
  return translations[language][key]
}
