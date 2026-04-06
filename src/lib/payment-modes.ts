export const caisseCountingPaymentModeCodes = ['CASH', 'PRE_INVOICE'] as const

const caisseCountingPaymentModeCodeSet = new Set<string>(caisseCountingPaymentModeCodes)
const caisseCountingPaymentModeNames = new Set(['ESPECES', 'PRE FACTURE'])

export function normalizePaymentModeName(value?: string | null) {
    if (!value) return ''

    return value
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[_-]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .toUpperCase()
}

export function buildPaymentModeCode(name: string) {
    const normalized = normalizePaymentModeName(name)
        .replace(/[^A-Z0-9 ]+/g, '')
        .replace(/\s+/g, '_')

    return normalized || 'MODE'
}

export function defaultPaymentModeCode(name: string) {
    const normalized = normalizePaymentModeName(name)

    if (normalized === 'ESPECES') return 'CASH'
    if (normalized === 'PRE FACTURE') return 'PRE_INVOICE'
    if (normalized === 'VIREMENT') return 'BANK_TRANSFER'
    if (normalized === 'CHEQUE') return 'CHECK'
    if (normalized === 'CARTE BANCAIRE') return 'BANK_CARD'
    if (normalized === 'ATERME') return 'DEFERRED'
    if (normalized === 'CESSION') return 'CESSION'

    return buildPaymentModeCode(name)
}

export function defaultCountsInCaisseBalance(name: string) {
    return caisseCountingPaymentModeNames.has(normalizePaymentModeName(name))
}

export function paymentModeCountsInCaisseBalance(input: {
    countsInCaisseBalance?: boolean | null
    code?: string | null
    name?: string | null
}) {
    if (typeof input.countsInCaisseBalance === 'boolean') {
        return input.countsInCaisseBalance
    }

    if (input.code) {
        return caisseCountingPaymentModeCodeSet.has(input.code)
    }

    return caisseCountingPaymentModeNames.has(normalizePaymentModeName(input.name))
}
