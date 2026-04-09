'use client'

import { useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, Clock, Download, ExternalLink, Filter, PieChart, RefreshCw, Search } from 'lucide-react'
import { isAdmin } from '@/lib/authz'
import { dayKeyToDate } from '@/lib/caisse'
import { defaultRecapCards, matchesRecapCardFilter, type RecapCardConfig } from '@/lib/recap-cards'
import { RecapChart } from './RecapChart'

type Role = Parameters<typeof isAdmin>[0]

type Transaction = {
    id: string
    date: string
    category: string
    responsable: string
    recuPar: string
    paymentMode: string
    section: string
    amount: number
    description: string
    type: 'IN' | 'OUT' | string
    status?: string
    sourceCaisseMovementId?: string | null
    createdBy: { name: string }
}
type EditableTransaction = Transaction & { balancePeriodId?: string }
type RunningTransaction = Transaction & { runningBalance: number }

type VisibleRow =
    | {
        kind: 'transaction'
        transaction: RunningTransaction
    }
    | {
        kind: 'caisse-day'
        dayKey: string
        monthLabel: string
        transactions: RunningTransaction[]
        totalIn: number
        totalOut: number
        runningBalance: number
    }

type BreakdownItem = {
    cat: string
    val: number
    pct: number
    color: string
}

type Filters = {
    type?: 'IN' | 'OUT'
    paymentMode?: string
    section?: string
    month?: string
    category?: string
    search?: string
}

const monthLabels = ['janv', 'févr', 'mars', 'avr', 'mai', 'juin', 'juil', 'août', 'sept', 'oct', 'nov', 'déc']
const typeLabels: Record<'IN' | 'OUT', string> = { IN: 'Entrée', OUT: 'Sortie' }
const palette = ['#0ea5e9', '#6366f1', '#22c55e', '#f97316', '#eab308', '#ef4444', '#14b8a6', '#9333ea']

function getDayKey(date: string) {
    return date.slice(0, 10)
}

function toBusinessDate(date: string) {
    return dayKeyToDate(getDayKey(date))
}

function isCaisseTransaction(transaction: Transaction) {
    return !!transaction.sourceCaisseMovementId
}

function buildBreakdown(list: Transaction[]) {
    const map = new Map<string, number>()
    list.forEach((transaction) => {
        map.set(transaction.category, (map.get(transaction.category) || 0) + transaction.amount)
    })
    const entries = Array.from(map.entries())
    const total = entries.reduce((sum, [, value]) => sum + value, 0) || 1

    return entries
        .map(([cat, val]) => ({ cat, val, pct: Math.round((Math.abs(val) / total) * 1000) / 10 }))
        .sort((a, b) => b.val - a.val)
        .slice(0, 8)
}

function ChartBlock({
    title,
    data,
    chartType,
    onChartTypeChange
}: {
    title: string
    data: BreakdownItem[]
    chartType: 'donut' | 'line' | 'bars'
    onChartTypeChange: (value: 'donut' | 'line' | 'bars') => void
}) {
    const trimmed = data.slice(0, 6)

    return (
        <div className="rounded-[28px] border border-slate-200 bg-white/92 p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
                <h3 className="text-lg font-semibold text-slate-900">{title}</h3>
                <div className="flex items-center gap-2 text-xs text-slate-500">
                    <button
                        onClick={() => onChartTypeChange('donut')}
                        className={`rounded-full px-3 py-1.5 font-semibold ${chartType === 'donut' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'}`}
                    >
                        Donut
                    </button>
                    <button
                        onClick={() => onChartTypeChange('line')}
                        className={`rounded-full px-3 py-1.5 font-semibold ${chartType === 'line' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'}`}
                    >
                        Courbe
                    </button>
                    <button
                        onClick={() => onChartTypeChange('bars')}
                        className={`rounded-full px-3 py-1.5 font-semibold ${chartType === 'bars' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'}`}
                    >
                        Barres
                    </button>
                </div>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="lg:col-span-2">
                    {chartType === 'bars' ? (
                        <div className="space-y-3">
                            {trimmed.length === 0 && <p className="text-sm text-slate-500">Pas de données</p>}
                            {trimmed.map((item) => (
                                <div key={item.cat} className="space-y-1">
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-2">
                                            <span className="h-3 w-3 rounded-sm" style={{ background: item.color }} />
                                            <span className="text-sm font-medium text-slate-900">{item.cat}</span>
                                        </div>
                                        <div className="text-sm text-slate-700">
                                            {item.val.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} DA
                                            <span className="text-xs text-slate-500 ml-2">({item.pct}%)</span>
                                        </div>
                                    </div>
                                    <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                                        <div
                                            className="h-2 rounded-full"
                                            style={{
                                                width: `${Math.min(item.pct, 100)}%`,
                                                background: `linear-gradient(135deg, ${item.color}, ${item.color}cc)`
                                            }}
                                        />
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <RecapChart data={trimmed.map((item) => ({ cat: item.cat, val: item.val, pct: item.pct }))} chartType={chartType === 'line' ? 'line' : 'donut'} />
                    )}
                </div>
                <div className="space-y-2">
                    {trimmed.map((item) => (
                        <div key={item.cat} className="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2.5">
                            <div className="flex items-center gap-2">
                                <span className="h-3 w-3 rounded-sm" style={{ background: item.color }} />
                                <span className="text-sm font-semibold text-slate-900">{item.cat}</span>
                            </div>
                            <div className="text-right">
                                <div className="text-sm text-slate-800">{item.val.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} DA</div>
                                <div className="text-xs text-slate-500">{item.pct}%</div>
                            </div>
                        </div>
                    ))}
                    {trimmed.length === 0 && <p className="text-sm text-slate-500">Pas de données</p>}
                </div>
            </div>
        </div>
    )
}

export function RecapDashboard({
    transactions,
    userRole,
    pendingCounts,
    month,
    year,
    openingBalance = 0,
    closingBalance = null,
    periodStatus = 'UNSET',
    currentBalance,
    recapCards = defaultRecapCards
}: {
    transactions: Transaction[]
    userRole: Role
    pendingCounts?: { pendingProof: number; awaitingValidation?: number }
    month?: number
    year?: number
    openingBalance?: number
    closingBalance?: number | null
    periodStatus?: string
    currentBalance?: number
    recapCards?: RecapCardConfig[]
}) {
    const [filters, setFilters] = useState<Filters>({})
    const [periodActionLoading, setPeriodActionLoading] = useState(false)
    const [editingTx, setEditingTx] = useState<EditableTransaction | null>(null)
    const [editSubmitting, setEditSubmitting] = useState(false)
    const [confirmModal, setConfirmModal] = useState(false)
    const [expandedCaisseDays, setExpandedCaisseDays] = useState<string[]>([])

    const effectiveOpening = openingBalance ?? 0
    const computedCurrentBalance =
        currentBalance ??
        effectiveOpening +
            transactions
                .filter((t) => t.category !== 'SOLD OVERTURE' && t.type === 'IN')
                .reduce((s, t) => s + t.amount, 0) -
            transactions
                .filter((t) => t.category !== 'SOLD OVERTURE' && t.type === 'OUT')
                .reduce((s, t) => s + t.amount, 0)

    const options = useMemo(() => {
        const months = new Set<string>()
        const paymentModes = new Set<string>()
        const sections = new Set<string>()
        const categories = new Set<string>()

        transactions.forEach((t) => {
            const d = toBusinessDate(t.date)
            months.add(monthLabels[d.getMonth()])
            paymentModes.add(t.paymentMode)
            sections.add(t.section)
            categories.add(t.category)
        })

        return {
            months: Array.from(months),
            paymentModes: Array.from(paymentModes),
            sections: Array.from(sections),
            categories: Array.from(categories)
        }
    }, [transactions])

    const targetMonth = month ?? new Date().getMonth()
    const targetYear = year ?? new Date().getFullYear()

    const handleCreatePeriod = async () => {
        const openingStr = window.prompt('Solde initial pour ce mois (DA) :')
        if (openingStr === null) return
        const openingVal = Number(openingStr)
        if (Number.isNaN(openingVal)) {
            alert('Montant invalide')
            return
        }
        setPeriodActionLoading(true)
        const res = await fetch('/api/balance-periods', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ month: targetMonth, year: targetYear, openingBalance: openingVal })
        })
        if (res.ok) {
            window.location.reload()
        } else {
            const data = await res.json().catch(() => null)
            alert(data?.error || 'Erreur lors de la crÃ©ation de la pÃ©riode')
            setPeriodActionLoading(false)
        }
    }

    const handleClosePeriod = async () => {
        setConfirmModal(false)
        setPeriodActionLoading(true)
        const res = await fetch('/api/balance-periods/close', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ month: targetMonth, year: targetYear })
        })
        if (res.ok) {
            window.location.reload()
        } else {
            const data = await res.json().catch(() => null)
            alert(data?.error || 'Impossible de clÃ´turer le mois')
            setPeriodActionLoading(false)
        }
    }

    const filtered = useMemo(() => {
        return transactions.filter((t) => {
            if (filters.type && t.type !== filters.type) return false
            if (filters.paymentMode && t.paymentMode !== filters.paymentMode) return false
            if (filters.section && t.section !== filters.section) return false
            if (filters.month) {
                const m = monthLabels[toBusinessDate(t.date).getMonth()]
                if (m !== filters.month) return false
            }
            if (filters.category && t.category !== filters.category) return false
            if (filters.search) {
                const q = filters.search.toLowerCase()
                const hay = `${t.description} ${t.category} ${t.responsable} ${t.recuPar} ${t.section}`.toLowerCase()
                if (!hay.includes(q)) return false
            }
            return true
        })
    }, [transactions, filters])

    const filteredForCalc = useMemo(
        () => filtered.filter((t) => t.category !== 'SOLD OVERTURE'),
        [filtered]
    )

    const sorted = useMemo(() => {
        return [...filtered].sort((a, b) => {
            const dateDiff = toBusinessDate(a.date).getTime() - toBusinessDate(b.date).getTime()
            if (dateDiff !== 0) return dateDiff

            if (isCaisseTransaction(a) !== isCaisseTransaction(b)) {
                return isCaisseTransaction(a) ? -1 : 1
            }

            return a.id.localeCompare(b.id)
        })
    }, [filtered])

    const running = useMemo(() => {
        return sorted.reduce<{ balance: number; items: RunningTransaction[] }>(
            (acc, transaction) => {
                const nextBalance =
                    transaction.category !== 'SOLD OVERTURE'
                        ? acc.balance + (transaction.type === 'IN' ? transaction.amount : -transaction.amount)
                        : acc.balance

                return {
                    balance: nextBalance,
                    items: [...acc.items, { ...transaction, runningBalance: nextBalance }]
                }
            },
            { balance: effectiveOpening, items: [] }
        ).items
    }, [sorted, effectiveOpening])

    const visibleRows = useMemo<VisibleRow[]>(() => {
        const rows: VisibleRow[] = []

        for (const transaction of running) {
            if (!isCaisseTransaction(transaction)) {
                rows.push({ kind: 'transaction', transaction })
                continue
            }

            const dayKey = getDayKey(transaction.date)
            const previous = rows[rows.length - 1]

            if (previous?.kind === 'caisse-day' && previous.dayKey === dayKey) {
                previous.transactions.push(transaction)
                previous.totalIn += transaction.type === 'IN' ? transaction.amount : 0
                previous.totalOut += transaction.type === 'OUT' ? transaction.amount : 0
                previous.runningBalance = transaction.runningBalance
                continue
            }

            rows.push({
                kind: 'caisse-day',
                dayKey,
                monthLabel: monthLabels[toBusinessDate(transaction.date).getMonth()],
                transactions: [transaction],
                totalIn: transaction.type === 'IN' ? transaction.amount : 0,
                totalOut: transaction.type === 'OUT' ? transaction.amount : 0,
                runningBalance: transaction.runningBalance
            })
        }

        return rows
    }, [running])

    const totals = useMemo(() => {
        const totalIn = filteredForCalc.filter((t) => t.type === 'IN').reduce((sum, t) => sum + t.amount, 0)
        const totalOut = filteredForCalc.filter((t) => t.type === 'OUT').reduce((sum, t) => sum + t.amount, 0)
        return {
            totalIn,
            totalOut,
            opening: effectiveOpening,
            balance: effectiveOpening + totalIn - totalOut
        }
    }, [filteredForCalc, effectiveOpening])

    const recapCardTotals = useMemo(() => {
        const baseTransactions = transactions.filter((t) => t.category !== 'SOLD OVERTURE')

        return recapCards.map((card) => ({
            ...card,
            total: baseTransactions
                .filter((transaction) => matchesRecapCardFilter(transaction, card))
                .reduce((sum, transaction) => sum + transaction.amount, 0)
        }))
    }, [transactions, recapCards])

    const inTx = filteredForCalc.filter((t) => t.type === 'IN')
    const outTx = filteredForCalc.filter((t) => t.type === 'OUT')

    const breakdownIn = useMemo(() => buildBreakdown(inTx).map((c, idx) => ({ ...c, color: palette[idx % palette.length] })), [inTx])
    const breakdownOut = useMemo(() => buildBreakdown(outTx).map((c, idx) => ({ ...c, color: palette[idx % palette.length] })), [outTx])

    const [chartType, setChartType] = useState<'donut' | 'line' | 'bars'>('donut')

    const exportCsv = () => {
        if (!filtered.length) return
        const header = ['Date', 'Type', 'Catégorie', 'Description', 'Montant', 'Mode', 'Section', 'Responsable', 'Reçu par']
        const rows = filtered.map((t) => [
            toBusinessDate(t.date).toLocaleDateString('fr-FR'),
            typeLabels[t.type as 'IN' | 'OUT'] || t.type,
            t.category,
            t.description,
            t.amount.toFixed(2),
            t.paymentMode,
            t.section,
            t.responsable,
            t.recuPar
        ])
        const csv = [header, ...rows].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n')
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = 'recap.csv'
        a.click()
        URL.revokeObjectURL(url)
    }

    const resetFilters = () => setFilters({})
    const toggleCaisseDay = (dayKey: string) => {
        setExpandedCaisseDays((current) =>
            current.includes(dayKey) ? current.filter((value) => value !== dayKey) : [...current, dayKey]
        )
    }

    const canEditTransactions = isAdmin(userRole) || userRole === 'ACCOUNTING'
    const periodClosedForUser = periodStatus === 'CLOSED' && userRole !== 'SUPERADMIN'

    const startEdit = (tx: Transaction) => {
        if (!canEditTransactions || periodClosedForUser) return
        setEditingTx(tx as EditableTransaction)
    }

    const submitEdit = async (formData: FormData) => {
        if (!editingTx) return
        setEditSubmitting(true)
        const payload = {
            date: formData.get('date') as string,
            type: formData.get('type') as string,
            category: formData.get('category') as string,
            description: formData.get('description') as string,
            amount: Number(formData.get('amount')),
            paymentMode: formData.get('paymentMode') as string,
            section: formData.get('section') as string,
            responsable: formData.get('responsable') as string,
            recuPar: formData.get('recuPar') as string
        }
        const res = await fetch(`/api/transactions/${editingTx.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        })
        if (res.ok) {
            setEditingTx(null)
            setEditSubmitting(false)
            window.location.reload()
        } else {
            const data = await res.json().catch(() => null)
            alert(data?.error || 'Impossible de mettre Ã  jour la transaction')
            setEditSubmitting(false)
        }
    }

    return (
        <div className="space-y-6">
            <div className="overflow-hidden rounded-[30px] border border-slate-200 bg-[radial-gradient(circle_at_top_left,_rgba(20,184,166,0.14),_transparent_28%),radial-gradient(circle_at_bottom_right,_rgba(245,158,11,0.12),_transparent_22%),linear-gradient(135deg,_rgba(255,255,255,0.98),_rgba(240,249,255,0.98))] px-6 py-6 shadow-sm lg:px-8">
                <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                    <div className="max-w-3xl">
                        <div className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.22em] text-teal-800">
                            <PieChart className="h-3.5 w-3.5" />
                            Recap tresorerie
                        </div>
                        <h1 className="mt-4 text-3xl font-semibold text-slate-900 lg:text-4xl">Recapitulatif de tresorerie</h1>
                        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
                            Vue mensuelle des mouvements, des journees caisse groupees et de l etat de cloture de la periode selectionnee.
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                    {isAdmin(userRole) && (
                        <a
                            href="/recap/new"
                            className="inline-flex items-center gap-2 rounded-2xl bg-[linear-gradient(135deg,_#0f766e,_#0f172a)] px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-teal-900/20 transition hover:translate-y-[-1px]"
                        >
                            + Ajouter une transaction
                        </a>
                    )}
                    <button
                        onClick={exportCsv}
                        className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white/90 px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-white"
                    >
                        <Download className="h-4 w-4" />
                        Export CSV
                    </button>
                </div>
                </div>
            </div>

            {periodStatus === 'UNSET' && isAdmin(userRole) && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-[28px] border border-amber-200 bg-amber-50 p-5 text-amber-900 shadow-sm">
                    <div>
                        <p className="font-semibold">Aucune période trouvée pour ce mois.</p>
                        <p className="text-sm">Créez le solde initial avant d&apos;ajouter des transactions.</p>
                    </div>
                    <button
                        onClick={handleCreatePeriod}
                        disabled={periodActionLoading}
                        className="rounded-2xl bg-amber-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
                    >
                        Définir le solde initial
                    </button>
                </div>
            )}

            <div className="flex flex-wrap items-center gap-3 rounded-[28px] border border-slate-200 bg-white/85 px-5 py-4 shadow-sm">
                <div className="flex items-center gap-2 text-sm text-slate-700">
                    <span className="font-semibold">Mois affiché :</span>
                    <span className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1.5 font-semibold">
                        {(month !== undefined && year !== undefined)
                            ? new Date(year, month, 1).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
                            : 'En cours'}
                    </span>
                </div>
                <div className="flex items-center gap-2 text-sm">
                    {(() => {
                        const currentMonth = month ?? new Date().getMonth()
                        const currentYear = year ?? new Date().getFullYear()
                        const prevDate = new Date(currentYear, currentMonth - 1, 1)
                        const nextDate = new Date(currentYear, currentMonth + 1, 1)
                        const prevHref = `?month=${prevDate.getMonth()}&year=${prevDate.getFullYear()}`
                        const nextHref = `?month=${nextDate.getMonth()}&year=${nextDate.getFullYear()}`
                        return (
                            <>
                                <a
                                    href={prevHref}
                                    className="rounded-full border border-slate-200 px-3 py-1.5 text-slate-700 hover:border-teal-300 hover:text-teal-800"
                                >
                                    Mois précédent
                                </a>
                                <a
                                    href={nextHref}
                                    className="rounded-full border border-slate-200 px-3 py-1.5 text-slate-700 hover:border-teal-300 hover:text-teal-800"
                                >
                                    Mois suivant
                                </a>
                            </>
                        )
                    })()}
                </div>
            </div>

            {pendingCounts && pendingCounts.pendingProof > 0 && (
                <div className="flex flex-wrap gap-3">
                    <span className="inline-flex items-center gap-2 rounded-2xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm font-semibold text-orange-800">
                        <Clock className="h-4 w-4" />
                        {pendingCounts.pendingProof} en attente de preuve
                    </span>
                </div>
            )}

            {isAdmin(userRole) && periodStatus !== 'UNSET' && (
                <div className="flex flex-wrap items-center gap-3 rounded-[28px] border border-slate-200 bg-white/85 p-4 shadow-sm">
                    <span className="text-sm text-slate-700">
                        Statut : <strong>{periodStatus === 'OPEN' ? 'Ouvert' : 'Clôturé'}</strong>  Solde actuel :{' '}
                        <strong>{computedCurrentBalance.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} DA</strong>
                        {periodStatus === 'CLOSED' && closingBalance !== null && (
                            <> Solde de clôture : <strong>{closingBalance.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} DA</strong></>
                        )}
                    </span>
                    {periodStatus === 'OPEN' && (
                        <button
                            onClick={handleClosePeriod}
                            disabled={periodActionLoading}
                            className="rounded-2xl bg-[linear-gradient(135deg,_#0f172a,_#0f766e)] px-4 py-2.5 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-60"
                        >
                            Clôturer le mois
                        </button>
                    )}
                </div>
            )}

            {/* Filters */}
            <div className="rounded-[28px] border border-slate-200 bg-white/92 p-5 shadow-sm space-y-4">
                <div className="flex items-center gap-2 text-slate-700 font-semibold">
                    <Filter className="h-4 w-4 text-teal-700" />
                    Filtres rapides
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                    <FilterGroup label="Type" options={['IN', 'OUT']} value={filters.type} onSelect={(v) => setFilters((f) => ({ ...f, type: v as Filters['type'] }))} display={(v) => typeLabels[v as 'IN' | 'OUT']} />
                    <FilterGroup label="Mois" options={options.months} value={filters.month} onSelect={(v) => setFilters((f) => ({ ...f, month: v }))} />
                    <FilterGroup label="Catégorie" options={options.categories} value={filters.category} onSelect={(v) => setFilters((f) => ({ ...f, category: v }))} />
                    <FilterGroup label="Mode de paiement" options={options.paymentModes} value={filters.paymentMode} onSelect={(v) => setFilters((f) => ({ ...f, paymentMode: v }))} />
                </div>
                <div className="flex flex-wrap items-center gap-3">
                    <div className="relative min-w-[260px] flex-1">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <input
                            type="text"
                            value={filters.search || ''}
                            onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value || undefined }))}
                            className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-4 text-sm text-slate-900 outline-none transition focus:border-teal-400 focus:ring-4 focus:ring-teal-100"
                            placeholder="Recherche (description, responsable, reÃ§u par)..."
                        />
                    </div>
                    <button
                        onClick={resetFilters}
                        className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                    >
                        <RefreshCw className="h-4 w-4" />
                        Réinitialiser
                    </button>
                </div>
            </div>

            {/* Summary + chart */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-[28px] border border-slate-200 bg-[linear-gradient(135deg,_#0f172a,_#1e293b)] p-5 text-white shadow-sm space-y-2">
                    <div className="text-sm font-semibold uppercase tracking-wide">Solde initial</div>
                    <div className="text-3xl font-bold">{totals.opening.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} DA</div>
                    <div className="text-xs text-slate-100 opacity-80">Défini manuellement</div>
                </div>
                <div className="rounded-[28px] border border-emerald-200 bg-emerald-50 p-5 shadow-sm space-y-2">
                    <div className="text-sm font-semibold uppercase tracking-wide">Total des Entrées</div>
                    <div className="text-3xl font-bold text-slate-900">{totals.totalIn.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} DA</div>
                </div>
                <div className="rounded-[28px] border border-rose-200 bg-rose-50 p-5 shadow-sm space-y-2">
                    <div className="text-sm font-semibold uppercase tracking-wide">Total des Sorties</div>
                    <div className="text-3xl font-bold text-slate-900">{totals.totalOut.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} DA</div>
                </div>
                <div className="rounded-[28px] border border-slate-200 bg-white p-5 shadow-sm space-y-2">
                    <div className="text-sm font-semibold uppercase tracking-wide text-slate-600">Solde actuel</div>
                    <div className="text-3xl font-bold text-slate-900">{totals.balance.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} DA</div>
                    <div className="text-xs text-slate-500">
                        Statut :{' '}
                        <span className="font-semibold">
                            {periodStatus === 'OPEN' ? 'Ouvert' : periodStatus === 'CLOSED' ? 'ClÃ´turÃ©' : 'Non dÃ©fini'}
                        </span>
                    </div>
                </div>
                {recapCardTotals.map((card) => (
                    <div key={card.key} className="rounded-[28px] border border-amber-200 bg-amber-50 p-5 shadow-sm space-y-2">
                        <div className="text-sm font-semibold uppercase tracking-wide text-amber-900">{card.title}</div>
                        <div className="text-3xl font-bold text-slate-900">{card.total.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} DA</div>
                        <div className="text-xs text-slate-600">
                            {[card.category || 'Toutes catégories', card.paymentModes.length ? card.paymentModes.join(', ') : 'Tous modes'].join(' / ')}
                        </div>
                    </div>
                ))}
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                <div className="rounded-[28px] border border-slate-200 bg-white/92 p-5 shadow-sm lg:col-span-3">
                    <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2">
                            <PieChart className="h-4 w-4 text-teal-700" />
                            <h3 className="text-lg font-semibold text-slate-900">Mode de paiement</h3>
                        </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        {options.paymentModes.map((mode) => {
                            const total = filtered
                                .filter((t) => t.paymentMode === mode)
                                .reduce((s, t) => s + (t.type === 'IN' ? t.amount : -t.amount), 0)
                            return (
                                <div key={mode} className="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                                    <span className="text-sm font-medium text-slate-800">{mode}</span>
                                    <span className="text-sm text-slate-700">{total.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} DA</span>
                                </div>
                            )
                        })}
                        {!options.paymentModes.length && <p className="text-sm text-slate-500">Aucune donnée</p>}
                    </div>
                </div>
                <div className="lg:col-span-3 grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <ChartBlock title="Entrées par catégorie" data={breakdownIn} chartType={chartType} onChartTypeChange={setChartType} />
                    <ChartBlock title="Sorties par catégorie" data={breakdownOut} chartType={chartType} onChartTypeChange={setChartType} />
                </div>
            </div>

            {/* Table */}
            <div className="overflow-hidden rounded-[28px] border border-slate-200 bg-white/95 shadow-sm">
                <div className="border-b border-slate-200 bg-[linear-gradient(135deg,_rgba(20,184,166,0.08),_rgba(15,23,42,0.02))] px-5 py-4 text-sm text-slate-700">
                    Les transactions issues de la caisse sont regroupees par journee. Ouvrez le detail ou la journee caisse pour verifier chaque operation.
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead className="bg-slate-100/90 text-slate-700 uppercase text-xs font-semibold tracking-wide">
                            <tr>
                                <th className="px-3 py-3 text-left">Ref</th>
                                <th className="px-3 py-3 text-left">Mois</th>
                                <th className="px-3 py-3 text-left">Date</th>
                                <th className="px-3 py-3 text-left">Type</th>
                                <th className="px-3 py-3 text-left">Catégorie</th>
                                <th className="px-3 py-3 text-left">Description</th>
                                <th className="px-3 py-3 text-left">Montant</th>
                                <th className="px-3 py-3 text-left">Mode</th>
                                <th className="px-3 py-3 text-left">Section</th>
                                <th className="px-3 py-3 text-left">Responsable</th>
                                <th className="px-3 py-3 text-left">Reçu par</th>
                                <th className="px-3 py-3 text-left">Solde courant</th>
                                {canEditTransactions && <th className="px-3 py-3 text-left">Actions</th>}
                            </tr>
                        </thead>
                        <tbody>
                            {visibleRows.length === 0 && (
                                <tr>
                                    <td colSpan={canEditTransactions ? 13 : 12} className="px-4 py-10 text-center text-slate-500">
                                        Aucune transaction pour ces filtres.
                                    </td>
                                </tr>
                            )}
                            {visibleRows.flatMap((row, idx) => {
                                if (row.kind === 'transaction') {
                                    const t = row.transaction
                                    const monthLabel = monthLabels[toBusinessDate(t.date).getMonth()]
                                    const isOut = t.type === 'OUT'
                                    const rowColor =
                                        t.status === 'PENDING_PROOF'
                                            ? 'bg-orange-50'
                                            : t.status === 'FINALIZED'
                                                ? 'bg-emerald-50'
                                                : idx % 2 === 0
                                                    ? 'bg-white'
                                                    : 'bg-slate-50'

                                    return [
                                        <tr key={t.id} className={`${rowColor} border-b border-slate-100`}>
                                            <td className="px-3 py-2 text-slate-800">{idx + 1}</td>
                                            <td className="px-3 py-2 text-slate-800">{monthLabel}</td>
                                            <td className="px-3 py-2 text-slate-800">{toBusinessDate(t.date).toLocaleDateString('fr-FR')}</td>
                                            <td className="px-3 py-2">
                                                <span className={`inline-flex px-2 py-1 rounded-full text-xs font-semibold ${isOut ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'}`}>
                                                    {typeLabels[t.type as 'IN' | 'OUT'] || t.type}
                                                </span>
                                            </td>
                                            <td className="px-3 py-2 text-slate-800">{t.category}</td>
                                            <td className="px-3 py-2 text-slate-700">{t.description}</td>
                                            <td className={`px-3 py-2 font-semibold ${isOut ? 'text-red-600' : 'text-green-600'}`}>
                                                {isOut ? '-' : '+'}{t.amount.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} DA
                                            </td>
                                            <td className="px-3 py-2 text-slate-800">{t.paymentMode}</td>
                                            <td className="px-3 py-2 text-slate-800">{t.section}</td>
                                            <td className="px-3 py-2 text-slate-800">{t.responsable || '-'}</td>
                                            <td className="px-3 py-2 text-slate-800">{t.recuPar}</td>
                                            <td className="px-3 py-2 text-slate-900 font-semibold">{t.runningBalance.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} DA</td>
                                            {canEditTransactions && (
                                                <td className="px-3 py-2 text-right">
                                                    <button
                                                        disabled={periodClosedForUser}
                                                        onClick={() => startEdit(t)}
                                                        className="rounded-full border border-transparent px-3 py-1 text-sm font-semibold text-teal-700 hover:border-teal-200 hover:bg-teal-50 disabled:text-slate-400"
                                                    >
                                                        Modifier
                                                    </button>
                                                </td>
                                            )}
                                        </tr>
                                    ]
                                }

                                const isExpanded = expandedCaisseDays.includes(row.dayKey)
                                const dayLabel = new Date(`${row.dayKey}T00:00:00`).toLocaleDateString('fr-FR')
                                const net = row.totalIn - row.totalOut

                                return [
                                    <tr key={`caisse-${row.dayKey}`} className="border-b border-sky-100 bg-sky-50/80">
                                        <td className="px-3 py-3 text-slate-800 font-semibold">{idx + 1}</td>
                                        <td className="px-3 py-3 text-slate-800">{row.monthLabel}</td>
                                        <td className="px-3 py-3 text-slate-800">{dayLabel}</td>
                                        <td className="px-3 py-3">
                                            <span className="inline-flex px-2 py-1 rounded-full text-xs font-semibold bg-sky-100 text-sky-700">
                                                Journee caisse
                                            </span>
                                        </td>
                                        <td className="px-3 py-3 text-slate-800">CAISSE</td>
                                        <td className="px-3 py-3 text-slate-700">
                                            <div className="font-semibold text-slate-900">{row.transactions.length} operation(s)</div>
                                            <div className="text-xs text-slate-500">
                                                Encaissements {row.totalIn.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} DA / Decaissements {row.totalOut.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} DA
                                            </div>
                                        </td>
                                        <td className={`px-3 py-3 font-semibold ${net < 0 ? 'text-red-600' : 'text-green-600'}`}>
                                            {net < 0 ? '' : '+'}{net.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} DA
                                        </td>
                                        <td className="px-3 py-3 text-slate-800">Multiple</td>
                                        <td className="px-3 py-3 text-slate-800">Multiple</td>
                                        <td className="px-3 py-3 text-slate-800">-</td>
                                        <td className="px-3 py-3 text-slate-800">-</td>
                                        <td className="px-3 py-3 text-slate-900 font-semibold">{row.runningBalance.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} DA</td>
                                        {canEditTransactions && (
                                            <td className="px-3 py-3">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <button
                                                        onClick={() => toggleCaisseDay(row.dayKey)}
                                                        className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-white px-3 py-1.5 text-sm font-semibold text-sky-700 hover:bg-sky-100"
                                                    >
                                                        {isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                                                        Details
                                                    </button>
                                                    <a
                                                        href={`/caisse?day=${row.dayKey}`}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                                                    >
                                                        <ExternalLink className="h-4 w-4" />
                                                        Voir journee
                                                    </a>
                                                </div>
                                            </td>
                                        )}
                                    </tr>,
                                    isExpanded ? (
                                        <tr key={`caisse-${row.dayKey}-details`} className="bg-sky-50/40">
                                            <td colSpan={canEditTransactions ? 13 : 12} className="px-4 py-4">
                                                <div className="overflow-hidden rounded-[22px] border border-sky-100 bg-white">
                                                    <div className="overflow-x-auto">
                                                        <table className="w-full text-xs">
                                                            <thead className="bg-slate-50 text-slate-600 uppercase">
                                                                <tr>
                                                                    <th className="px-3 py-2 text-left">Ref</th>
                                                                    <th className="px-3 py-2 text-left">Date</th>
                                                                    <th className="px-3 py-2 text-left">Type</th>
                                                                    <th className="px-3 py-2 text-left">Categorie</th>
                                                                    <th className="px-3 py-2 text-left">Description</th>
                                                                    <th className="px-3 py-2 text-left">Montant</th>
                                                                    <th className="px-3 py-2 text-left">Mode</th>
                                                                    <th className="px-3 py-2 text-left">Section</th>
                                                                    <th className="px-3 py-2 text-left">Responsable</th>
                                                                    <th className="px-3 py-2 text-left">Recu par</th>
                                                                    <th className="px-3 py-2 text-left">Solde</th>
                                                                    {canEditTransactions && <th className="px-3 py-2 text-left">Actions</th>}
                                                                </tr>
                                                            </thead>
                                                                <tbody>
                                                                    {row.transactions.map((transaction, detailIndex) => {
                                                                        const isOut = transaction.type === 'OUT'
                                                                        return (
                                                                            <tr key={transaction.id} className={`${detailIndex % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'} border-b border-slate-100`}>
                                                                                <td className="px-3 py-2 text-slate-800">{detailIndex + 1}</td>
                                                                                <td className="px-3 py-2 text-slate-800">{toBusinessDate(transaction.date).toLocaleDateString('fr-FR')}</td>
                                                                                <td className="px-3 py-2">
                                                                                <span className={`inline-flex px-2 py-1 rounded-full text-[11px] font-semibold ${isOut ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'}`}>
                                                                                    {typeLabels[transaction.type as 'IN' | 'OUT'] || transaction.type}
                                                                                </span>
                                                                            </td>
                                                                            <td className="px-3 py-2 text-slate-800">{transaction.category}</td>
                                                                            <td className="px-3 py-2 text-slate-700">{transaction.description}</td>
                                                                            <td className={`px-3 py-2 font-semibold ${isOut ? 'text-red-600' : 'text-green-600'}`}>
                                                                                {isOut ? '-' : '+'}{transaction.amount.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} DA
                                                                            </td>
                                                                            <td className="px-3 py-2 text-slate-800">{transaction.paymentMode}</td>
                                                                            <td className="px-3 py-2 text-slate-800">{transaction.section}</td>
                                                                            <td className="px-3 py-2 text-slate-800">{transaction.responsable || '-'}</td>
                                                                            <td className="px-3 py-2 text-slate-800">{transaction.recuPar}</td>
                                                                            <td className="px-3 py-2 text-slate-900 font-semibold">{transaction.runningBalance.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} DA</td>
                                                                            {canEditTransactions && (
                                                                                <td className="px-3 py-2 text-right">
                                                                                    <button
                                                                                        disabled={periodClosedForUser}
                                                                                        onClick={() => startEdit(transaction)}
                                                                                        className="rounded-full border border-transparent px-3 py-1 text-sm font-semibold text-teal-700 hover:border-teal-200 hover:bg-teal-50 disabled:text-slate-400"
                                                                                    >
                                                                                        Modifier
                                                                                    </button>
                                                                                </td>
                                                                            )}
                                                                        </tr>
                                                                    )
                                                                })}
                                                            </tbody>
                                                        </table>
                                                    </div>
                                                </div>
                                            </td>
                                        </tr>
                                    ) : null
                                ]
                            })}
                        </tbody>
                    </table>
                </div>
            </div>

            {editingTx && (
                <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50">
                    <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl p-6 space-y-4">
                        <div className="flex items-center justify-between">
                            <h3 className="text-lg font-semibold text-slate-900">Modifier la transaction</h3>
                            <button className="text-slate-500 hover:text-slate-700" onClick={() => setEditingTx(null)}>×</button>
                        </div>
                        <form
                            onSubmit={(e) => {
                                e.preventDefault()
                                const fd = new FormData(e.currentTarget)
                                submitEdit(fd)
                            }}
                            className="space-y-4"
                        >
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-1">Date</label>
                                    <input name="date" type="date" defaultValue={editingTx.date.split('T')[0]} className="w-full border rounded-lg px-3 py-2" required />
                                    <p className="text-xs text-slate-500">La date doit rester dans le même mois.</p>
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-1">Type</label>
                                    <select name="type" defaultValue={editingTx.type} className="w-full border rounded-lg px-3 py-2">
                                        <option value="IN">Entrée</option>
                                        <option value="OUT">Sortie</option>
                                    </select>
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-1">Catégorie</label>
                                    <input name="category" defaultValue={editingTx.category} className="w-full border rounded-lg px-3 py-2" required />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-1">Montant</label>
                                    <input name="amount" type="number" step="0.01" defaultValue={editingTx.amount} className="w-full border rounded-lg px-3 py-2" required />
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-1">Mode de paiement</label>
                                    <input name="paymentMode" defaultValue={editingTx.paymentMode} className="w-full border rounded-lg px-3 py-2" required />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-1">Section</label>
                                    <input name="section" defaultValue={editingTx.section} className="w-full border rounded-lg px-3 py-2" required />
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-1">Responsable (optionnel)</label>
                                    <input name="responsable" defaultValue={editingTx.responsable} className="w-full border rounded-lg px-3 py-2" />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-1">Reçu par</label>
                                    <input name="recuPar" defaultValue={editingTx.recuPar} className="w-full border rounded-lg px-3 py-2" required />
                                </div>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">Description</label>
                                <textarea name="description" defaultValue={editingTx.description} rows={3} className="w-full border rounded-lg px-3 py-2" required />
                            </div>
                            <div className="flex items-center justify-end gap-3">
                                <button type="button" onClick={() => setEditingTx(null)} className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700">Annuler</button>
                                <button type="submit" disabled={editSubmitting} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700 disabled:opacity-60">
                                    Enregistrer
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {confirmModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
                    <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg p-6 space-y-4">
                        <h3 className="text-lg font-semibold text-slate-900">Clôturer le mois</h3>
                        <p className="text-sm text-slate-700">
                            Solde actuel : <strong>{computedCurrentBalance.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} DA</strong>
                        </p>
                        <p className="text-sm text-slate-600">
                            Cette action fige le mois et reporte le solde en &quot;SOLD OVERTURE&quot; sur le mois suivant.
                        </p>
                        <div className="flex items-center justify-end gap-3">
                            <button
                                onClick={() => setConfirmModal(false)}
                                className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700"
                            >
                                Annuler
                            </button>
                            <button
                                onClick={handleClosePeriod}
                                disabled={periodActionLoading}
                                className="px-4 py-2 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-700 disabled:opacity-60"
                            >
                                Confirmer
                            </button>
                        </div>
                    </div>
                </div>
            )}

        </div>
    )
}

function FilterGroup({
    label,
    options,
    value,
    onSelect,
    display
}: {
    label: string
    options: string[]
    value?: string
    onSelect: (v?: string) => void
    display?: (v: string) => string
}) {
    return (
        <div className="flex flex-wrap items-center gap-2 rounded-[22px] border border-slate-200 bg-slate-50 p-3">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-[0.18em]">{label}</span>
            <div className="flex flex-wrap gap-2">
                {options.map((opt) => {
                    const active = value === opt
                    return (
                        <button
                            key={opt}
                            onClick={() => onSelect(active ? undefined : opt)}
                            className={`rounded-full border px-3 py-1.5 text-sm font-semibold transition-all ${active ? 'border-slate-900 bg-slate-900 text-white shadow-sm' : 'border-slate-200 bg-white text-slate-700 hover:border-teal-300 hover:text-teal-800'}`}
                        >
                            {display ? display(opt) : opt}
                        </button>
                    )
                })}
            </div>
        </div>
    )
}
