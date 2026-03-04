import 'server-only'

import { prisma } from '@/lib/prisma'
import { categories as fallbackCategories, paymentModes as fallbackPaymentModes, sections as fallbackSections } from '@/lib/options'

export type CaisseFormOptions = {
    categories: string[]
    paymentModes: string[]
    sections: string[]
}

function unique(values: string[]) {
    return Array.from(new Set(values.map((v) => v.trim()).filter(Boolean)))
}

export async function getCaisseFormOptions(): Promise<CaisseFormOptions> {
    const [categoryRows, paymentModeRows, sectionRows] = await Promise.all([
        prisma.category.findMany({ orderBy: { name: 'asc' }, select: { name: true } }),
        prisma.paymentMode.findMany({ orderBy: { name: 'asc' }, select: { name: true } }),
        prisma.section.findMany({ orderBy: { name: 'asc' }, select: { name: true } })
    ])

    const categories = unique(categoryRows.map((row) => row.name))
    const paymentModes = unique(paymentModeRows.map((row) => row.name))
    const sections = unique(sectionRows.map((row) => row.name))

    return {
        categories: categories.length ? categories : unique(fallbackCategories),
        paymentModes: paymentModes.length ? paymentModes : unique(fallbackPaymentModes),
        sections: sections.length ? sections : unique(fallbackSections)
    }
}

export async function findInvalidCaisseOption(
    values: {
        category?: string
        paymentMode?: string
        section?: string
    },
    options?: CaisseFormOptions
) {
    const source = options ?? (await getCaisseFormOptions())

    if (values.category !== undefined && !source.categories.includes(values.category)) {
        return `Invalid category: "${values.category}". Please pick a value from options.`
    }
    if (values.paymentMode !== undefined && !source.paymentModes.includes(values.paymentMode)) {
        return `Invalid payment mode: "${values.paymentMode}". Please pick a value from options.`
    }
    if (values.section !== undefined && !source.sections.includes(values.section)) {
        return `Invalid section: "${values.section}". Please pick a value from options.`
    }

    return null
}
