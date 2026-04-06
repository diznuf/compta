import Link from 'next/link'
import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { DashboardLayout } from '@/components/DashboardLayout'
import { prisma } from '@/lib/prisma'
import { computeCaisseTotals } from '@/lib/caisse-balance'
import { CalendarDays, DollarSign, FileText, LayoutDashboard, TrendingDown, TrendingUp, Wallet } from 'lucide-react'
import { fr } from '@/lib/translations'
import { moveDay, toDayKey } from '@/lib/caisse'

function formatDayLabel(dayKey: string) {
    return new Date(`${dayKey}T00:00:00`).toLocaleDateString('fr-FR', {
        weekday: 'long',
        day: '2-digit',
        month: 'long',
        year: 'numeric'
    })
}

function isValidDay(value?: string) {
    return !!value && /^\d{4}-\d{2}-\d{2}$/.test(value)
}

function statusMeta(status?: string) {
    if (status === 'OPEN') return { label: 'Ouverte', className: 'bg-blue-100 text-blue-700' }
    if (status === 'SUBMITTED') return { label: 'Soumise', className: 'bg-amber-100 text-amber-700' }
    if (status === 'RETURNED_FOR_CORRECTION') return { label: 'Retour correction', className: 'bg-rose-100 text-rose-700' }
    if (status === 'VALIDATED') return { label: 'Validee', className: 'bg-emerald-100 text-emerald-700' }
    return { label: 'Non ouverte', className: 'bg-slate-100 text-slate-700' }
}

export default async function CashierDashboardPage({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
    const session = await auth()

    if (!session) redirect('/login')
    if (session.user.role !== 'CASHDESK' && session.user.role !== 'SUPERADMIN') redirect('/dashboard')

    const sp = await searchParams
    const todayDayKey = toDayKey(new Date())
    const selectedDayKey = isValidDay(sp.day) ? String(sp.day) : todayDayKey

    const navigation = [
        { name: fr.nav.dashboard, href: '/dashboard', icon: <LayoutDashboard className="h-5 w-5" /> },
        { name: fr.nav.requests, href: '/requests', icon: <FileText className="h-5 w-5" /> },
        { name: fr.nav.recap, href: '/recap', icon: <DollarSign className="h-5 w-5" /> }
    ]

    const [selectedDay, recentDays] = await Promise.all([
        prisma.caisseDay.findUnique({
            where: { day: selectedDayKey },
            include: {
                movements: {
                    include: {
                        paymentModeRef: { select: { code: true, countsInCaisseBalance: true } }
                    },
                    orderBy: [{ date: 'desc' }, { createdAt: 'desc' }]
                }
            }
        }),
        prisma.caisseDay.findMany({
            orderBy: { date: 'desc' },
            take: 7,
            include: {
                movements: {
                    select: {
                        amount: true,
                        type: true,
                        paymentMode: true,
                        paymentModeRef: { select: { code: true, countsInCaisseBalance: true } }
                    }
                }
            }
        })
    ])

    const movements = selectedDay?.movements ?? []
    const incoming = movements.filter((movement) => movement.type === 'IN')
    const outgoing = movements.filter((movement) => movement.type === 'OUT')

    const opening = selectedDay?.openingBalance ?? 0
    const { totalIn, totalOut, closing: computedClosing } = computeCaisseTotals(movements, opening)
    const closing = selectedDay?.closingBalance ?? computedClosing

    const movementByPaymentMode = movements.reduce<Record<string, number>>((acc, movement) => {
        acc[movement.paymentMode] = (acc[movement.paymentMode] ?? 0) + 1
        return acc
    }, {})

    return (
        <DashboardLayout user={session.user} navigation={navigation}>
            <div className="space-y-6">
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                    <div>
                        <h1 className="text-3xl font-bold text-slate-900">Caisse - Tableau de bord</h1>
                        <p className="text-slate-600 mt-1">Pilotage journalier des mouvements de caisse.</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Link href={`?day=${moveDay(selectedDayKey, -1)}`} className="px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-700 hover:bg-slate-50">
                            Jour precedent
                        </Link>
                        <Link href={`?day=${todayDayKey}`} className="px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-700 hover:bg-slate-50">
                            Aujourd hui
                        </Link>
                        <Link href={`?day=${moveDay(selectedDayKey, 1)}`} className="px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-700 hover:bg-slate-50">
                            Jour suivant
                        </Link>
                        <Link href={`/caisse?day=${selectedDayKey}`} className="px-3 py-2 rounded-lg bg-blue-600 text-sm font-semibold text-white hover:bg-blue-700">
                            Ouvrir caisse
                        </Link>
                    </div>
                </div>

                <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 flex flex-wrap items-center gap-2">
                    <CalendarDays className="h-4 w-4 text-slate-600" />
                    <span className="font-semibold text-slate-900">{formatDayLabel(selectedDayKey)}</span>
                    <span className={`inline-flex px-2 py-1 rounded-full text-xs font-semibold ${statusMeta(selectedDay?.status).className}`}>
                        {statusMeta(selectedDay?.status).label}
                    </span>
                </div>

                {!selectedDay && (
                    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
                        <h2 className="text-xl font-semibold text-slate-900">Journee non ouverte</h2>
                        <p className="text-sm text-slate-600 mt-2">
                            Ouvrez cette journee depuis le module Caisse pour commencer les encaissements et decaissements.
                        </p>
                    </div>
                )}

                {selectedDay && (
                    <>
                        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5">
                                <p className="text-sm text-slate-600">Solde initial</p>
                                <p className="text-2xl font-bold text-slate-900 mt-2">{opening.toFixed(2)} DA</p>
                            </div>
                            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5">
                                <div className="flex items-center justify-between">
                                    <p className="text-sm text-slate-600">Encaissements</p>
                                    <TrendingUp className="h-4 w-4 text-emerald-600" />
                                </div>
                                <p className="text-2xl font-bold text-emerald-600 mt-2">+{totalIn.toFixed(2)} DA</p>
                            </div>
                            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5">
                                <div className="flex items-center justify-between">
                                    <p className="text-sm text-slate-600">Decaissements</p>
                                    <TrendingDown className="h-4 w-4 text-rose-600" />
                                </div>
                                <p className="text-2xl font-bold text-rose-600 mt-2">-{totalOut.toFixed(2)} DA</p>
                            </div>
                            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5">
                                <div className="flex items-center justify-between">
                                    <p className="text-sm text-slate-600">Solde du jour</p>
                                    <Wallet className="h-4 w-4 text-blue-600" />
                                </div>
                                <p className="text-2xl font-bold text-blue-600 mt-2">{closing.toFixed(2)} DA</p>
                            </div>
                        </div>

                        <p className="text-xs text-slate-500">
                            Le solde caisse et les totaux du jour ne comptent que les modes Especes et PRE FACTURE.
                        </p>

                        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
                            <h2 className="text-lg font-semibold text-slate-900 mb-3">Repartition des modes de paiement</h2>
                            <div className="flex flex-wrap gap-2">
                                {Object.entries(movementByPaymentMode).length === 0 && (
                                    <span className="text-sm text-slate-500">Aucun mouvement</span>
                                )}
                                {Object.entries(movementByPaymentMode)
                                    .sort((a, b) => b[1] - a[1])
                                    .map(([mode, count]) => (
                                        <span key={mode} className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-sm">
                                            {mode}
                                            <span className="font-semibold">{count}</span>
                                        </span>
                                    ))}
                            </div>
                        </div>

                        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
                                <h2 className="text-lg font-semibold text-slate-900 mb-4">Encaissements ({incoming.length})</h2>
                                <div className="space-y-3">
                                    {incoming.length === 0 && <p className="text-sm text-slate-500">Aucun encaissement.</p>}
                                    {incoming.map((movement) => (
                                        <div key={movement.id} className="border border-slate-200 rounded-lg p-3">
                                            <div className="flex items-start justify-between gap-3">
                                                <div>
                                                    <p className="font-semibold text-slate-900">{movement.description}</p>
                                                    <p className="text-xs text-slate-600 mt-1">{movement.category} - {movement.paymentMode} - {movement.section}</p>
                                                </div>
                                                <p className="font-bold text-emerald-600">+{movement.amount.toFixed(2)} DA</p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
                                <h2 className="text-lg font-semibold text-slate-900 mb-4">Decaissements ({outgoing.length})</h2>
                                <div className="space-y-3">
                                    {outgoing.length === 0 && <p className="text-sm text-slate-500">Aucun decaissement.</p>}
                                    {outgoing.map((movement) => (
                                        <div key={movement.id} className="border border-slate-200 rounded-lg p-3">
                                            <div className="flex items-start justify-between gap-3">
                                                <div>
                                                    <p className="font-semibold text-slate-900">{movement.description}</p>
                                                    <p className="text-xs text-slate-600 mt-1">{movement.category} - {movement.paymentMode} - {movement.section}</p>
                                                </div>
                                                <p className="font-bold text-rose-600">-{movement.amount.toFixed(2)} DA</p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </>
                )}

                <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
                    <h2 className="text-lg font-semibold text-slate-900 mb-3">Dernieres journees</h2>
                    <div className="space-y-2">
                        {recentDays.length === 0 && <p className="text-sm text-slate-500">Aucune journee disponible.</p>}
                        {recentDays.map((day) => {
                            const { totalIn: totalInForDay, totalOut: totalOutForDay } = computeCaisseTotals(day.movements, day.openingBalance)
                            return (
                                <Link key={day.id} href={`?day=${day.day}`} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 hover:bg-slate-50">
                                    <div className="flex items-center gap-2">
                                        <span className="font-semibold text-slate-900">{day.day}</span>
                                        <span className={`inline-flex px-2 py-1 rounded-full text-xs font-semibold ${statusMeta(day.status).className}`}>
                                            {statusMeta(day.status).label}
                                        </span>
                                    </div>
                                    <div className="text-sm">
                                        <span className="text-emerald-700 font-semibold">+{totalInForDay.toFixed(2)}</span>
                                        <span className="mx-2 text-slate-400">/</span>
                                        <span className="text-rose-700 font-semibold">-{totalOutForDay.toFixed(2)}</span>
                                    </div>
                                </Link>
                            )
                        })}
                    </div>
                </div>
            </div>
        </DashboardLayout>
    )
}
