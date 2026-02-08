import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { isAdmin } from '@/lib/authz'
import { createPeriod, findPeriod, getNextMonthYear, recalcClosingBalance } from '@/lib/balance'
import { prisma } from '@/lib/prisma'

function isValidMonth(val: number) {
    return Number.isInteger(val) && val >= 0 && val <= 11
}

export async function GET() {
    try {
        const session = await auth()
        if (!session || !isAdmin(session.user.role)) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        }

        const periods = await prisma.balancePeriod.findMany({
            orderBy: [{ year: 'desc' }, { month: 'desc' }]
        })

        return NextResponse.json(periods)
    } catch (error) {
        console.error('Error fetching balance periods:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
}

export async function POST(req: NextRequest) {
    try {
        const session = await auth()
        if (!session || !isAdmin(session.user.role)) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        }

        const body = await req.json()
        const { month, year, openingBalance, autoCreateNext = false } = body || {}

        if (!isValidMonth(month) || !Number.isInteger(year)) {
            return NextResponse.json({ error: 'Month or year is invalid' }, { status: 400 })
        }

        const parsedOpening = Number(openingBalance)
        if (Number.isNaN(parsedOpening)) {
            return NextResponse.json({ error: 'Opening balance must be a number' }, { status: 400 })
        }

        const existing = await findPeriod(month, year)
        if (existing) {
            return NextResponse.json({ error: 'Period already exists' }, { status: 409 })
        }

        const period = await createPeriod({ month, year, openingBalance: parsedOpening, autoCreateNext })

        // Pre-calculate closing in case transactions already exist
        await recalcClosingBalance(period.id)

        return NextResponse.json(period)
    } catch (error) {
        console.error('Error creating balance period:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
}
