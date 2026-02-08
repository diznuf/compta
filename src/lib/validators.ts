import { z } from 'zod'

export const requestPayloadSchema = z.object({
    title: z.string().min(1),
    description: z.string().min(1),
    amount: z.number().or(z.string().transform((val) => Number(val))).refine((val) => !Number.isNaN(Number(val)), 'Amount must be a number'),
    category: z.string().min(1),
    paymentMode: z.string().min(1)
})

export const transactionPayloadSchema = z.object({
    date: z.union([z.string(), z.date()]),
    category: z.string().min(1),
    responsable: z.string().min(1),
    recuPar: z.string().min(1),
    paymentMode: z.string().min(1),
    section: z.string().min(1),
    amount: z.number().or(z.string().transform((val) => Number(val))).refine((val) => !Number.isNaN(Number(val)), 'Amount must be a number'),
    description: z.string().min(1),
    type: z.enum(['IN', 'OUT'])
})

export const transactionUpdateSchema = z.object({
    date: z.union([z.string(), z.date()]).optional(),
    category: z.string().min(1).optional(),
    responsable: z.string().min(1).optional(),
    recuPar: z.string().min(1).optional(),
    paymentMode: z.string().min(1).optional(),
    section: z.string().min(1).optional(),
    amount: z
        .number()
        .or(z.string().transform((val) => Number(val)))
        .refine((val) => !Number.isNaN(Number(val)), 'Amount must be a number')
        .optional(),
    description: z.string().min(1).optional(),
    type: z.enum(['IN', 'OUT']).optional()
})

export const requestUpdateSchema = z.object({
    title: z.string().min(1).optional(),
    description: z.string().min(1).optional(),
    amount: z
        .number()
        .or(z.string().transform((val) => Number(val)))
        .refine((val) => !Number.isNaN(Number(val)), 'Amount must be a number')
        .optional(),
    category: z.string().min(1).optional(),
    preferredPaymentMode: z.string().min(1).optional(),
    status: z.string().optional() // reserved for admin/superadmin
})
