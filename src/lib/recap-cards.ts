export type RecapCardConfig = {
    key: string
    title: string
    category: string
    paymentModes: string[]
}

export const defaultRecapCards: RecapCardConfig[] = [
    {
        key: 'total-espece',
        title: 'Total Espèce',
        category: '',
        paymentModes: ['Espèces', 'Accessoires', 'PRE FACTURE']
    },
    {
        key: 'location',
        title: 'Location',
        category: 'Location',
        paymentModes: []
    }
]

export function normalizeRecapCardValue(value?: string | null) {
    return String(value ?? '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[_-]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .toUpperCase()
        .replace(/^ESPECE$/, 'ESPECES')
}

export function matchesRecapCardFilter(
    transaction: { category: string; paymentMode: string },
    card: RecapCardConfig
) {
    const category = card.category.trim()
    const paymentModes = card.paymentModes.map(normalizeRecapCardValue).filter(Boolean)

    if (category && normalizeRecapCardValue(transaction.category) !== normalizeRecapCardValue(category)) {
        return false
    }

    if (paymentModes.length && !paymentModes.includes(normalizeRecapCardValue(transaction.paymentMode))) {
        return false
    }

    return true
}

export function sanitizeRecapCardConfigs(value: unknown): RecapCardConfig[] {
    const input = Array.isArray(value) ? value : []

    return defaultRecapCards.map((fallback) => {
        const match = input.find((item) => {
            if (!item || typeof item !== 'object') return false
            return (item as Partial<RecapCardConfig>).key === fallback.key
        }) as (Partial<RecapCardConfig> & { paymentMode?: string }) | undefined

        const paymentModes = Array.isArray(match?.paymentModes)
            ? match.paymentModes
            : match?.paymentMode
                ? [match.paymentMode]
                : fallback.paymentModes
        const normalizedPaymentModes = paymentModes
            .map((paymentMode) => String(paymentMode).trim())
            .filter(Boolean)
        const category = String(match?.category ?? fallback.category).trim()
        const isLegacyTotalEspeceDefault =
            fallback.key === 'total-espece' &&
            normalizeRecapCardValue(category) === normalizeRecapCardValue('Pre Facture ACCESSOIRES') &&
            normalizedPaymentModes.length === 1 &&
            normalizeRecapCardValue(normalizedPaymentModes[0]) === normalizeRecapCardValue('Espèces')

        return {
            key: fallback.key,
            title: String(match?.title ?? fallback.title).trim() || fallback.title,
            category: isLegacyTotalEspeceDefault ? fallback.category : category,
            paymentModes: isLegacyTotalEspeceDefault ? fallback.paymentModes : normalizedPaymentModes
        }
    })
}
