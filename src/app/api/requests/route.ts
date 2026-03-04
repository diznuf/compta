import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { auth } from '@/auth'
import { requestPayloadSchema } from '@/lib/validators'
import { notify } from '@/lib/notify'
import { getDepartmentLabel } from '@/lib/departments'

export async function POST(req: NextRequest) {
    try {
        const session = await auth()

        if (!session) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        }

        const parsed = requestPayloadSchema.safeParse(await req.json())
        if (!parsed.success) {
            return NextResponse.json({ error: 'Invalid payload', issues: parsed.error.issues }, { status: 400 })
        }

        const { title, description, amount, category, paymentMode } = parsed.data
        const numericAmount = typeof amount === 'number' ? amount : parseFloat(amount as any)

        // Ensure the requester exists (prevents FK constraint issues)
        const requester = await prisma.user.findUnique({
            where: { id: session.user.id },
            select: { id: true, name: true, role: true }
        })

        if (!requester) {
            return NextResponse.json({ error: 'Invalid requester' }, { status: 400 })
        }

        const request = await prisma.request.create({
            data: {
                title,
                description,
                amount: numericAmount,
                category,
                requesterId: requester.id,
                preferredPaymentMode: paymentMode,
                status: 'PENDING'
            }
        })

        // Create notification for accounting team
        const accountingUsers = await prisma.user.findMany({
            where: { role: { in: ['ACCOUNTING', 'SUPERADMIN', 'CEO'] } }
        })
        await notify(
            accountingUsers.map((u) => u.id),
            `Nouvelle demande d'achat: ${title} (${amount} DA) - ${requester.name} / ${getDepartmentLabel(requester.role)}`,
            { type: 'REQUEST', link: `/requests/${request.id}` }
        )

        await prisma.activityLog.create({
            data: {
                userId: requester.id,
                action: 'REQUEST_CREATED',
                entityType: 'REQUEST',
                entityId: request.id,
                details: JSON.stringify({ title, amount, category })
            }
        })

        return NextResponse.json(request)
    } catch (error) {
        console.error('Error creating request:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
}

export async function GET() {
    try {
        const session = await auth()

        if (!session) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        }

        const requests = await prisma.request.findMany({
            include: {
                requester: {
                    select: {
                        name: true,
                        role: true
                    }
                }
            },
            orderBy: {
                createdAt: 'desc'
            }
        })

        return NextResponse.json(requests)
    } catch (error) {
        console.error('Error fetching requests:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
}
