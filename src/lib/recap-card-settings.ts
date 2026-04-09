import 'server-only'

import { prisma } from '@/lib/prisma'
import { defaultRecapCards, sanitizeRecapCardConfigs, type RecapCardConfig } from '@/lib/recap-cards'

export const recapCardSettingsKey = 'recap.metricCards'

export async function getRecapCardSettings() {
    const setting = await prisma.appSetting.findUnique({
        where: { key: recapCardSettingsKey },
        select: { value: true }
    })

    if (!setting?.value) return defaultRecapCards

    try {
        return sanitizeRecapCardConfigs(JSON.parse(setting.value))
    } catch {
        return defaultRecapCards
    }
}

export async function setRecapCardSettings(cards: RecapCardConfig[]) {
    const normalized = sanitizeRecapCardConfigs(cards)

    await prisma.appSetting.upsert({
        where: { key: recapCardSettingsKey },
        update: { value: JSON.stringify(normalized) },
        create: { key: recapCardSettingsKey, value: JSON.stringify(normalized) }
    })
}
