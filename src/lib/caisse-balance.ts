import { paymentModeCountsInCaisseBalance } from '@/lib/payment-modes'

type PaymentModeMeta = {
    code?: string | null
    countsInCaisseBalance?: boolean | null
}

export type CaisseBalanceMovement = {
    amount: number
    type: string
    paymentMode?: string | null
    paymentModeRef?: PaymentModeMeta | null
    countsInBalance?: boolean | null
}

export function movementCountsInBalance(movement: CaisseBalanceMovement) {
    if (typeof movement.countsInBalance === 'boolean') {
        return movement.countsInBalance
    }

    return paymentModeCountsInCaisseBalance({
        name: movement.paymentMode,
        code: movement.paymentModeRef?.code,
        countsInCaisseBalance: movement.paymentModeRef?.countsInCaisseBalance
    })
}

export function computeCaisseTotals(movements: CaisseBalanceMovement[], openingBalance = 0) {
    const totalIn = movements
        .filter((movement) => movement.type === 'IN' && movementCountsInBalance(movement))
        .reduce((sum, movement) => sum + movement.amount, 0)

    const totalOut = movements
        .filter((movement) => movement.type === 'OUT' && movementCountsInBalance(movement))
        .reduce((sum, movement) => sum + movement.amount, 0)

    return {
        opening: openingBalance,
        totalIn,
        totalOut,
        closing: openingBalance + totalIn - totalOut
    }
}
