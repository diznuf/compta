import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

function toDayKey(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

async function pickUserId() {
  const cashdesk = await prisma.user.findFirst({
    where: { role: 'CASHDESK' },
    select: { id: true }
  })
  if (cashdesk) return cashdesk.id

  const admin = await prisma.user.findFirst({
    where: { role: 'SUPERADMIN' },
    select: { id: true }
  })
  if (admin) return admin.id

  throw new Error('No CASHDESK or SUPERADMIN user found. Run the main seed first.')
}

async function pickPaymentMode(preferredNames, fallbackCode) {
  for (const name of preferredNames) {
    const mode = await prisma.paymentMode.findFirst({
      where: { name },
      select: { id: true, name: true }
    })
    if (mode) return mode
  }

  if (fallbackCode) {
    const mode = await prisma.paymentMode.findFirst({
      where: { code: fallbackCode },
      select: { id: true, name: true }
    })
    if (mode) return mode
  }

  const fallback = await prisma.paymentMode.findFirst({
    orderBy: { createdAt: 'asc' },
    select: { id: true, name: true }
  })
  if (!fallback) throw new Error('No payment modes found.')
  return fallback
}

async function main() {
  const demoDay = process.env.CAISSE_PRINT_DEMO_DAY || toDayKey(new Date())
  const openingBalance = Number(process.env.CAISSE_PRINT_DEMO_OPENING || '20000')
  const userId = await pickUserId()

  const [category, section] = await Promise.all([
    prisma.category.findFirst({ orderBy: { createdAt: 'asc' }, select: { name: true } }),
    prisma.section.findFirst({ orderBy: { createdAt: 'asc' }, select: { name: true } })
  ])

  if (!category || !section) {
    throw new Error('Categories and sections must exist before running this seed.')
  }

  const [cashMode, preFactureMode, transferMode, checkMode] = await Promise.all([
    pickPaymentMode(['Espèces', 'Especes'], 'CASH'),
    pickPaymentMode(['PRE FACTURE', 'Pre Facture'], 'PRE_INVOICE'),
    pickPaymentMode(['Virement'], 'BANK_TRANSFER'),
    pickPaymentMode(['Chèque', 'Cheque'], 'CHECK')
  ])

  const dayDate = new Date(`${demoDay}T00:00:00`)

  const day = await prisma.caisseDay.upsert({
    where: { day: demoDay },
    update: {},
    create: {
      day: demoDay,
      date: dayDate,
      status: 'OPEN',
      openingBalance,
      createdById: userId
    },
    select: { id: true, day: true }
  })

  const demoMovements = [
    { type: 'IN', paymentMode: cashMode.name, amount: 45000, description: '[PRINT DEMO] N° OR 001', responsable: 'Client Comptoir', recuPar: 'Caissier' },
    { type: 'OUT', paymentMode: cashMode.name, amount: 12000, description: '[PRINT DEMO] N° Facture 002', responsable: 'Achat urgent', recuPar: 'Caissier' },
    { type: 'IN', paymentMode: preFactureMode.name, amount: 32000, description: '[PRINT DEMO] N° OR 003', responsable: 'Client chantier', recuPar: 'Caissier' },
    { type: 'IN', paymentMode: transferMode.name, amount: 18000, description: '[PRINT DEMO] Virement client 004', responsable: 'Entreprise A', recuPar: 'Caissier' },
    { type: 'OUT', paymentMode: checkMode.name, amount: 9000, description: '[PRINT DEMO] Cheque fournisseur 005', responsable: 'Fournisseur B', recuPar: 'Caissier' },
    { type: 'OUT', paymentMode: transferMode.name, amount: 6000, description: '[PRINT DEMO] Virement charge 006', responsable: 'Prestataire C', recuPar: 'Caissier' }
  ]

  const existingDescriptions = new Set(
    (
      await prisma.caisseMovement.findMany({
        where: {
          caisseDayId: day.id,
          description: { in: demoMovements.map((movement) => movement.description) }
        },
        select: { description: true }
      })
    ).map((movement) => movement.description)
  )

  for (const movement of demoMovements) {
    if (existingDescriptions.has(movement.description)) continue

    const mode = [cashMode, preFactureMode, transferMode, checkMode].find((item) => item.name === movement.paymentMode)
    if (!mode) continue

    await prisma.caisseMovement.create({
      data: {
        date: dayDate,
        category: category.name,
        responsable: movement.responsable,
        recuPar: movement.recuPar,
        paymentMode: mode.name,
        paymentModeId: mode.id,
        section: section.name,
        amount: movement.amount,
        description: movement.description,
        type: movement.type,
        caisseDayId: day.id,
        createdById: userId
      }
    })
  }

  console.log(`Caisse print demo ready for ${day.day}. Open /caisse?day=${day.day} and use Imprimer.`)
}

main()
  .catch((error) => {
    console.error(error)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
