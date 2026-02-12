import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { prisma } from '@/lib/prisma'
import { canAccessCaisse, dayKeyToDate, defaultCaisseOpeningBalance, toDayKey } from '@/lib/caisse'
import { caisseDayCreateSchema } from '@/lib/validators'

export async function GET(req: NextRequest) {
    try {
        const session = await auth()
        if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        if (!canAccessCaisse(session.user.role)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

        const { searchParams } = new URL(req.url)
        const now = new Date()
        const month = Number(searchParams.get('month') ?? now.getMonth())
        const year = Number(searchParams.get('year') ?? now.getFullYear())

        if (!Number.isFinite(month) || !Number.isFinite(year) || month < 0 || month > 11) {
            return NextResponse.json({ error: 'Invalid month/year' }, { status: 400 })
        }

        const start = new Date(year, month, 1)
        const end = new Date(year, month + 1, 1)

        const days = await prisma.caisseDay.findMany({
            where: {
                date: {
                    gte: start,
                    lt: end
                }
            },
            include: {
                createdBy: { select: { id: true, name: true } },
                movements: {
                    select: { amount: true, type: true }
                }
            },
            orderBy: { date: 'desc' }
        })

        const result = days.map((d) => {
            const totalIn = d.movements.filter((m) => m.type === 'IN').reduce((s, m) => s + m.amount, 0)
            const totalOut = d.movements.filter((m) => m.type === 'OUT').reduce((s, m) => s + m.amount, 0)
            return {
                id: d.id,
                day: d.day,
                date: d.date,
                status: d.status,
                openingBalance: d.openingBalance,
                closingBalance: d.closingBalance,
                printedAt: d.printedAt,
                submittedAt: d.submittedAt,
                validatedAt: d.validatedAt,
                createdBy: d.createdBy,
                movementCount: d.movements.length,
                totalIn,
                totalOut
            }
        })

        return NextResponse.json(result)
    } catch (error) {
        console.error('Error fetching caisse days:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
}

export async function POST(req: NextRequest) {
    try {
        const session = await auth()
        if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        if (!canAccessCaisse(session.user.role)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

        const parsed = caisseDayCreateSchema.safeParse(await req.json())
        if (!parsed.success) {
            return NextResponse.json({ error: 'Invalid payload', issues: parsed.error.issues }, { status: 400 })
        }

        const { day } = parsed.data
        const existing = await prisma.caisseDay.findUnique({
            where: { day },
            include: { movements: true }
        })
        if (existing) return NextResponse.json(existing)

        const todayKey = toDayKey(new Date())
        if (day !== todayKey) {
            return NextResponse.json(
                { error: `You can only open the caisse for today (${todayKey}).` },
                { status: 400 }
            )
        }

        const date = dayKeyToDate(day)
        const latest = await prisma.caisseDay.findFirst({
            where: {
                date: { lt: date },
                closingBalance: { not: null }
            },
            orderBy: { date: 'desc' },
            select: { closingBalance: true }
        })
        const resolvedOpeningBalance = latest?.closingBalance ?? defaultCaisseOpeningBalance

        const created = await prisma.caisseDay.create({
            data: {
                day,
                date,
                openingBalance: resolvedOpeningBalance,
                createdById: session.user.id
            },
            include: { movements: true }
        })

        await prisma.activityLog.create({
            data: {
                userId: session.user.id,
                action: 'CAISSE_DAY_CREATED',
                entityType: 'CAISSE_DAY',
                entityId: created.id,
                details: JSON.stringify({ day: created.day, openingBalance: created.openingBalance })
            }
        })

        return NextResponse.json(created)
    } catch (error) {
        console.error('Error creating caisse day:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
}
