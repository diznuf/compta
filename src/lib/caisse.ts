import { isAdmin } from './authz'

export const caisseEditableStatuses = ['OPEN', 'SUBMITTED', 'RETURNED_FOR_CORRECTION'] as const
export const defaultCaisseOpeningBalance = 20000

export function canAccessCaisse(role?: string) {
    if (!role) return false
    return role === 'CASHDESK' || isAdmin(role)
}

export function canEditCaisse(role?: string, dayStatus?: string) {
    if (!canAccessCaisse(role)) return false
    if (!dayStatus) return true
    return dayStatus !== 'VALIDATED'
}

export function toDayKey(date: Date) {
    const y = date.getFullYear()
    const m = String(date.getMonth() + 1).padStart(2, '0')
    const d = String(date.getDate()).padStart(2, '0')
    return `${y}-${m}-${d}`
}

export function dayKeyToDate(day: string) {
    return new Date(`${day}T00:00:00`)
}

export function parseBusinessDateInput(value: string | Date) {
    if (value instanceof Date) {
        return dayKeyToDate(toDayKey(value))
    }

    const trimmed = String(value).trim()
    const dayKey = /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : toDayKey(new Date(trimmed))
    return dayKeyToDate(dayKey)
}

export function moveDay(day: string, offset: number) {
    const current = dayKeyToDate(day)
    current.setDate(current.getDate() + offset)
    return toDayKey(current)
}

export function movementLabel(type: string) {
    return type === 'IN' ? 'Encaissement' : 'Decaissement'
}
