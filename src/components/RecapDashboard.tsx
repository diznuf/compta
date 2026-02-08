'use client'

import { useMemo, useState } from 'react'
import { Download, Filter, PieChart, RefreshCw, Search, ShieldCheck, Clock } from 'lucide-react'
import { isAdmin } from '@/lib/authz'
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
    createdBy: { name: string }
}
type EditableTransaction = Transaction & { balancePeriodId?: string }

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

export function RecapDashboard({
    transactions,
    userRole,
    pendingCounts,
    month,
    year,
    openingBalance = 0,
    closingBalance = null,
    periodStatus = 'UNSET',
    currentBalance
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
}) {
    const [filters, setFilters] = useState<Filters>({})
    const [periodActionLoading, setPeriodActionLoading] = useState(false)
    const [editingTx, setEditingTx] = useState<EditableTransaction | null>(null)
    const [editSubmitting, setEditSubmitting] = useState(false)
    const [confirmModal, setConfirmModal] = useState(false)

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
            const d = new Date(t.date)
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
                const m = monthLabels[new Date(t.date).getMonth()]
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

    const sorted = useMemo(
        () => [...filtered].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()),
        [filtered]
    )

    const running = useMemo(() => {
        let balance = effectiveOpening
        return sorted.map((t) => {
            if (t.category !== 'SOLD OVERTURE') {
                balance += t.type === 'IN' ? t.amount : -t.amount
            }
            return { ...t, runningBalance: balance }
        })
    }, [sorted, effectiveOpening])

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

    const palette = ['#0ea5e9', '#6366f1', '#22c55e', '#f97316', '#eab308', '#ef4444', '#14b8a6', '#9333ea']

    const buildBreakdown = (list: typeof filtered) => {
        const map = new Map<string, number>()
        list.forEach((t) => {
            map.set(t.category, (map.get(t.category) || 0) + t.amount)
        })
        const entries = Array.from(map.entries())
        const total = entries.reduce((s, [, v]) => s + v, 0) || 1
        return entries
            .map(([cat, val]) => ({ cat, val, pct: Math.round((Math.abs(val) / total) * 1000) / 10 }))
            .sort((a, b) => b.val - a.val)
            .slice(0, 8)
    }

    const inTx = filteredForCalc.filter((t) => t.type === 'IN')
    const outTx = filteredForCalc.filter((t) => t.type === 'OUT')

    const breakdownIn = useMemo(() => buildBreakdown(inTx).map((c, idx) => ({ ...c, color: palette[idx % palette.length] })), [inTx])
    const breakdownOut = useMemo(() => buildBreakdown(outTx).map((c, idx) => ({ ...c, color: palette[idx % palette.length] })), [outTx])

    const [chartType, setChartType] = useState<'donut' | 'line' | 'bars'>('donut')

    const ChartBlock = ({
        title,
        data
    }: {
        title: string
        data: { cat: string; val: number; pct: number; color: string }[]
    }) => {
        const trimmed = data.slice(0, 6)
        return (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
                <div className="flex items-center justify-between mb-3">
                    <h3 className="text-lg font-semibold text-slate-900">{title}</h3>
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                        <button
                            onClick={() => setChartType('donut')}
                            className={`px-2 py-1 rounded-md font-semibold ${chartType === 'donut' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700'}`}
                        >
                            Donut
                        </button>
                        <button
                            onClick={() => setChartType('line')}
                            className={`px-2 py-1 rounded-md font-semibold ${chartType === 'line' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700'}`}
                        >
                            Courbe
                        </button>
                        <button
                            onClick={() => setChartType('bars')}
                            className={`px-2 py-1 rounded-md font-semibold ${chartType === 'bars' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700'}`}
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
                                {trimmed.map((c) => (
                                    <div key={c.cat} className="space-y-1">
                                        <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-2">
                                                <span className="h-3 w-3 rounded-sm" style={{ background: c.color }} />
                                                <span className="text-sm font-medium text-slate-900">{c.cat}</span>
                                            </div>
                                            <div className="text-sm text-slate-700">
                                                {c.val.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} DA
                                                <span className="text-xs text-slate-500 ml-2">({c.pct}%)</span>
                                            </div>
                                        </div>
                                        <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                                            <div
                                                className="h-2 rounded-full"
                                                style={{
                                                    width: `${Math.min(c.pct, 100)}%`,
                                                    background: `linear-gradient(135deg, ${c.color}, ${c.color}cc)`
                                                }}
                                            />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <RecapChart
                                data={trimmed.map(({ color, ...rest }) => rest)}
                                chartType={chartType === 'line' ? 'line' : 'donut'}
                            />
                        )}
                    </div>
                    <div className="space-y-2">
                        {trimmed.map((c) => (
                            <div key={c.cat} className="flex items-center justify-between border border-slate-200 rounded-lg px-3 py-2">
                                <div className="flex items-center gap-2">
                                    <span className="h-3 w-3 rounded-sm" style={{ background: c.color }} />
                                    <span className="text-sm font-semibold text-slate-900">{c.cat}</span>
                                </div>
                                <div className="text-right">
                                    <div className="text-sm text-slate-800">{c.val.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} DA</div>
                                    <div className="text-xs text-slate-500">{c.pct}%</div>
                                </div>
                            </div>
                        ))}
                        {trimmed.length === 0 && <p className="text-sm text-slate-500">Pas de données</p>}
                    </div>
                </div>
            </div>
        )
    }

    const exportCsv = () => {
        if (!filtered.length) return
        const header = ['Date', 'Type', 'Catégorie', 'Description', 'Montant', 'Mode', 'Section', 'Responsable', 'Reçu par']
        const rows = filtered.map((t) => [
            new Date(t.date).toLocaleDateString('fr-FR'),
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
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                <div>
                    <h1 className="text-3xl font-bold text-slate-900">Récapitulatif de trésorerie</h1>
                    <p className="text-slate-600 mt-1">Récapitulatif des transactions de trésorerie pour le mois sélectionné.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    {(isAdmin(userRole) || userRole === 'CASHDESK') && (
                        <a
                            href="/recap/new"
                            className="inline-flex items-center gap-2 bg-gradient-to-r from-blue-600 to-indigo-600 text-white px-4 py-2.5 rounded-lg font-semibold hover:from-blue-700 hover:to-indigo-700 transition-all shadow-lg hover:shadow-xl"
                        >
                            + Ajouter une transaction
                        </a>
                    )}
                    <button
                        onClick={exportCsv}
                        className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 text-slate-700 font-medium hover:bg-slate-50"
                    >
                        <Download className="h-4 w-4" />
                        Export CSV
                    </button>
                </div>
            </div>

            {periodStatus === 'UNSET' && isAdmin(userRole) && (
                <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <p className="font-semibold">Aucune période trouvée pour ce mois.</p>
                        <p className="text-sm">Créez le solde initial avant d'ajouter des transactions.</p>
                    </div>
                    <button
                        onClick={handleCreatePeriod}
                        disabled={periodActionLoading}
                        className="px-4 py-2 rounded-lg bg-amber-600 text-white font-semibold hover:bg-amber-700 disabled:opacity-60"
                    >
                        Définir le solde initial
                    </button>
                </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2 text-sm text-slate-700">
                    <span className="font-semibold">Mois affiché :</span>
                    <span className="inline-flex items-center gap-2 rounded-lg bg-slate-100 px-3 py-1 font-semibold">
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
                                    className="px-3 py-1 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
                                >
                                    Mois précédent
                                </a>
                                <a
                                    href={nextHref}
                                    className="px-3 py-1 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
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
                    <span className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-orange-100 text-orange-800 text-sm font-semibold">
                        <Clock className="h-4 w-4" />
                        {pendingCounts.pendingProof} en attente de preuve
                    </span>
                </div>
            )}

            {isAdmin(userRole) && periodStatus !== 'UNSET' && (
                <div className="flex flex-wrap items-center gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3">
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
                            className="px-4 py-2 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-700 disabled:opacity-60"
                        >
                            Clôturer le mois
                        </button>
                    )}
                </div>
            )}

            {/* Filters */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 space-y-3">
                <div className="flex items-center gap-2 text-slate-700 font-semibold">
                    <Filter className="h-4 w-4" />
                    Filtres rapides
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                    <FilterGroup label="Type" options={['IN', 'OUT']} value={filters.type} onSelect={(v) => setFilters((f) => ({ ...f, type: v as Filters['type'] }))} display={(v) => typeLabels[v as 'IN' | 'OUT']} />
                    <FilterGroup label="Mois" options={options.months} value={filters.month} onSelect={(v) => setFilters((f) => ({ ...f, month: v }))} />
                    <FilterGroup label="Catégorie" options={options.categories} value={filters.category} onSelect={(v) => setFilters((f) => ({ ...f, category: v }))} />
                    <FilterGroup label="Mode de paiement" options={options.paymentModes} value={filters.paymentMode} onSelect={(v) => setFilters((f) => ({ ...f, paymentMode: v }))} />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <input
                            type="text"
                            value={filters.search || ''}
                            onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value || undefined }))}
                            className="pl-9 pr-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                            placeholder="Recherche (description, responsable, reÃ§u par)..."
                        />
                    </div>
                    <button
                        onClick={resetFilters}
                        className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 text-slate-700 text-sm hover:bg-slate-50"
                    >
                        <RefreshCw className="h-4 w-4" />
                        Réinitialiser
                    </button>
                </div>
            </div>

            {/* Summary + chart */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-gradient-to-r from-slate-600 to-slate-800 text-white rounded-xl shadow-lg p-5 space-y-2">
                    <div className="text-sm font-semibold uppercase tracking-wide">Solde initial</div>
                    <div className="text-3xl font-bold">{totals.opening.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} DA</div>
                    <div className="text-xs text-slate-100 opacity-80">Défini manuellement</div>
                </div>
                <div className="bg-gradient-to-r from-sky-500 to-indigo-600 text-white rounded-xl shadow-lg p-5 space-y-2">
                    <div className="text-sm font-semibold uppercase tracking-wide">Total des Entrées</div>
                    <div className="text-3xl font-bold">{totals.totalIn.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} DA</div>
                </div>
                <div className="bg-gradient-to-r from-rose-500 to-orange-500 text-white rounded-xl shadow-lg p-5 space-y-2">
                    <div className="text-sm font-semibold uppercase tracking-wide">Total des Sorties</div>
                    <div className="text-3xl font-bold">{totals.totalOut.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} DA</div>
                </div>
                <div className="bg-gradient-to-r from-emerald-500 to-cyan-600 text-white rounded-xl shadow-lg p-5 space-y-2">
                    <div className="text-sm font-semibold uppercase tracking-wide">Solde actuel</div>
                    <div className="text-3xl font-bold">{totals.balance.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} DA</div>
                    <div className="text-xs text-white/80">
                        Statut :{' '}
                        <span className="font-semibold">
                            {periodStatus === 'OPEN' ? 'Ouvert' : periodStatus === 'CLOSED' ? 'ClÃ´turÃ©' : 'Non dÃ©fini'}
                        </span>
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 lg:col-span-3">
                    <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2">
                            <PieChart className="h-4 w-4 text-blue-600" />
                            <h3 className="text-lg font-semibold text-slate-900">Mode de paiement</h3>
                        </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        {options.paymentModes.map((mode) => {
                            const total = filtered
                                .filter((t) => t.paymentMode === mode)
                                .reduce((s, t) => s + (t.type === 'IN' ? t.amount : -t.amount), 0)
                            return (
                                <div key={mode} className="flex items-center justify-between border border-slate-200 rounded-lg px-3 py-2 bg-slate-50">
                                    <span className="text-sm font-medium text-slate-800">{mode}</span>
                                    <span className="text-sm text-slate-700">{total.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} DA</span>
                                </div>
                            )
                        })}
                        {!options.paymentModes.length && <p className="text-sm text-slate-500">Aucune donnée</p>}
                    </div>
                </div>
                <div className="lg:col-span-3 grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <ChartBlock title="Entrées par catégorie" data={breakdownIn} />
                    <ChartBlock title="Sorties par catégorie" data={breakdownOut} />
                </div>
            </div>

            {/* Table */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead className="bg-slate-100 text-slate-700 uppercase text-xs font-semibold tracking-wide">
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
                            {running.length === 0 && (
                                <tr>
                                    <td colSpan={12} className="px-4 py-10 text-center text-slate-500">
                                        Aucune transaction pour ces filtres.
                                    </td>
                                </tr>
                            )}
            {running.map((t, idx) => {
                const month = monthLabels[new Date(t.date).getMonth()]
                const isOut = t.type === 'OUT'
                const rowColor =
                    t.status === 'PENDING_PROOF' ? 'bg-orange-50' :
                        t.status === 'FINALIZED' ? 'bg-emerald-50' :
                            idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'
                return (
                    <tr key={t.id} className={rowColor}>
                        <td className="px-3 py-2 text-slate-800">{idx + 1}</td>
                        <td className="px-3 py-2 text-slate-800">{month}</td>
                        <td className="px-3 py-2 text-slate-800">{new Date(t.date).toLocaleDateString('fr-FR')}</td>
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
                        <td className="px-3 py-2 text-slate-800">{t.responsable}</td>
                        <td className="px-3 py-2 text-slate-800">{t.recuPar}</td>
                        <td className="px-3 py-2 text-slate-900 font-semibold">{t.runningBalance.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} DA</td>
                        {canEditTransactions && (
                            <td className="px-3 py-2 text-right">
                                <button
                                    disabled={periodClosedForUser}
                                    onClick={() => startEdit(t)}
                                    className="text-blue-600 hover:text-blue-800 text-sm font-semibold disabled:text-slate-400"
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
                                    <label className="block text-sm font-medium text-slate-700 mb-1">Responsable</label>
                                    <input name="responsable" defaultValue={editingTx.responsable} className="w-full border rounded-lg px-3 py-2" required />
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
                            Cette action fige le mois et reporte le solde en "SOLD OVERTURE" sur le mois suivant.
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

            {confirmModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
                    <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg p-6 space-y-4">
                        <h3 className="text-lg font-semibold text-slate-900">Clôturer le mois</h3>
                        <p className="text-sm text-slate-700">
                            Solde actuel : <strong>{computedCurrentBalance.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} DA</strong>
                        </p>
                        <p className="text-sm text-slate-600">
                            Cette action fige le mois et reporte le solde en "SOLD OVERTURE" sur le mois suivant.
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
        <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-500 uppercase">{label}</span>
            <div className="flex flex-wrap gap-2">
                {options.map((opt) => {
                    const active = value === opt
                    return (
                        <button
                            key={opt}
                            onClick={() => onSelect(active ? undefined : opt)}
                            className={`px-3 py-1.5 rounded-lg text-sm font-semibold transition-all border ${active ? 'bg-blue-600 text-white border-blue-600 shadow-md' : 'border-slate-200 text-slate-700 hover:border-blue-300 hover:text-blue-700'}`}
                        >
                            {display ? display(opt) : opt}
                        </button>
                    )
                })}
            </div>
        </div>
    )
}
