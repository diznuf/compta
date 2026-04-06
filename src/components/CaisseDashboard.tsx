'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { CheckCircle2, Clock3, Printer, RotateCcw, Send } from 'lucide-react'
import { isAdmin } from '@/lib/authz'
import { dayKeyToDate, movementLabel, moveDay, toDayKey } from '@/lib/caisse'

type Role = Parameters<typeof isAdmin>[0]

type DaySummary = {
    id: string
    day: string
    status: string
    openingBalance: number
    closingBalance: number | null
    movementCount: number
    totalIn: number
    totalOut: number
}

type Movement = {
    id: string
    date: string
    category: string
    responsable: string
    recuPar: string
    paymentMode: string
    section: string
    amount: number
    description: string
    type: string
    recapTransaction: { id: string } | null
    countsInBalance: boolean
}

type DayDetails = {
    id: string
    day: string
    status: string
    openingBalance: number
    closingBalance: number | null
    printedAt: string | null
    correctionReason: string | null
    movements: Movement[]
}

type MovementForm = {
    date: string
    type: 'IN' | 'OUT'
    category: string
    description: string
    amount: string
    paymentMode: string
    section: string
    responsable: string
    recuPar: string
}

type FormOptions = {
    categories: string[]
    paymentModes: string[]
    sections: string[]
}

function initialMovementForm(selectedDayKey: string, formOptions: FormOptions): MovementForm {
    return {
        date: selectedDayKey,
        type: 'IN',
        category: formOptions.categories[0] ?? '',
        description: '',
        amount: '',
        paymentMode: formOptions.paymentModes[0] ?? '',
        section: formOptions.sections[0] ?? '',
        responsable: '',
        recuPar: ''
    }
}

function withCurrentOption(options: string[], current: string) {
    if (!current || options.includes(current)) return options
    return [current, ...options]
}

function dayStatusMeta(status: string) {
    if (status === 'OPEN') return { label: 'Ouverte', className: 'bg-blue-100 text-blue-700' }
    if (status === 'SUBMITTED') return { label: 'Soumise', className: 'bg-amber-100 text-amber-700' }
    if (status === 'RETURNED_FOR_CORRECTION') return { label: 'Retour correction', className: 'bg-rose-100 text-rose-700' }
    if (status === 'VALIDATED') return { label: 'Validee', className: 'bg-emerald-100 text-emerald-700' }
    return { label: status, className: 'bg-slate-100 text-slate-700' }
}

function formatDayLabel(day: string) {
    return new Date(`${day}T00:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })
}

function formatMoney(amount: number) {
    return `${amount.toFixed(2)} DA`
}

function formatDateTime(value: string | null) {
    if (!value) return '-'
    return new Date(value).toLocaleString('fr-FR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    })
}

export function CaisseDashboard({
    userRole,
    currentUserName,
    selectedDayKey,
    days,
    currentDay,
    formOptions,
    defaultOpeningBalance
}: {
    userRole: Role
    currentUserName: string
    selectedDayKey: string
    days: DaySummary[]
    currentDay: DayDetails | null
    formOptions: FormOptions
    defaultOpeningBalance: number
}) {
    const [loadingAction, setLoadingAction] = useState<string | null>(null)
    const [editingMovementId, setEditingMovementId] = useState<string | null>(null)
    const [movementForm, setMovementForm] = useState<MovementForm>(() => initialMovementForm(selectedDayKey, formOptions))

    const isAdminUser = isAdmin(userRole)
    const canEditDay = !!currentDay && currentDay.status !== 'VALIDATED' && (userRole === 'CASHDESK' || isAdminUser)
    const canSubmitDay = canEditDay
    const canReturnDay = !!currentDay && currentDay.status !== 'VALIDATED' && isAdminUser
    const canValidateDay = !!currentDay && currentDay.status === 'SUBMITTED' && isAdminUser
    const todayDayKey = toDayKey(new Date())
    const canCreateSelectedDay = selectedDayKey === todayDayKey
    const hasAllMovementOptions = formOptions.categories.length > 0 && formOptions.paymentModes.length > 0 && formOptions.sections.length > 0

    const orderedMovements = useMemo(() => {
        if (!currentDay) return []
        return [...currentDay.movements].sort((a, b) => dayKeyToDate(a.date).getTime() - dayKeyToDate(b.date).getTime())
    }, [currentDay])

    const totals = useMemo(() => {
        const totalIn = orderedMovements.filter((m) => m.countsInBalance && m.type === 'IN').reduce((s, m) => s + m.amount, 0)
        const totalOut = orderedMovements.filter((m) => m.countsInBalance && m.type === 'OUT').reduce((s, m) => s + m.amount, 0)
        const opening = currentDay?.openingBalance ?? 0
        return { opening, totalIn, totalOut, closing: opening + totalIn - totalOut }
    }, [orderedMovements, currentDay])

    const running = useMemo(() => {
        if (!currentDay) return []
        return orderedMovements.reduce<Array<Movement & { runningBalance: number }>>((acc, m) => {
            const prev = acc.length ? acc[acc.length - 1].runningBalance : currentDay.openingBalance
            const next = !m.countsInBalance ? prev : prev + (m.type === 'IN' ? m.amount : -m.amount)
            acc.push({ ...m, runningBalance: next })
            return acc
        }, [])
    }, [orderedMovements, currentDay])

    const paymentModeBreakdown = useMemo(() => {
        const groups = new Map<string, {
            paymentMode: string
            entryCount: number
            totalIn: number
            totalOut: number
            countsInBalance: boolean
        }>()

        for (const movement of orderedMovements) {
            const existing = groups.get(movement.paymentMode) ?? {
                paymentMode: movement.paymentMode,
                entryCount: 0,
                totalIn: 0,
                totalOut: 0,
                countsInBalance: movement.countsInBalance
            }

            existing.entryCount += 1
            existing.countsInBalance = existing.countsInBalance || movement.countsInBalance

            if (movement.type === 'IN') {
                existing.totalIn += movement.amount
            } else {
                existing.totalOut += movement.amount
            }

            groups.set(movement.paymentMode, existing)
        }

        return Array.from(groups.values())
            .sort((a, b) => a.paymentMode.localeCompare(b.paymentMode, 'fr'))
            .map((row) => ({
                ...row,
                net: row.totalIn - row.totalOut
            }))
    }, [orderedMovements])

    const categoryOptions = useMemo(() => withCurrentOption(formOptions.categories, movementForm.category), [formOptions.categories, movementForm.category])
    const paymentModeOptions = useMemo(() => withCurrentOption(formOptions.paymentModes, movementForm.paymentMode), [formOptions.paymentModes, movementForm.paymentMode])
    const sectionOptions = useMemo(() => withCurrentOption(formOptions.sections, movementForm.section), [formOptions.sections, movementForm.section])

    const prevDay = moveDay(selectedDayKey, -1)
    const nextDay = moveDay(selectedDayKey, 1)

    const createDay = async () => {
        if (!canCreateSelectedDay) return
        setLoadingAction('create-day')
        const res = await fetch('/api/caisse/days', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ day: selectedDayKey })
        })
        if (res.ok) {
            window.location.reload()
            return
        }
        const data = await res.json().catch(() => null)
        alert(data?.error || 'Impossible de creer la journee')
        setLoadingAction(null)
    }

    const startEditMovement = (m: Movement) => {
        setEditingMovementId(m.id)
        setMovementForm({
            date: m.date.slice(0, 10),
            type: m.type === 'IN' ? 'IN' : 'OUT',
            category: m.category,
            description: m.description,
            amount: String(m.amount),
            paymentMode: m.paymentMode,
            section: m.section,
            responsable: m.responsable,
            recuPar: m.recuPar
        })
    }

    const resetMovementForm = () => {
        setEditingMovementId(null)
        setMovementForm(initialMovementForm(selectedDayKey, formOptions))
    }

    const saveMovement = async () => {
        if (!currentDay) return
        if (!hasAllMovementOptions) {
            alert('Options manquantes. Configurez categories, modes de paiement et sections.')
            return
        }
        if (!movementForm.category || !movementForm.paymentMode || !movementForm.section) {
            alert('Categorie, mode de paiement et section sont obligatoires.')
            return
        }
        setLoadingAction('save-movement')
        const payload = { ...movementForm, amount: Number(movementForm.amount), date: movementForm.date }
        const endpoint = editingMovementId ? `/api/caisse/movements/${editingMovementId}` : `/api/caisse/days/${currentDay.id}/movements`
        const method = editingMovementId ? 'PATCH' : 'POST'
        const res = await fetch(endpoint, {
            method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        })
        if (res.ok) {
            window.location.reload()
            return
        }
        const data = await res.json().catch(() => null)
        alert(data?.error || 'Impossible de sauvegarder le mouvement')
        setLoadingAction(null)
    }

    const deleteMovement = async (movement: Movement) => {
        if (!window.confirm('Supprimer ce mouvement ?')) return
        setLoadingAction(`delete-${movement.id}`)
        const res = await fetch(`/api/caisse/movements/${movement.id}`, { method: 'DELETE' })
        if (res.ok) {
            window.location.reload()
            return
        }
        const data = await res.json().catch(() => null)
        alert(data?.error || 'Impossible de supprimer le mouvement')
        setLoadingAction(null)
    }

    const submitSimpleAction = async (name: string, endpoint: string, body?: unknown) => {
        setLoadingAction(name)
        const res = await fetch(endpoint, {
            method: 'POST',
            headers: body ? { 'Content-Type': 'application/json' } : undefined,
            body: body ? JSON.stringify(body) : undefined
        })
        if (res.ok) {
            if (name === 'print') window.print()
            window.location.reload()
            return
        }
        const data = await res.json().catch(() => null)
        alert(data?.error || 'Operation impossible')
        setLoadingAction(null)
    }

    return (
        <div className="space-y-6">
            {currentDay && (
                <section className="hidden print:block space-y-6 text-black">
                    <div className="border-b-2 border-slate-900 pb-4">
                        <div className="flex items-start justify-between gap-6">
                            <div>
                                <h1 className="text-2xl font-bold uppercase tracking-wide">Journal de caisse</h1>
                                <p className="mt-2 text-sm">Journee: {formatDayLabel(currentDay.day)}</p>
                                <p className="text-sm">Statut: {dayStatusMeta(currentDay.status).label}</p>
                            </div>
                            <div className="text-right text-sm">
                                <p>Date impression: {formatDateTime(currentDay.printedAt)}</p>
                                <p>Imprime par: {currentUserName}</p>
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-5 gap-3">
                        <div className="rounded-lg border border-slate-300 p-3">
                            <div className="text-[11px] uppercase tracking-wide text-slate-500">Solde initial</div>
                            <div className="mt-2 text-lg font-bold">{formatMoney(totals.opening)}</div>
                        </div>
                        <div className="rounded-lg border border-slate-300 p-3">
                            <div className="text-[11px] uppercase tracking-wide text-slate-500">Encaissement</div>
                            <div className="mt-2 text-lg font-bold text-emerald-700">{formatMoney(totals.totalIn)}</div>
                        </div>
                        <div className="rounded-lg border border-slate-300 p-3">
                            <div className="text-[11px] uppercase tracking-wide text-slate-500">Decaissement</div>
                            <div className="mt-2 text-lg font-bold text-rose-700">{formatMoney(totals.totalOut)}</div>
                        </div>
                        <div className="rounded-lg border border-slate-300 p-3">
                            <div className="text-[11px] uppercase tracking-wide text-slate-500">Solde cloture</div>
                            <div className="mt-2 text-lg font-bold text-indigo-700">{formatMoney(totals.closing)}</div>
                        </div>
                        <div className="rounded-lg border border-slate-300 p-3">
                            <div className="text-[11px] uppercase tracking-wide text-slate-500">Ecritures</div>
                            <div className="mt-2 text-lg font-bold">{running.length}</div>
                        </div>
                    </div>

                    <div>
                        <h2 className="text-lg font-semibold">Statistiques par mode de paiement</h2>
                        <table className="mt-3 w-full border-collapse text-sm">
                            <thead>
                                <tr className="bg-slate-100">
                                    <th className="border border-slate-300 px-3 py-2 text-left">Mode</th>
                                    <th className="border border-slate-300 px-3 py-2 text-right">Ecritures</th>
                                    <th className="border border-slate-300 px-3 py-2 text-right">Encaissement</th>
                                    <th className="border border-slate-300 px-3 py-2 text-right">Decaissement</th>
                                    <th className="border border-slate-300 px-3 py-2 text-right">Net</th>
                                    <th className="border border-slate-300 px-3 py-2 text-center">Compte caisse</th>
                                </tr>
                            </thead>
                            <tbody>
                                {paymentModeBreakdown.map((row) => (
                                    <tr key={row.paymentMode}>
                                        <td className="border border-slate-300 px-3 py-2 font-medium">{row.paymentMode}</td>
                                        <td className="border border-slate-300 px-3 py-2 text-right">{row.entryCount}</td>
                                        <td className="border border-slate-300 px-3 py-2 text-right text-emerald-700">{formatMoney(row.totalIn)}</td>
                                        <td className="border border-slate-300 px-3 py-2 text-right text-rose-700">{formatMoney(row.totalOut)}</td>
                                        <td className="border border-slate-300 px-3 py-2 text-right font-semibold">{formatMoney(row.net)}</td>
                                        <td className="border border-slate-300 px-3 py-2 text-center">{row.countsInBalance ? 'Oui' : 'Non'}</td>
                                    </tr>
                                ))}
                                {paymentModeBreakdown.length === 0 && (
                                    <tr>
                                        <td colSpan={6} className="border border-slate-300 px-3 py-6 text-center text-slate-500">Aucune operation.</td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>

                    <div>
                        <h2 className="text-lg font-semibold">Detail des ecritures</h2>
                        <table className="mt-3 w-full border-collapse text-xs">
                            <thead>
                                <tr className="bg-slate-100">
                                    <th className="border border-slate-300 px-2 py-2 text-left">#</th>
                                    <th className="border border-slate-300 px-2 py-2 text-left">Date</th>
                                    <th className="border border-slate-300 px-2 py-2 text-left">Type</th>
                                    <th className="border border-slate-300 px-2 py-2 text-left">Categorie</th>
                                    <th className="border border-slate-300 px-2 py-2 text-left">Reference</th>
                                    <th className="border border-slate-300 px-2 py-2 text-left">Mode</th>
                                    <th className="border border-slate-300 px-2 py-2 text-right">Montant</th>
                                    <th className="border border-slate-300 px-2 py-2 text-right">Solde</th>
                                </tr>
                            </thead>
                            <tbody>
                                {running.map((movement, idx) => (
                                    <tr key={movement.id}>
                                        <td className="border border-slate-300 px-2 py-2">{idx + 1}</td>
                                        <td className="border border-slate-300 px-2 py-2">{dayKeyToDate(movement.date).toLocaleDateString('fr-FR')}</td>
                                        <td className="border border-slate-300 px-2 py-2">{movementLabel(movement.type)}</td>
                                        <td className="border border-slate-300 px-2 py-2">{movement.category}</td>
                                        <td className="border border-slate-300 px-2 py-2">{movement.description || '-'}</td>
                                        <td className="border border-slate-300 px-2 py-2">{movement.paymentMode}</td>
                                        <td className={`border border-slate-300 px-2 py-2 text-right font-semibold ${movement.type === 'IN' ? 'text-emerald-700' : 'text-rose-700'}`}>
                                            {movement.type === 'IN' ? '+' : '-'}{formatMoney(movement.amount)}
                                        </td>
                                        <td className="border border-slate-300 px-2 py-2 text-right font-semibold">{formatMoney(movement.runningBalance)}</td>
                                    </tr>
                                ))}
                                {running.length === 0 && (
                                    <tr>
                                        <td colSpan={8} className="border border-slate-300 px-2 py-6 text-center text-slate-500">Aucune ecriture pour cette journee.</td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </section>
            )}

            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 print:hidden">
                <div>
                    <h1 className="text-3xl font-bold text-slate-900">Caisse</h1>
                    <p className="text-slate-600 mt-1">Saisie journaliere des encaissements et decaissements.</p>
                </div>
                <div className="flex gap-2">
                    <Link href={`?day=${prevDay}`} className="px-3 py-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50">Jour precedent</Link>
                    <Link href={`?day=${nextDay}`} className="px-3 py-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50">Jour suivant</Link>
                </div>
            </div>

            <div className="text-sm text-slate-700 print:hidden">
                <span className="font-semibold">Jour selectionne: </span>{formatDayLabel(selectedDayKey)}
            </div>

            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 print:hidden">
                <h2 className="text-lg font-semibold text-slate-900 mb-2">Jours du mois</h2>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead className="bg-slate-100 text-slate-700 text-xs uppercase font-semibold">
                            <tr>
                                <th className="px-3 py-2 text-left">Jour</th>
                                <th className="px-3 py-2 text-left">Statut</th>
                                <th className="px-3 py-2 text-right">Mouv.</th>
                                <th className="px-3 py-2 text-right">Entrees</th>
                                <th className="px-3 py-2 text-right">Sorties</th>
                            </tr>
                        </thead>
                        <tbody>
                            {days.length === 0 && <tr><td colSpan={5} className="px-3 py-6 text-center text-slate-500">Aucune journee pour ce mois.</td></tr>}
                            {days.map((d) => (
                                <tr key={d.id} className={d.day === selectedDayKey ? 'bg-blue-50' : ''}>
                                    <td className="px-3 py-2"><Link href={`?day=${d.day}`} className="text-blue-700 hover:text-blue-900 font-semibold">{d.day}</Link></td>
                                    <td className="px-3 py-2"><span className={`inline-flex px-2 py-1 rounded-full text-xs font-semibold ${dayStatusMeta(d.status).className}`}>{dayStatusMeta(d.status).label}</span></td>
                                    <td className="px-3 py-2 text-right">{d.movementCount}</td>
                                    <td className="px-3 py-2 text-right text-emerald-700">+{d.totalIn.toFixed(2)}</td>
                                    <td className="px-3 py-2 text-right text-rose-700">-{d.totalOut.toFixed(2)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            {!currentDay && (
                <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
                    <h2 className="text-xl font-semibold text-slate-900">Aucune journee pour cette date</h2>
                    {canCreateSelectedDay ? (
                        <div className="mt-4 space-y-3">
                            <p className="text-sm text-slate-600">
                                Le solde initial est fixe par l&apos;option admin caisse: {defaultOpeningBalance.toFixed(2)} DA.
                            </p>
                            <button onClick={createDay} disabled={loadingAction === 'create-day'} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700 disabled:opacity-60">Creer la journee</button>
                        </div>
                    ) : (
                        <p className="mt-4 text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                            Nouvelle journee autorisee uniquement pour la date du jour ({todayDayKey}).
                        </p>
                    )}
                </div>
            )}

            {currentDay && (
                <>
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4 print:hidden">
                        <div className="bg-slate-800 text-white rounded-xl p-4"><div className="text-xs uppercase">Solde initial</div><div className="text-2xl font-bold">{totals.opening.toFixed(2)} DA</div></div>
                        <div className="bg-emerald-600 text-white rounded-xl p-4"><div className="text-xs uppercase">Encaissement</div><div className="text-2xl font-bold">{totals.totalIn.toFixed(2)} DA</div></div>
                        <div className="bg-rose-600 text-white rounded-xl p-4"><div className="text-xs uppercase">Decaissement</div><div className="text-2xl font-bold">{totals.totalOut.toFixed(2)} DA</div></div>
                        <div className="bg-indigo-600 text-white rounded-xl p-4"><div className="text-xs uppercase">Solde final</div><div className="text-2xl font-bold">{totals.closing.toFixed(2)} DA</div></div>
                    </div>

                    <p className="text-xs text-slate-500 print:hidden">
                        Le solde caisse, les encaissements et les decaissements ne comptent que les modes Especes et PRE FACTURE.
                    </p>

                    <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 flex flex-wrap gap-2 items-center print:hidden">
                        <span className={`inline-flex px-3 py-1 rounded-full text-xs font-semibold ${dayStatusMeta(currentDay.status).className}`}>{dayStatusMeta(currentDay.status).label}</span>
                        {currentDay.printedAt && <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold bg-sky-100 text-sky-700"><Printer className="h-3 w-3" /> Imprime</span>}
                        {currentDay.correctionReason && <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold bg-rose-100 text-rose-700"><RotateCcw className="h-3 w-3" /> {currentDay.correctionReason}</span>}
                        <div className="ml-auto flex flex-wrap gap-2">
                            {canSubmitDay && <button onClick={() => submitSimpleAction('print', `/api/caisse/days/${currentDay.id}/print`)} disabled={loadingAction === 'print'} className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-300 text-slate-700 text-sm hover:bg-slate-50 disabled:opacity-60"><Printer className="h-4 w-4" /> Imprimer</button>}
                            {canSubmitDay && <button onClick={() => submitSimpleAction('submit', `/api/caisse/days/${currentDay.id}/submit`)} disabled={loadingAction === 'submit'} className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-amber-600 text-white text-sm font-semibold hover:bg-amber-700 disabled:opacity-60"><Send className="h-4 w-4" /> Fin de journee</button>}
                            {canReturnDay && <button onClick={() => { const reason = window.prompt('Raison du retour'); if (reason) void submitSimpleAction('return', `/api/caisse/days/${currentDay.id}/return`, { reason }) }} disabled={loadingAction === 'return'} className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-rose-600 text-white text-sm font-semibold hover:bg-rose-700 disabled:opacity-60"><RotateCcw className="h-4 w-4" /> Retour correction</button>}
                            {canValidateDay && <button onClick={() => { if (window.confirm('Valider cette journee ?')) void submitSimpleAction('validate', `/api/caisse/days/${currentDay.id}/validate`) }} disabled={loadingAction === 'validate'} className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-60"><CheckCircle2 className="h-4 w-4" /> Valider journee</button>}
                        </div>
                    </div>

                    {canEditDay && (
                        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 space-y-3 print:hidden">
                            <h3 className="text-lg font-semibold text-slate-900">{editingMovementId ? 'Modifier un mouvement' : 'Ajouter un mouvement'}</h3>
                            {!hasAllMovementOptions && (
                                <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                                    Options incompletes. Configurez Categories, Modes de paiement et Sections avant la saisie.
                                </p>
                            )}
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                                <input type="date" value={movementForm.date} onChange={(e) => setMovementForm((v) => ({ ...v, date: e.target.value }))} className="border border-slate-300 rounded-lg px-3 py-2" />
                                <select value={movementForm.type} onChange={(e) => setMovementForm((v) => ({ ...v, type: e.target.value as 'IN' | 'OUT' }))} className="border border-slate-300 rounded-lg px-3 py-2"><option value="IN">Encaissement</option><option value="OUT">Decaissement</option></select>
                                <select value={movementForm.category} onChange={(e) => setMovementForm((v) => ({ ...v, category: e.target.value }))} className="border border-slate-300 rounded-lg px-3 py-2" disabled={!categoryOptions.length}>
                                    {!categoryOptions.length && <option value="">Aucune categorie</option>}
                                    {categoryOptions.map((category) => (
                                        <option key={category} value={category}>{category}</option>
                                    ))}
                                </select>
                                <input placeholder="Montant" type="number" step="0.01" value={movementForm.amount} onChange={(e) => setMovementForm((v) => ({ ...v, amount: e.target.value }))} className="border border-slate-300 rounded-lg px-3 py-2" />
                                <select value={movementForm.paymentMode} onChange={(e) => setMovementForm((v) => ({ ...v, paymentMode: e.target.value }))} className="border border-slate-300 rounded-lg px-3 py-2" disabled={!paymentModeOptions.length}>
                                    {!paymentModeOptions.length && <option value="">Aucun mode</option>}
                                    {paymentModeOptions.map((paymentMode) => (
                                        <option key={paymentMode} value={paymentMode}>{paymentMode}</option>
                                    ))}
                                </select>
                                <select value={movementForm.section} onChange={(e) => setMovementForm((v) => ({ ...v, section: e.target.value }))} className="border border-slate-300 rounded-lg px-3 py-2" disabled={!sectionOptions.length}>
                                    {!sectionOptions.length && <option value="">Aucune section</option>}
                                    {sectionOptions.map((section) => (
                                        <option key={section} value={section}>{section}</option>
                                    ))}
                                </select>
                                <input placeholder="Responsable (optionnel)" value={movementForm.responsable} onChange={(e) => setMovementForm((v) => ({ ...v, responsable: e.target.value }))} className="border border-slate-300 rounded-lg px-3 py-2" />
                                <input placeholder="Recu par" value={movementForm.recuPar} onChange={(e) => setMovementForm((v) => ({ ...v, recuPar: e.target.value }))} className="border border-slate-300 rounded-lg px-3 py-2" />
                            </div>
                            <textarea placeholder="N° OR ou N° Facture" value={movementForm.description} onChange={(e) => setMovementForm((v) => ({ ...v, description: e.target.value }))} className="w-full border border-slate-300 rounded-lg px-3 py-2" rows={2} />
                            <div className="flex gap-2">
                                <button onClick={saveMovement} disabled={loadingAction === 'save-movement' || !hasAllMovementOptions} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700 disabled:opacity-60">Enregistrer</button>
                                {editingMovementId && <button onClick={resetMovementForm} className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50">Annuler</button>}
                            </div>
                        </div>
                    )}

                    <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden print:hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className="bg-slate-100 text-slate-700 uppercase text-xs font-semibold">
                                    <tr>
                                        <th className="px-3 py-2 text-left">Ref</th>
                                        <th className="px-3 py-2 text-left">Date</th>
                                        <th className="px-3 py-2 text-left">Mouvement</th>
                                        <th className="px-3 py-2 text-left">Categorie</th>
                                        <th className="px-3 py-2 text-left">Description</th>
                                        <th className="px-3 py-2 text-left">Montant</th>
                                        <th className="px-3 py-2 text-left">Mode</th>
                                        <th className="px-3 py-2 text-left">Section</th>
                                        <th className="px-3 py-2 text-left">Responsable</th>
                                        <th className="px-3 py-2 text-left">Recu par</th>
                                        <th className="px-3 py-2 text-left">Solde</th>
                                        {canEditDay && <th className="px-3 py-2 text-left">Actions</th>}
                                    </tr>
                                </thead>
                                <tbody>
                                    {running.length === 0 && <tr><td colSpan={canEditDay ? 12 : 11} className="px-3 py-8 text-center text-slate-500">Aucun mouvement.</td></tr>}
                                    {running.map((m, idx) => (
                                        <tr key={m.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                                            <td className="px-3 py-2">{idx + 1}</td>
                                            <td className="px-3 py-2">{dayKeyToDate(m.date).toLocaleDateString('fr-FR')}</td>
                                            <td className="px-3 py-2"><span className={`inline-flex px-2 py-1 rounded-full text-xs font-semibold ${m.type === 'IN' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>{movementLabel(m.type)}</span></td>
                                            <td className="px-3 py-2">{m.category}</td>
                                            <td className="px-3 py-2">{m.description}</td>
                                            <td className={`px-3 py-2 font-semibold ${m.type === 'IN' ? 'text-emerald-700' : 'text-rose-700'}`}>{m.type === 'IN' ? '+' : '-'}{m.amount.toFixed(2)} DA</td>
                                            <td className="px-3 py-2">{m.paymentMode}</td>
                                            <td className="px-3 py-2">{m.section}</td>
                                            <td className="px-3 py-2">{m.responsable || '-'}</td>
                                            <td className="px-3 py-2">{m.recuPar}</td>
                                            <td className="px-3 py-2 font-semibold">{m.runningBalance.toFixed(2)} DA</td>
                                            {canEditDay && (
                                                <td className="px-3 py-2">
                                                    <div className="inline-flex gap-2">
                                                        <button disabled={!!m.recapTransaction} onClick={() => startEditMovement(m)} className="text-blue-600 hover:text-blue-800 disabled:text-slate-400">Modifier</button>
                                                        <button disabled={!!m.recapTransaction || loadingAction === `delete-${m.id}`} onClick={() => deleteMovement(m)} className="text-rose-600 hover:text-rose-800 disabled:text-slate-400">Supprimer</button>
                                                    </div>
                                                </td>
                                            )}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </>
            )}

            <div className="text-xs text-slate-500 inline-flex items-center gap-1 print:hidden">
                <Clock3 className="h-3 w-3" />
                Journees validees en lecture seule pour la caisse.
            </div>
        </div>
    )
}
