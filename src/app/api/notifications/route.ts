import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { prisma } from '@/lib/prisma'

export async function GET(req: NextRequest) {
    try {
        const session = await auth()
        if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

        const { searchParams } = new URL(req.url)
        const sinceParam = searchParams.get('since')
        const unreadOnly = searchParams.get('unreadOnly') === 'true'
        const take = Number(searchParams.get('take') || 20)

        const where: any = { userId: session.user.id }
        if (sinceParam) {
            const since = new Date(sinceParam)
            if (!Number.isNaN(since.getTime())) {
                where.createdAt = { gte: since }
            }
        }
        if (unreadOnly) {
            where.read = false
        }

        const items = await prisma.notification.findMany({
            where,
            orderBy: { createdAt: 'desc' },
            take
        })

        return NextResponse.json(items)
    } catch (error) {
        console.error('Error fetching notifications:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
}

export async function POST(req: NextRequest) {
    // mark-all-read
    try {
        const session = await auth()
        if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

        await prisma.notification.updateMany({
            where: { userId: session.user.id, read: false },
            data: { read: true }
        })

        return NextResponse.json({ ok: true })
    } catch (error) {
        console.error('Error marking notifications read:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
}
