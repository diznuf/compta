import { prisma } from './prisma'
import { Prisma } from '@prisma/client'
import { getNotificationTypeLabel } from './notification-types'

type Target = string | string[]
type NotifyOptions = { type?: string; link?: string; meta?: unknown }

function toAbsoluteLink(link: string | undefined) {
    if (!link) return ''
    if (link.startsWith('http://') || link.startsWith('https://')) return link
    const base = process.env.AUTH_URL || process.env.NEXTAUTH_URL || ''
    if (!base) return ''
    const normalizedBase = base.endsWith('/') ? base.slice(0, -1) : base
    const normalizedPath = link.startsWith('/') ? link : `/${link}`
    return `${normalizedBase}${normalizedPath}`
}

async function sendTelegramMessage(token: string, chatId: string, text: string) {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            chat_id: chatId,
            text,
            disable_web_page_preview: true
        })
    })

    if (!res.ok) {
        const details = await res.text()
        console.error(`Telegram send failed for chat ${chatId}. Status=${res.status}. ${details}`)
    }
}

export async function notify(targetUsers: Target, message: string, opts?: NotifyOptions) {
    const type = opts?.type ?? 'INFO'
    const link = opts?.link
    const meta = opts?.meta ? JSON.stringify(opts.meta) : null
    const targets = Array.from(new Set((Array.isArray(targetUsers) ? targetUsers : [targetUsers]).filter(Boolean)))

    const data = targets.map((userId) => ({
        userId,
        message,
        type,
        link,
        meta
    }))

    if (!data.length) return

    await prisma.notification.createMany({ data })

    const telegramToken = process.env.TELEGRAM_BOT_TOKEN
    if (!telegramToken) return

    const users = await prisma.$queryRaw<Array<{ telegramChatId: string | null }>>`
        SELECT telegramChatId
        FROM users
        WHERE id IN (${Prisma.join(targets)})
          AND telegramEnabled = 1
          AND telegramChatId IS NOT NULL
    `

    if (!users.length) return

    const appLink = toAbsoluteLink(link)
    const typeLabel = getNotificationTypeLabel(type)
    const telegramText = appLink
        ? `[${typeLabel}] ${message}\n\n${appLink}`
        : `[${typeLabel}] ${message}`

    await Promise.allSettled(
        users
            .map((user) => user.telegramChatId)
            .filter((chatId): chatId is string => !!chatId)
            .map((chatId) => sendTelegramMessage(telegramToken, chatId, telegramText))
    )
}
