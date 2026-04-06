import 'server-only'

import { prisma } from '@/lib/prisma'
import { defaultCaisseOpeningBalance } from '@/lib/caisse'

export const caisseOpeningBalanceSettingKey = 'caisse.defaultOpeningBalance'

function parseSettingValue(value: string | null | undefined) {
    const parsed = Number(value)
    if (!Number.isFinite(parsed) || parsed < 0) return null
    return parsed
}

export async function getCaisseOpeningBalanceSetting() {
    const setting = await prisma.appSetting.findUnique({
        where: { key: caisseOpeningBalanceSettingKey },
        select: { value: true }
    })

    return parseSettingValue(setting?.value) ?? defaultCaisseOpeningBalance
}

export async function setCaisseOpeningBalanceSetting(value: number) {
    if (!Number.isFinite(value) || value < 0) {
        throw new Error('Invalid caisse opening balance')
    }

    const normalized = value.toFixed(2)

    await prisma.appSetting.upsert({
        where: { key: caisseOpeningBalanceSettingKey },
        update: { value: normalized },
        create: { key: caisseOpeningBalanceSettingKey, value: normalized }
    })
}
