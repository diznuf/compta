import 'server-only'

import { prisma } from '@/lib/prisma'
import { defaultCountsInCaisseBalance, defaultPaymentModeCode, normalizePaymentModeName } from '@/lib/payment-modes'

export type PaymentModeRecord = {
    id: string
    name: string
    code: string
    countsInCaisseBalance: boolean
}

const paymentModeSelect = {
    id: true,
    name: true,
    code: true,
    countsInCaisseBalance: true
} as const

export async function listPaymentModes(): Promise<PaymentModeRecord[]> {
    return prisma.paymentMode.findMany({
        orderBy: { name: 'asc' },
        select: paymentModeSelect
    })
}

export async function findPaymentModeByName(name?: string | null): Promise<PaymentModeRecord | null> {
    const trimmed = String(name ?? '').trim()
    if (!trimmed) return null

    const exact = await prisma.paymentMode.findUnique({
        where: { name: trimmed },
        select: paymentModeSelect
    })
    if (exact) return exact

    const normalizedName = normalizePaymentModeName(trimmed)
    const paymentModes = await listPaymentModes()

    return paymentModes.find((paymentMode) => normalizePaymentModeName(paymentMode.name) === normalizedName) ?? null
}

export async function resolvePaymentModeSnapshot(name?: string | null) {
    const trimmed = String(name ?? '').trim()
    if (!trimmed) {
        return { paymentMode: '', paymentModeId: null as string | null }
    }

    const match = await findPaymentModeByName(trimmed)

    return {
        paymentMode: match?.name ?? trimmed,
        paymentModeId: match?.id ?? null
    }
}

async function generateUniquePaymentModeCode(name: string, excludeId?: string) {
    const baseCode = defaultPaymentModeCode(name)
    let candidate = baseCode
    let index = 2

    while (true) {
        const existing = await prisma.paymentMode.findFirst({
            where: excludeId
                ? {
                    code: candidate,
                    id: { not: excludeId }
                }
                : { code: candidate },
            select: { id: true }
        })

        if (!existing) return candidate

        candidate = `${baseCode}_${index}`
        index += 1
    }
}

export async function createPaymentModeOption(name: string, countsInCaisseBalance?: boolean) {
    const trimmed = name.trim()
    if (!trimmed) return null

    const existing = await prisma.paymentMode.findUnique({
        where: { name: trimmed },
        select: paymentModeSelect
    })

    if (existing) {
        return prisma.paymentMode.update({
            where: { id: existing.id },
            data: {
                countsInCaisseBalance: countsInCaisseBalance ?? existing.countsInCaisseBalance
            },
            select: paymentModeSelect
        })
    }

    const code = await generateUniquePaymentModeCode(trimmed)

    return prisma.paymentMode.create({
        data: {
            name: trimmed,
            code,
            countsInCaisseBalance: countsInCaisseBalance ?? defaultCountsInCaisseBalance(trimmed)
        },
        select: paymentModeSelect
    })
}

export async function updatePaymentModeOption(params: {
    id: string
    name: string
    countsInCaisseBalance: boolean
}) {
    const trimmed = params.name.trim()
    if (!params.id || !trimmed) return null

    return prisma.paymentMode.update({
        where: { id: params.id },
        data: {
            name: trimmed,
            countsInCaisseBalance: params.countsInCaisseBalance
        },
        select: paymentModeSelect
    })
}
