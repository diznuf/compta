import { prisma } from '../src/lib/prisma'
import bcrypt from 'bcryptjs'
import { categories, paymentModes, sections } from '../src/lib/options'
import { defaultCountsInCaisseBalance, defaultPaymentModeCode } from '../src/lib/payment-modes'

async function main() {
    // Users
    const adminPassword = await bcrypt.hash('admin123', 10)
    const userPassword = await bcrypt.hash('user123', 10)
    await prisma.user.upsert({
        where: { email: 'admin@company.com' },
        update: {},
        create: {
            username: 'admin',
            email: 'admin@company.com',
            name: 'Super Admin',
            password: adminPassword,
            role: 'SUPERADMIN'
        }
    })

    await prisma.user.upsert({
        where: { email: 'accounting@company.com' },
        update: {},
        create: {
            username: 'accounting',
            email: 'accounting@company.com',
            name: 'Accountant',
            password: userPassword,
            role: 'ACCOUNTING'
        }
    })

    await prisma.user.upsert({
        where: { email: 'cashdesk@company.com' },
        update: {},
        create: {
            username: 'cashdesk',
            email: 'cashdesk@company.com',
            name: 'Cashier',
            password: userPassword,
            role: 'CASHDESK'
        }
    })

    await prisma.user.upsert({
        where: { email: 'magasin@company.com' },
        update: {},
        create: {
            username: 'magasin',
            email: 'magasin@company.com',
            name: 'Magasin Manager',
            password: userPassword,
            role: 'MAGASIN'
        }
    })

    await prisma.user.upsert({
        where: { email: 'genresources@company.com' },
        update: {},
        create: {
            username: 'genresources',
            email: 'genresources@company.com',
            name: 'General Resources',
            password: userPassword,
            role: 'GENERAL_RESOURCES'
        }
    })

    await prisma.user.upsert({
        where: { email: 'ceo@company.com' },
        update: {},
        create: {
            username: 'ceo',
            email: 'ceo@company.com',
            name: 'CEO',
            password: userPassword,
            role: 'CEO'
        }
    })

    // Options data
    for (const name of categories) {
        await prisma.category.upsert({ where: { name }, update: {}, create: { name } })
    }
    for (const name of paymentModes) {
        await prisma.paymentMode.upsert({
            where: { name },
            update: {
                countsInCaisseBalance: defaultCountsInCaisseBalance(name)
            },
            create: {
                name,
                code: defaultPaymentModeCode(name),
                countsInCaisseBalance: defaultCountsInCaisseBalance(name)
            }
        })
    }
    for (const name of sections) {
        await prisma.section.upsert({ where: { name }, update: {}, create: { name } })
    }

    console.log('Seed complete with users and options.')
}

main()
    .catch((e) => {
        console.error(e)
        process.exit(1)
    })
    .finally(async () => {
        await prisma.$disconnect()
    })
