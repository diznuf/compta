import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { prisma } from '@/lib/prisma'

export async function POST(req: NextRequest) {
    try {
        const session = await auth()
        if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

        const body = await req.json()
        const ids: string[] = body?.ids || []
        if (!Array.isArray(ids) || ids.length === 0) {
            return NextResponse.json({ error: 'No ids provided' }, { status: 400 })
        }

        await prisma.notification.updateMany({
            where: { id: { in: ids }, userId: session.user.id },
            data: { read: true }
        })

        return NextResponse.json({ ok: true })
    } catch (error) {
        console.error('Error marking notifications read:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
}
