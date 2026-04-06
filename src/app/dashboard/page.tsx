import Link from 'next/link'
import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { DashboardLayout } from '@/components/DashboardLayout'
import { DashboardPeriodFilters, type DashboardScope } from '@/components/DashboardPeriodFilters'
import { prisma } from '@/lib/prisma'
import { LayoutDashboard, FileText, DollarSign, Users, TrendingDown, Clock, CheckCircle2, FileCheck, FileText as FileIcon, Settings, Wallet, CalendarRange, ArrowUpRight, ArrowDownRight, Layers3, CreditCard } from 'lucide-react'
import { fr } from '@/lib/translations'
import { isAdmin } from '@/lib/authz'

function toDayKey(date: Date) {
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
}

function toMonthKey(date: Date) {
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    return `${year}-${month}`
}

function formatMoney(amount: number) {
    return `${amount.toFixed(2)} DA`
}

function getPeriodRange(scope: DashboardScope, selectedDay: string, selectedMonth: string) {
    if (scope === 'day') {
        const start = new Date(`${selectedDay}T00:00:00`)
        const end = new Date(start)
        end.setDate(end.getDate() + 1)
        return { start, end }
    }

    const [year, month] = selectedMonth.split('-').map(Number)
    const start = new Date(year, month - 1, 1)
    const end = new Date(year, month, 1)
    return { start, end }
}

function formatPeriodLabel(scope: DashboardScope, start: Date) {
    if (scope === 'day') {
        return start.toLocaleDateString('fr-FR', {
            weekday: 'long',
            day: '2-digit',
            month: 'long',
            year: 'numeric'
        })
    }

    return start.toLocaleDateString('fr-FR', {
        month: 'long',
        year: 'numeric'
    })
}

type DashboardSearchParams = Promise<{
    scope?: string
    day?: string
    month?: string
}>

export default async function DashboardPage({ searchParams }: { searchParams: DashboardSearchParams }) {
    const session = await auth()

    if (!session?.user?.role || !session.user.id) {
        redirect('/login')
    }

    if (session.user.role === 'CASHDESK') {
        redirect('/cashier')
    }

    const navigation = [
        { name: fr.nav.dashboard, href: '/dashboard', icon: <LayoutDashboard className="h-5 w-5" /> },
        { name: fr.nav.requests, href: '/requests', icon: <FileText className="h-5 w-5" /> },
        { name: fr.nav.recap, href: '/recap', icon: <DollarSign className="h-5 w-5" /> },
    ]

    if (session.user.role === 'SUPERADMIN') {
        navigation.push({ name: fr.nav.users, href: '/users', icon: <Users className="h-5 w-5" /> })
    }
    if (isAdmin(session.user.role)) {
        navigation.push({ name: 'Options', href: '/admin/options', icon: <Settings className="h-5 w-5" /> })
    }

    const isAdminDashboard = isAdmin(session.user.role)

    if (!isAdminDashboard) {
        const userRequests = await prisma.request.findMany({
            where: { requesterId: session.user.id },
            orderBy: { createdAt: 'desc' }
        })

        const pending = userRequests.filter((r) => r.status === 'PENDING').length
        const approved = userRequests.filter((r) => r.status === 'APPROVED').length
        const completed = userRequests.filter((r) => r.status === 'COMPLETED').length
        const totalRequested = userRequests.reduce((sum, r) => sum + r.amount, 0)
        const pendingAmount = userRequests.filter((r) => r.status === 'PENDING').reduce((sum, r) => sum + r.amount, 0)

        return (
            <DashboardLayout user={session.user} navigation={navigation}>
                <div className="space-y-6">
                    <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                        <div>
                            <h1 className="text-3xl font-bold text-slate-900">Tableau demandeur</h1>
                            <p className="text-slate-600 mt-1">Suivez vos demandes et leur statut en un coup d oeil.</p>
                        </div>
                        {(session.user.role === 'MAGASIN' || session.user.role === 'GENERAL_RESOURCES') && (
                            <Link
                                href="/requests/new"
                                className="bg-gradient-to-r from-blue-600 to-indigo-600 text-white px-6 py-3 rounded-lg font-semibold hover:from-blue-700 hover:to-indigo-700 transition-all shadow-lg hover:shadow-xl"
                            >
                                + Nouvelle demande
                            </Link>
                        )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
                            <p className="text-sm text-slate-600">Total demande</p>
                            <p className="text-2xl font-bold text-blue-600 mt-2">{totalRequested.toFixed(2)} DA</p>
                            <p className="text-xs text-slate-500 mt-1">Toutes vos demandes</p>
                        </div>
                        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
                            <p className="text-sm text-slate-600">En attente</p>
                            <p className="text-2xl font-bold text-orange-600 mt-2">{pending}</p>
                            <p className="text-xs text-slate-500 mt-1">{pendingAmount.toFixed(2)} DA</p>
                        </div>
                        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
                            <p className="text-sm text-slate-600">Approuvees</p>
                            <p className="text-2xl font-bold text-green-600 mt-2">{approved}</p>
                        </div>
                        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
                            <p className="text-sm text-slate-600">Terminees</p>
                            <p className="text-2xl font-bold text-indigo-600 mt-2">{completed}</p>
                        </div>
                    </div>

                    <div className="bg-white rounded-xl shadow-sm border border-slate-200">
                        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <FileIcon className="h-5 w-5 text-blue-600" />
                                <h2 className="text-lg font-semibold text-slate-900">Vos demandes recentes</h2>
                            </div>
                            <Link href="/requests" className="text-sm font-semibold text-blue-600 hover:text-blue-700">
                                Voir toutes les demandes
                            </Link>
                        </div>
                        <div className="divide-y divide-slate-200">
                            {userRequests.length === 0 ? (
                                <div className="p-6 text-sm text-slate-600">Aucune demande pour le moment.</div>
                            ) : (
                                userRequests.slice(0, 6).map((request) => (
                                    <Link
                                        key={request.id}
                                        href={`/requests/${request.id}`}
                                        className="flex items-center justify-between p-5 hover:bg-slate-50 transition-colors"
                                    >
                                        <div>
                                            <p className="font-semibold text-slate-900">{request.title}</p>
                                            <p className="text-xs text-slate-500">{new Date(request.createdAt).toLocaleDateString('fr-FR')}</p>
                                        </div>
                                        <div className="text-right">
                                            <p className="font-bold text-slate-900">{request.amount.toFixed(2)} DA</p>
                                            <span className={`inline-flex px-2 py-1 rounded-full text-xs font-medium ${
                                                request.status === 'APPROVED'
                                                    ? 'bg-green-100 text-green-700'
                                                    : request.status === 'REJECTED'
                                                        ? 'bg-red-100 text-red-700'
                                                        : request.status === 'COMPLETED'
                                                            ? 'bg-blue-100 text-blue-700'
                                                            : 'bg-yellow-100 text-yellow-700'
                                            }`}>
                                                {request.status}
                                            </span>
                                        </div>
                                    </Link>
                                ))
                            )}
                        </div>
                    </div>
                </div>
            </DashboardLayout>
        )
    }

    const sp = await searchParams
    const today = new Date()
    const scope: DashboardScope = sp?.scope === 'day' ? 'day' : 'month'
    const selectedDay = sp?.day && /^\d{4}-\d{2}-\d{2}$/.test(sp.day) ? sp.day : toDayKey(today)
    const selectedMonth = sp?.month && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : toMonthKey(today)
    const { start, end } = getPeriodRange(scope, selectedDay, selectedMonth)
    const periodLabel = formatPeriodLabel(scope, start)

    const [transactions, requests, allTimeIncomeAgg, allTimeExpenseAgg, pendingRequestAgg, totalTransactions] = await Promise.all([
        prisma.transaction.findMany({
            where: { date: { gte: start, lt: end } },
            orderBy: { date: 'desc' },
            select: {
                id: true,
                date: true,
                amount: true,
                type: true,
                category: true,
                paymentMode: true,
                description: true
            }
        }),
        prisma.request.findMany({
            where: { createdAt: { gte: start, lt: end } },
            include: {
                requester: { select: { name: true } }
            },
            orderBy: { createdAt: 'desc' }
        }),
        prisma.transaction.aggregate({ where: { type: 'IN' }, _sum: { amount: true } }),
        prisma.transaction.aggregate({ where: { type: 'OUT' }, _sum: { amount: true } }),
        prisma.request.aggregate({ where: { status: 'PENDING' }, _sum: { amount: true }, _count: { _all: true } }),
        prisma.transaction.count({ where: { date: { gte: start, lt: end } } })
    ])

    const totalIncome = transactions.filter((t) => t.type === 'IN').reduce((sum, t) => sum + t.amount, 0)
    const totalExpenses = transactions.filter((t) => t.type === 'OUT').reduce((sum, t) => sum + t.amount, 0)
    const balance = totalIncome - totalExpenses
    const totalRequested = requests.reduce((sum, r) => sum + r.amount, 0)

    const pendingRequests = requests.filter((r) => r.status === 'PENDING').length
    const approvedRequests = requests.filter((r) => r.status === 'APPROVED').length
    const completedRequests = requests.filter((r) => r.status === 'COMPLETED').length
    const rejectedRequests = requests.filter((r) => r.status === 'REJECTED').length

    const categorySpending: Record<string, number> = {}
    transactions.filter((t) => t.type === 'OUT').forEach((t) => {
        categorySpending[t.category] = (categorySpending[t.category] || 0) + t.amount
    })
    const topCategories = Object.entries(categorySpending)
        .sort(([, a], [, b]) => b - a)
        .slice(0, 5)

    const paymentModeTotals = transactions.reduce<Record<string, { in: number; out: number; count: number }>>((acc, tx) => {
        const current = acc[tx.paymentMode] ?? { in: 0, out: 0, count: 0 }
        current.count += 1
        if (tx.type === 'IN') {
            current.in += tx.amount
        } else {
            current.out += tx.amount
        }
        acc[tx.paymentMode] = current
        return acc
    }, {})
    const paymentModeRows = Object.entries(paymentModeTotals)
        .sort(([, left], [, right]) => (right.in + right.out) - (left.in + left.out))
        .slice(0, 6)

    const allTimeIncome = allTimeIncomeAgg._sum.amount ?? 0
    const allTimeExpenses = allTimeExpenseAgg._sum.amount ?? 0
    const allTimeBalance = allTimeIncome - allTimeExpenses
    const globalPendingAmount = pendingRequestAgg._sum.amount ?? 0
    const globalPendingCount = pendingRequestAgg._count._all

    return (
        <DashboardLayout user={session.user} navigation={navigation}>
            <div className="space-y-8">
                <section className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 px-6 py-7 text-white shadow-2xl sm:px-8">
                    <div className="absolute -right-12 top-0 h-48 w-48 rounded-full bg-emerald-400/20 blur-3xl" />
                    <div className="absolute left-0 top-16 h-40 w-40 rounded-full bg-sky-400/10 blur-3xl" />
                    <div className="relative grid gap-6 xl:grid-cols-[1.25fr_0.95fr]">
                        <div className="space-y-6">
                            <div>
                                <p className="text-xs font-semibold uppercase tracking-[0.3em] text-emerald-300">Comptabilite et administration</p>
                                <h1 className="mt-3 text-3xl font-bold sm:text-4xl">Tableau de bord</h1>
                                <p className="mt-3 max-w-2xl text-sm text-slate-300 sm:text-base">
                                    Les indicateurs et listes ci-dessous suivent la periode choisie. Basculer entre jour et mois met a jour les chiffres, les tendances et les activites recentes.
                                </p>
                            </div>

                            <div className="grid gap-3 sm:grid-cols-3">
                                <div className="rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur-sm">
                                    <p className="text-xs uppercase tracking-[0.2em] text-slate-300">Periode active</p>
                                    <p className="mt-2 text-lg font-semibold capitalize">{periodLabel}</p>
                                </div>
                                <div className="rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur-sm">
                                    <p className="text-xs uppercase tracking-[0.2em] text-slate-300">Transactions</p>
                                    <p className="mt-2 text-lg font-semibold">{totalTransactions}</p>
                                </div>
                                <div className="rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur-sm">
                                    <p className="text-xs uppercase tracking-[0.2em] text-slate-300">Demandes sur la periode</p>
                                    <p className="mt-2 text-lg font-semibold">{requests.length}</p>
                                </div>
                            </div>

                            <div className="grid gap-3 sm:grid-cols-3">
                                <div className="rounded-2xl border border-emerald-400/20 bg-emerald-400/10 p-4">
                                    <p className="text-xs uppercase tracking-[0.2em] text-emerald-200">Entrees globales</p>
                                    <p className="mt-2 text-lg font-semibold">{formatMoney(allTimeIncome)}</p>
                                </div>
                                <div className="rounded-2xl border border-rose-400/20 bg-rose-400/10 p-4">
                                    <p className="text-xs uppercase tracking-[0.2em] text-rose-200">Sorties globales</p>
                                    <p className="mt-2 text-lg font-semibold">{formatMoney(allTimeExpenses)}</p>
                                </div>
                                <div className="rounded-2xl border border-sky-400/20 bg-sky-400/10 p-4">
                                    <p className="text-xs uppercase tracking-[0.2em] text-sky-200">Solde global</p>
                                    <p className="mt-2 text-lg font-semibold">{formatMoney(allTimeBalance)}</p>
                                </div>
                            </div>
                        </div>

                        <DashboardPeriodFilters
                            scope={scope}
                            selectedDay={selectedDay}
                            selectedMonth={selectedMonth}
                            todayDay={toDayKey(today)}
                            currentMonth={toMonthKey(today)}
                        />
                    </div>
                </section>

                <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                    <div className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Flux entrants</p>
                                <p className="mt-3 text-3xl font-bold text-slate-900">{formatMoney(totalIncome)}</p>
                            </div>
                            <div className="rounded-2xl bg-emerald-50 p-3 text-emerald-600">
                                <ArrowUpRight className="h-7 w-7" />
                            </div>
                        </div>
                        <p className="mt-3 text-sm text-slate-500">Encaissements sur la periode choisie</p>
                    </div>

                    <div className="rounded-2xl border border-rose-200 bg-white p-5 shadow-sm">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Flux sortants</p>
                                <p className="mt-3 text-3xl font-bold text-slate-900">{formatMoney(totalExpenses)}</p>
                            </div>
                            <div className="rounded-2xl bg-rose-50 p-3 text-rose-600">
                                <ArrowDownRight className="h-7 w-7" />
                            </div>
                        </div>
                        <p className="mt-3 text-sm text-slate-500">Decaissements sur la periode choisie</p>
                    </div>

                    <div className="rounded-2xl border border-sky-200 bg-white p-5 shadow-sm">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Net periode</p>
                                <p className="mt-3 text-3xl font-bold text-slate-900">{formatMoney(balance)}</p>
                            </div>
                            <div className="rounded-2xl bg-sky-50 p-3 text-sky-600">
                                <Wallet className="h-7 w-7" />
                            </div>
                        </div>
                        <p className="mt-3 text-sm text-slate-500">Difference entre entrees et sorties</p>
                    </div>

                    <div className="rounded-2xl border border-amber-200 bg-white p-5 shadow-sm">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Demandes creees</p>
                                <p className="mt-3 text-3xl font-bold text-slate-900">{requests.length}</p>
                            </div>
                            <div className="rounded-2xl bg-amber-50 p-3 text-amber-600">
                                <CalendarRange className="h-7 w-7" />
                            </div>
                        </div>
                        <p className="mt-3 text-sm text-slate-500">Montant cumule: {formatMoney(totalRequested)}</p>
                    </div>
                </section>

                <section className="grid gap-4 xl:grid-cols-[1.1fr_0.9fr_0.9fr]">
                    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                        <div className="flex items-center gap-3">
                            <div className="rounded-xl bg-slate-900 p-2 text-white"><Layers3 className="h-5 w-5" /></div>
                            <div>
                                <h2 className="text-xl font-bold text-slate-900">Pipeline des demandes</h2>
                                <p className="text-sm text-slate-500">Repartition sur la periode active</p>
                            </div>
                        </div>
                        <div className="mt-6 grid gap-3 sm:grid-cols-2">
                            <div className="rounded-2xl bg-amber-50 p-4">
                                <div className="flex items-center justify-between">
                                    <Clock className="h-6 w-6 text-amber-600" />
                                    <span className="text-xs font-semibold uppercase text-amber-700">En attente</span>
                                </div>
                                <p className="mt-4 text-3xl font-bold text-slate-900">{pendingRequests}</p>
                            </div>
                            <div className="rounded-2xl bg-emerald-50 p-4">
                                <div className="flex items-center justify-between">
                                    <CheckCircle2 className="h-6 w-6 text-emerald-600" />
                                    <span className="text-xs font-semibold uppercase text-emerald-700">Approuvees</span>
                                </div>
                                <p className="mt-4 text-3xl font-bold text-slate-900">{approvedRequests}</p>
                            </div>
                            <div className="rounded-2xl bg-sky-50 p-4">
                                <div className="flex items-center justify-between">
                                    <FileCheck className="h-6 w-6 text-sky-600" />
                                    <span className="text-xs font-semibold uppercase text-sky-700">Completees</span>
                                </div>
                                <p className="mt-4 text-3xl font-bold text-slate-900">{completedRequests}</p>
                            </div>
                            <div className="rounded-2xl bg-rose-50 p-4">
                                <div className="flex items-center justify-between">
                                    <Clock className="h-6 w-6 text-rose-600" />
                                    <span className="text-xs font-semibold uppercase text-rose-700">Rejetees</span>
                                </div>
                                <p className="mt-4 text-3xl font-bold text-slate-900">{rejectedRequests}</p>
                            </div>
                        </div>
                        <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Backlog global</p>
                            <div className="mt-3 flex items-end justify-between gap-4">
                                <div>
                                    <p className="text-3xl font-bold text-slate-900">{globalPendingCount}</p>
                                    <p className="text-sm text-slate-500">demandes en attente</p>
                                </div>
                                <p className="text-lg font-semibold text-amber-700">{formatMoney(globalPendingAmount)}</p>
                            </div>
                        </div>
                    </div>

                    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                        <div className="flex items-center gap-3">
                            <div className="rounded-xl bg-indigo-50 p-2 text-indigo-600"><CreditCard className="h-5 w-5" /></div>
                            <div>
                                <h2 className="text-xl font-bold text-slate-900">Modes de paiement</h2>
                                <p className="text-sm text-slate-500">Poids de la periode active</p>
                            </div>
                        </div>
                        <div className="mt-6 space-y-3">
                            {paymentModeRows.length === 0 && <p className="text-sm text-slate-500">Aucune transaction sur cette periode.</p>}
                            {paymentModeRows.map(([mode, values]) => (
                                <div key={mode} className="rounded-2xl border border-slate-200 p-4">
                                    <div className="flex items-center justify-between">
                                        <p className="font-semibold text-slate-900">{mode}</p>
                                        <span className="text-xs font-semibold uppercase text-slate-500">{values.count} ops</span>
                                    </div>
                                    <div className="mt-3 grid grid-cols-3 gap-2 text-sm">
                                        <div>
                                            <p className="text-slate-500">In</p>
                                            <p className="font-semibold text-emerald-700">{formatMoney(values.in)}</p>
                                        </div>
                                        <div>
                                            <p className="text-slate-500">Out</p>
                                            <p className="font-semibold text-rose-700">{formatMoney(values.out)}</p>
                                        </div>
                                        <div>
                                            <p className="text-slate-500">Net</p>
                                            <p className="font-semibold text-slate-900">{formatMoney(values.in - values.out)}</p>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                        <div className="flex items-center gap-3">
                            <div className="rounded-xl bg-blue-50 p-2 text-blue-600"><TrendingDown className="h-5 w-5" /></div>
                            <div>
                                <h2 className="text-xl font-bold text-slate-900">Top categories</h2>
                                <p className="text-sm text-slate-500">Sorties sur la periode</p>
                            </div>
                        </div>
                        <div className="mt-6 space-y-4">
                            {topCategories.length === 0 && <p className="text-sm text-slate-500">Aucune depense sur cette periode.</p>}
                            {topCategories.map(([category, amount], index) => {
                                const percentage = totalExpenses > 0 ? (amount / totalExpenses) * 100 : 0
                                return (
                                    <div key={category} className="space-y-2">
                                        <div className="flex items-center justify-between gap-4">
                                            <div className="flex items-center gap-3">
                                                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-100 text-sm font-bold text-blue-700">{index + 1}</span>
                                                <span className="font-medium text-slate-900">{category}</span>
                                            </div>
                                            <span className="text-sm font-semibold text-slate-700">{formatMoney(amount)}</span>
                                        </div>
                                        <div className="h-2 w-full rounded-full bg-slate-100">
                                            <div className="h-2 rounded-full bg-gradient-to-r from-blue-500 to-indigo-600" style={{ width: `${percentage}%` }} />
                                        </div>
                                    </div>
                                )
                            })}
                        </div>
                    </div>
                </section>

                <section className="grid gap-4 xl:grid-cols-2">
                    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                        <div className="flex items-center justify-between gap-3">
                            <div>
                                <h2 className="text-xl font-bold text-slate-900">Transactions recentes</h2>
                                <p className="text-sm text-slate-500">Derniers mouvements de la periode</p>
                            </div>
                            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">{periodLabel}</span>
                        </div>
                        <div className="mt-6 space-y-3">
                            {transactions.length === 0 && <p className="text-sm text-slate-500">Aucune transaction sur cette periode.</p>}
                            {transactions.slice(0, 6).map((tx) => (
                                <div key={tx.id} className="rounded-2xl border border-slate-100 p-4">
                                    <div className="flex items-start justify-between gap-4">
                                        <div>
                                            <p className="font-semibold text-slate-900">{tx.category}</p>
                                            <p className="text-sm text-slate-500">{tx.paymentMode} · {tx.description || 'Sans description'}</p>
                                        </div>
                                        <div className="text-right">
                                            <p className={`font-bold ${tx.type === 'IN' ? 'text-emerald-700' : 'text-rose-700'}`}>
                                                {tx.type === 'IN' ? '+' : '-'}{formatMoney(tx.amount)}
                                            </p>
                                            <p className="text-xs text-slate-500">{new Date(tx.date).toLocaleDateString('fr-FR')}</p>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                        <div className="flex items-center justify-between gap-3">
                            <div>
                                <h2 className="text-xl font-bold text-slate-900">Demandes recentes</h2>
                                <p className="text-sm text-slate-500">Dernieres demandes creees sur la periode</p>
                            </div>
                            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">{periodLabel}</span>
                        </div>
                        <div className="mt-6 space-y-3">
                            {requests.length === 0 && <p className="text-sm text-slate-500">Aucune demande sur cette periode.</p>}
                            {requests.slice(0, 6).map((request) => (
                                <Link
                                    key={request.id}
                                    href={`/requests/${request.id}`}
                                    className="block rounded-2xl border border-slate-100 p-4 transition-colors hover:bg-slate-50"
                                >
                                    <div className="flex items-start justify-between gap-4">
                                        <div>
                                            <p className="font-semibold text-slate-900">{request.title}</p>
                                            <p className="text-sm text-slate-500">{request.requester.name} · {request.category}</p>
                                        </div>
                                        <div className="text-right">
                                            <p className="font-bold text-slate-900">{formatMoney(request.amount)}</p>
                                            <span className={`inline-flex rounded-full px-2 py-1 text-xs font-medium ${request.status === 'APPROVED' ? 'bg-green-100 text-green-700' : request.status === 'REJECTED' ? 'bg-red-100 text-red-700' : request.status === 'COMPLETED' ? 'bg-blue-100 text-blue-700' : 'bg-yellow-100 text-yellow-700'}`}>
                                                {request.status}
                                            </span>
                                        </div>
                                    </div>
                                </Link>
                            ))}
                        </div>
                    </div>
                </section>
            </div>
        </DashboardLayout>
    )
}

