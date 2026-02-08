import { prisma } from './prisma'

type Target = string | string[]

export async function notify(targetUsers: Target, message: string, opts?: { type?: string; link?: string; meta?: any }) {
    const type = opts?.type ?? 'INFO'
    const link = opts?.link
    const meta = opts?.meta ? JSON.stringify(opts.meta) : null
    const targets = Array.isArray(targetUsers) ? targetUsers : [targetUsers]

    const data = targets.map((userId) => ({
        userId,
        message,
        type,
        link,
        meta
    }))

    if (!data.length) return

    await prisma.notification.createMany({ data })
}
