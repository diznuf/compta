import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { DashboardLayout } from '@/components/DashboardLayout'
import { CaisseDashboard } from '@/components/CaisseDashboard'
import { prisma } from '@/lib/prisma'
import { canAccessCaisse, toDayKey } from '@/lib/caisse'
import { isAdmin } from '@/lib/authz'
import { computeCaisseTotals, movementCountsInBalance } from '@/lib/caisse-balance'
import { getCaisseFormOptions } from '@/lib/caisse-options'
import { getCaisseOpeningBalanceSetting } from '@/lib/caisse-settings'
import { LayoutDashboard, FileText, DollarSign, Users, Settings } from 'lucide-react'
import { fr } from '@/lib/translations'

function toMonthKey(date: Date) {
    const y = date.getFullYear()
    const m = String(date.getMonth() + 1).padStart(2, '0')
    return `${y}-${m}`
}

function parseMonthKey(monthKey?: string | null) {
    if (!monthKey) return null
    const match = /^(\d{4})-(\d{2})$/.exec(monthKey)
    if (!match) return null
    const year = Number(match[1])
    const month = Number(match[2])
    if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) return null
    return { year, month }
}

export default async function CaissePage({
    searchParams
}: {
    searchParams: Promise<{ day?: string; month?: string; view?: string }>
}) {
    const session = await auth()
    if (!session) redirect('/login')
    if (!canAccessCaisse(session.user.role)) redirect('/dashboard')

    const sp = await searchParams
    const today = new Date()
    const todayDayKey = toDayKey(today)
    const todayMonthKey = toMonthKey(today)
    const requestedDayKey = sp?.day && /^\d{4}-\d{2}-\d{2}$/.test(sp.day) ? sp.day : undefined
    const requestedMonthKey = parseMonthKey(sp?.month) ? sp?.month : undefined
    const dayMonthKey = requestedDayKey?.slice(0, 7)
    const monthFromDayKey = parseMonthKey(dayMonthKey) ? dayMonthKey : undefined
    const selectedMonthKey = requestedMonthKey ?? monthFromDayKey ?? todayMonthKey
    const selectedView = sp?.view === 'months' ? 'months' : 'days'
    const parsedSelectedMonth = parseMonthKey(selectedMonthKey) ?? parseMonthKey(todayMonthKey)!

    const monthStart = new Date(parsedSelectedMonth.year, parsedSelectedMonth.month - 1, 1)
    const monthEnd = new Date(parsedSelectedMonth.year, parsedSelectedMonth.month, 1)

    const [days, allDays, formOptions, defaultOpeningBalance] = await Promise.all([
        prisma.caisseDay.findMany({
            where: {
                date: {
                    gte: monthStart,
                    lt: monthEnd
                }
            },
            include: {
                movements: {
                    select: {
                        id: true,
                        date: true,
                        category: true,
                        responsable: true,
                        recuPar: true,
                        paymentMode: true,
                        section: true,
                        amount: true,
                        description: true,
                        type: true,
                        recapTransaction: { select: { id: true } },
                        paymentModeRef: { select: { code: true, countsInCaisseBalance: true } }
                    },
                    orderBy: [{ date: 'asc' }, { createdAt: 'asc' }]
                }
            },
            orderBy: { date: 'desc' }
        }),
        prisma.caisseDay.findMany({
            include: {
                movements: {
                    select: {
                        amount: true,
                        type: true,
                        paymentMode: true,
                        paymentModeRef: { select: { code: true, countsInCaisseBalance: true } }
                    }
                }
            },
            orderBy: { date: 'desc' }
        }),
        getCaisseFormOptions(),
        getCaisseOpeningBalanceSetting()
    ])

    const selectedDayKey =
        (requestedDayKey && requestedDayKey.startsWith(`${selectedMonthKey}-`) ? requestedDayKey : undefined) ??
        days[0]?.day ??
        (selectedMonthKey === todayMonthKey ? todayDayKey : `${selectedMonthKey}-01`)

    const currentDay = await prisma.caisseDay.findUnique({
        where: { day: selectedDayKey },
        include: {
            createdBy: { select: { id: true, name: true, role: true } },
            submittedBy: { select: { id: true, name: true } },
            validatedBy: { select: { id: true, name: true } },
            movements: {
                include: {
                    recapTransaction: { select: { id: true } },
                    paymentModeRef: { select: { code: true, countsInCaisseBalance: true } }
                },
                orderBy: [{ date: 'asc' }, { createdAt: 'asc' }]
            }
        }
    })

    const navigation = [
        { name: fr.nav.dashboard, href: '/dashboard', icon: <LayoutDashboard className="h-5 w-5" /> },
        { name: fr.nav.requests, href: '/requests', icon: <FileText className="h-5 w-5" /> },
        { name: fr.nav.recap, href: '/recap', icon: <DollarSign className="h-5 w-5" /> }
    ]
    if (session.user.role === 'SUPERADMIN') {
        navigation.push({ name: fr.nav.users, href: '/users', icon: <Users className="h-5 w-5" /> })
    }
    if (isAdmin(session.user.role)) {
        navigation.push({ name: 'Options', href: '/admin/options', icon: <Settings className="h-5 w-5" /> })
    }

    const daySummaries = days.map((d) => {
        const { totalIn, totalOut } = computeCaisseTotals(d.movements, d.openingBalance)
        return {
            id: d.id,
            day: d.day,
            status: d.status,
            openingBalance: d.openingBalance,
            closingBalance: d.closingBalance,
            movementCount: d.movements.length,
            totalIn,
            totalOut
        }
    })

    const monthDayDetails = days.map((d) => ({
        id: d.id,
        day: d.day,
        status: d.status,
        openingBalance: d.openingBalance,
        movements: d.movements.map((m) => ({
            ...m,
            date: toDayKey(m.date),
            countsInBalance: movementCountsInBalance(m)
        }))
    }))

    const monthSummaryMap = new Map<string, {
        monthKey: string
        dayCount: number
        movementCount: number
        totalIn: number
        totalOut: number
        latestDay: string
    }>()

    for (const day of allDays) {
        const monthKey = day.day.slice(0, 7)
        const { totalIn, totalOut } = computeCaisseTotals(day.movements, day.openingBalance)
        const existing = monthSummaryMap.get(monthKey)
        if (existing) {
            existing.dayCount += 1
            existing.movementCount += day.movements.length
            existing.totalIn += totalIn
            existing.totalOut += totalOut
            if (day.day > existing.latestDay) {
                existing.latestDay = day.day
            }
            continue
        }

        monthSummaryMap.set(monthKey, {
            monthKey,
            dayCount: 1,
            movementCount: day.movements.length,
            totalIn,
            totalOut,
            latestDay: day.day
        })
    }

    const monthSummaries = Array.from(monthSummaryMap.values())
        .sort((a, b) => b.monthKey.localeCompare(a.monthKey))
        .map((summary) => ({
            ...summary,
            net: summary.totalIn - summary.totalOut
        }))

    const currentDaySerialized = currentDay
        ? {
            ...currentDay,
            printedAt: currentDay.printedAt?.toISOString() ?? null,
            movements: currentDay.movements.map((m) => ({
                ...m,
                date: toDayKey(m.date),
                countsInBalance: movementCountsInBalance(m)
            }))
        }
        : null

    return (
        <DashboardLayout user={session.user} navigation={navigation}>
            <CaisseDashboard
                key={`${selectedView}-${selectedMonthKey}-${selectedDayKey}`}
                userRole={session.user.role}
                currentUserName={session.user.name}
                selectedDayKey={selectedDayKey}
                selectedMonthKey={selectedMonthKey}
                selectedView={selectedView}
                days={daySummaries}
                monthSummaries={monthSummaries}
                monthDayDetails={monthDayDetails}
                currentDay={currentDaySerialized}
                formOptions={formOptions}
                defaultOpeningBalance={defaultOpeningBalance}
            />
        </DashboardLayout>
    )
}
