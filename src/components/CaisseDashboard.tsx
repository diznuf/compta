'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { CheckCircle2, ChevronDown, ChevronRight, Clock3, Printer, RotateCcw, Send } from 'lucide-react'
import { isAdmin } from '@/lib/authz'
import { dayKeyToDate, movementLabel, moveDay, toDayKey } from '@/lib/caisse'

type Role = Parameters<typeof isAdmin>[0]

type DaySummary = {
    id: string
    day: string
    status: string
    openingBalance: number
    closingBalance: number | null
    movementCount: number
    totalIn: number
    totalOut: number
}

type CaisseTableView = 'days' | 'months'

type MonthSummary = {
    monthKey: string
    dayCount: number
    movementCount: number
    totalIn: number
    totalOut: number
    net: number
    latestDay: string
}

type MonthDayDetails = {
    id: string
    day: string
    status: string
    openingBalance: number
    movements: Movement[]
}

type Movement = {
    id: string
    date: string
    category: string
    responsable: string
    recuPar: string
    paymentMode: string
    section: string
    amount: number
    description: string
    type: string
    recapTransaction: { id: string } | null
    countsInBalance: boolean
}

type RunningMovement = Movement & { runningBalance: number }

type DayDetails = {
    id: string
    day: string
    status: string
    openingBalance: number
    closingBalance: number | null
    printedAt: string | null
    correctionReason: string | null
    movements: Movement[]
}

type MovementForm = {
    date: string
    type: 'IN' | 'OUT'
    category: string
    description: string
    amount: string
    paymentMode: string
    section: string
    responsable: string
    recuPar: string
}

type MovementTypeFilter = 'ALL' | 'IN' | 'OUT'

type MovementTableFilters = {
    search: string
    type: MovementTypeFilter
    category: string
    paymentMode: string
    section: string
    dateFrom: string
    dateTo: string
}

type FormOptions = {
    categories: string[]
    paymentModes: string[]
    sections: string[]
}

type OptionGroupKey = 'categories' | 'paymentModes' | 'sections'
type OptionOrderState = Record<OptionGroupKey, string[]>
type MovementFieldKey = 'date' | 'type' | 'category' | 'amount' | 'paymentMode' | 'section' | 'responsable' | 'recuPar'

const DEFAULT_MOVEMENT_FIELD_ORDER: MovementFieldKey[] = ['date', 'type', 'category', 'amount', 'paymentMode', 'section', 'responsable', 'recuPar']
const MOVEMENT_FIELD_LABELS: Record<MovementFieldKey, string> = {
    date: 'Date',
    type: 'Mouvement',
    category: 'Categorie',
    amount: 'Montant',
    paymentMode: 'Mode de paiement',
    section: 'Section',
    responsable: 'Responsable',
    recuPar: 'Recu par'
}
const OPTION_GROUP_LABELS: Record<OptionGroupKey, string> = {
    categories: 'Categories',
    paymentModes: 'Modes de paiement',
    sections: 'Sections'
}
const ALL_FILTER_VALUE = '__ALL__'
const initialMovementTableFilters: MovementTableFilters = {
    search: '',
    type: 'ALL',
    category: ALL_FILTER_VALUE,
    paymentMode: ALL_FILTER_VALUE,
    section: ALL_FILTER_VALUE,
    dateFrom: '',
    dateTo: ''
}
const FIELD_ORDER_STORAGE_KEY = 'caisse:movement-field-order'
const OPTION_ORDER_STORAGE_KEY = 'caisse:movement-option-order'

function initialMovementForm(selectedDayKey: string, formOptions: FormOptions): MovementForm {
    return {
        date: selectedDayKey,
        type: 'IN',
        category: formOptions.categories[0] ?? '',
        description: '',
        amount: '',
        paymentMode: formOptions.paymentModes[0] ?? '',
        section: formOptions.sections[0] ?? '',
        responsable: '',
        recuPar: ''
    }
}

function withCurrentOption(options: string[], current: string) {
    if (!current || options.includes(current)) return options
    return [current, ...options]
}

function uniqueStrings(values: string[]) {
    return Array.from(new Set(values))
}

function moveItemInArray<T>(items: T[], sourceIndex: number, targetIndex: number) {
    if (sourceIndex === targetIndex) return items
    const next = [...items]
    const [item] = next.splice(sourceIndex, 1)
    next.splice(targetIndex, 0, item)
    return next
}

function orderValuesByPreference(values: string[], preferredOrder: string[]) {
    const uniqueValues = uniqueStrings(values)
    const remaining = new Set(uniqueValues)
    const next: string[] = []

    for (const value of preferredOrder) {
        if (remaining.has(value)) {
            next.push(value)
            remaining.delete(value)
        }
    }

    for (const value of uniqueValues) {
        if (remaining.has(value)) {
            next.push(value)
            remaining.delete(value)
        }
    }

    return next
}

function isMovementFieldKey(value: string): value is MovementFieldKey {
    return DEFAULT_MOVEMENT_FIELD_ORDER.includes(value as MovementFieldKey)
}

function sanitizeMovementFieldOrder(value: unknown): MovementFieldKey[] {
    if (!Array.isArray(value)) return [...DEFAULT_MOVEMENT_FIELD_ORDER]
    const seen = new Set<MovementFieldKey>()
    const next: MovementFieldKey[] = []

    for (const item of value) {
        if (typeof item !== 'string' || !isMovementFieldKey(item) || seen.has(item)) continue
        seen.add(item)
        next.push(item)
    }

    for (const key of DEFAULT_MOVEMENT_FIELD_ORDER) {
        if (!seen.has(key)) next.push(key)
    }

    return next
}

function initialOptionOrder(formOptions: FormOptions): OptionOrderState {
    return {
        categories: uniqueStrings(formOptions.categories),
        paymentModes: uniqueStrings(formOptions.paymentModes),
        sections: uniqueStrings(formOptions.sections)
    }
}

function sanitizeOptionOrder(value: unknown, formOptions: FormOptions): OptionOrderState {
    const fallback = initialOptionOrder(formOptions)
    if (!value || typeof value !== 'object') return fallback

    const input = value as Partial<Record<OptionGroupKey, unknown>>
    const toStringList = (candidate: unknown) => (Array.isArray(candidate) ? candidate.filter((item): item is string => typeof item === 'string') : [])

    return {
        categories: orderValuesByPreference(fallback.categories, toStringList(input.categories)),
        paymentModes: orderValuesByPreference(fallback.paymentModes, toStringList(input.paymentModes)),
        sections: orderValuesByPreference(fallback.sections, toStringList(input.sections))
    }
}

function readStoredMovementFieldOrder() {
    if (typeof window === 'undefined') return [...DEFAULT_MOVEMENT_FIELD_ORDER]
    try {
        const raw = window.localStorage.getItem(FIELD_ORDER_STORAGE_KEY)
        return raw ? sanitizeMovementFieldOrder(JSON.parse(raw)) : [...DEFAULT_MOVEMENT_FIELD_ORDER]
    } catch {
        return [...DEFAULT_MOVEMENT_FIELD_ORDER]
    }
}

function readStoredOptionOrder(formOptions: FormOptions) {
    if (typeof window === 'undefined') return initialOptionOrder(formOptions)
    try {
        const raw = window.localStorage.getItem(OPTION_ORDER_STORAGE_KEY)
        return raw ? sanitizeOptionOrder(JSON.parse(raw), formOptions) : initialOptionOrder(formOptions)
    } catch {
        return initialOptionOrder(formOptions)
    }
}

function dayStatusMeta(status: string) {
    if (status === 'OPEN') return { label: 'Ouverte', className: 'bg-blue-100 text-blue-700' }
    if (status === 'SUBMITTED') return { label: 'Soumise', className: 'bg-amber-100 text-amber-700' }
    if (status === 'RETURNED_FOR_CORRECTION') return { label: 'Retour correction', className: 'bg-rose-100 text-rose-700' }
    if (status === 'VALIDATED') return { label: 'Validee', className: 'bg-emerald-100 text-emerald-700' }
    return { label: status, className: 'bg-slate-100 text-slate-700' }
}

function formatDayLabel(day: string) {
    return new Date(`${day}T00:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })
}

function formatMoney(amount: number) {
    const formatted = new Intl.NumberFormat('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    }).format(amount)

    return `${formatted.replace(/,/g, ' ')} DA`
}

function formatSignedMoney(amount: number) {
    return `${amount >= 0 ? '+' : '-'}${formatMoney(Math.abs(amount))}`
}

function formatMonthLabel(monthKey: string) {
    const match = /^(\d{4})-(\d{2})$/.exec(monthKey)
    if (!match) return monthKey
    const year = Number(match[1])
    const month = Number(match[2])
    if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) return monthKey
    return new Date(year, month - 1, 1).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
}

function buildCaisseHref({ day, month, view }: { day?: string; month?: string; view?: CaisseTableView }) {
    const params = new URLSearchParams()
    if (view) params.set('view', view)
    if (month) params.set('month', month)
    if (day) params.set('day', day)
    return `?${params.toString()}`
}

function formatDateTime(value: string | null) {
    if (!value) return '-'
    return new Date(value).toLocaleString('fr-FR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    })
}

export function CaisseDashboard({
    userRole,
    currentUserName,
    selectedDayKey,
    selectedMonthKey,
    selectedView,
    days,
    monthSummaries,
    monthDayDetails,
    currentDay,
    formOptions,
    defaultOpeningBalance
}: {
    userRole: Role
    currentUserName: string
    selectedDayKey: string
    selectedMonthKey: string
    selectedView: CaisseTableView
    days: DaySummary[]
    monthSummaries: MonthSummary[]
    monthDayDetails: MonthDayDetails[]
    currentDay: DayDetails | null
    formOptions: FormOptions
    defaultOpeningBalance: number
}) {
    const [loadingAction, setLoadingAction] = useState<string | null>(null)
    const [editingMovementId, setEditingMovementId] = useState<string | null>(null)
    const [movementForm, setMovementForm] = useState<MovementForm>(() => initialMovementForm(selectedDayKey, formOptions))
    const [expandedMonthDays, setExpandedMonthDays] = useState<string[]>(() => (selectedDayKey ? [selectedDayKey] : []))
    const [movementFieldOrder, setMovementFieldOrder] = useState<MovementFieldKey[]>(readStoredMovementFieldOrder)
    const [draggingField, setDraggingField] = useState<MovementFieldKey | null>(null)
    const [isFieldReorderMode, setIsFieldReorderMode] = useState(false)
    const [optionOrder, setOptionOrder] = useState<OptionOrderState>(() => readStoredOptionOrder(formOptions))
    const [draggingOption, setDraggingOption] = useState<{ group: OptionGroupKey; value: string } | null>(null)
    const [isOptionReorderMode, setIsOptionReorderMode] = useState(false)
    const [tableFilters, setTableFilters] = useState<MovementTableFilters>(initialMovementTableFilters)
    const [groupByCategory, setGroupByCategory] = useState(true)

    const isAdminUser = isAdmin(userRole)
    const canEditDay = !!currentDay && currentDay.status !== 'VALIDATED' && (userRole === 'CASHDESK' || isAdminUser)
    const canSubmitDay = canEditDay
    const canReturnDay = !!currentDay && currentDay.status !== 'VALIDATED' && isAdminUser
    const canValidateDay = !!currentDay && currentDay.status === 'SUBMITTED' && isAdminUser
    const todayDayKey = toDayKey(new Date())
    const canCreateSelectedDay = selectedDayKey === todayDayKey
    const hasAllMovementOptions = formOptions.categories.length > 0 && formOptions.paymentModes.length > 0 && formOptions.sections.length > 0

    const orderedMovements = useMemo(() => {
        if (!currentDay) return []
        return [...currentDay.movements].sort((a, b) => dayKeyToDate(a.date).getTime() - dayKeyToDate(b.date).getTime())
    }, [currentDay])

    const totals = useMemo(() => {
        const totalIn = orderedMovements.filter((m) => m.countsInBalance && m.type === 'IN').reduce((s, m) => s + m.amount, 0)
        const totalOut = orderedMovements.filter((m) => m.countsInBalance && m.type === 'OUT').reduce((s, m) => s + m.amount, 0)
        const opening = currentDay?.openingBalance ?? 0
        return { opening, totalIn, totalOut, closing: opening + totalIn - totalOut }
    }, [orderedMovements, currentDay])

    const running = useMemo(() => {
        if (!currentDay) return []
        return orderedMovements.reduce<RunningMovement[]>((acc, m) => {
            const prev = acc.length ? acc[acc.length - 1].runningBalance : currentDay.openingBalance
            const next = !m.countsInBalance ? prev : prev + (m.type === 'IN' ? m.amount : -m.amount)
            acc.push({ ...m, runningBalance: next })
            return acc
        }, [])
    }, [orderedMovements, currentDay])

    const movementTableFilterOptions = useMemo(() => {
        const categories = uniqueStrings(running.map((movement) => movement.category)).sort((a, b) => a.localeCompare(b, 'fr'))
        const paymentModes = uniqueStrings(running.map((movement) => movement.paymentMode)).sort((a, b) => a.localeCompare(b, 'fr'))
        const sections = uniqueStrings(running.map((movement) => movement.section)).sort((a, b) => a.localeCompare(b, 'fr'))
        return { categories, paymentModes, sections }
    }, [running])

    const filteredRunning = useMemo(() => {
        const search = tableFilters.search.trim().toLowerCase()

        return running.filter((movement) => {
            if (tableFilters.type !== 'ALL' && movement.type !== tableFilters.type) return false
            if (tableFilters.category !== ALL_FILTER_VALUE && movement.category !== tableFilters.category) return false
            if (tableFilters.paymentMode !== ALL_FILTER_VALUE && movement.paymentMode !== tableFilters.paymentMode) return false
            if (tableFilters.section !== ALL_FILTER_VALUE && movement.section !== tableFilters.section) return false
            if (tableFilters.dateFrom && movement.date < tableFilters.dateFrom) return false
            if (tableFilters.dateTo && movement.date > tableFilters.dateTo) return false

            if (search) {
                const haystack = [
                    movement.category,
                    movement.paymentMode,
                    movement.section,
                    movement.description,
                    movement.responsable,
                    movement.recuPar,
                    movementLabel(movement.type),
                    movement.date
                ]
                    .join(' ')
                    .toLowerCase()

                if (!haystack.includes(search)) return false
            }

            return true
        })
    }, [running, tableFilters])

    const groupedFilteredRunning = useMemo(() => {
        const sorted = [...filteredRunning].sort((a, b) => {
            const categoryDiff = a.category.localeCompare(b.category, 'fr')
            if (categoryDiff !== 0) return categoryDiff

            const dateDiff = a.date.localeCompare(b.date)
            if (dateDiff !== 0) return dateDiff

            return a.id.localeCompare(b.id)
        })

        const groups = new Map<string, RunningMovement[]>()
        for (const movement of sorted) {
            const current = groups.get(movement.category) ?? []
            current.push(movement)
            groups.set(movement.category, current)
        }

        let startRef = 1
        return Array.from(groups.entries()).map(([category, items]) => {
            const totalIn = items.filter((item) => item.type === 'IN').reduce((sum, item) => sum + item.amount, 0)
            const totalOut = items.filter((item) => item.type === 'OUT').reduce((sum, item) => sum + item.amount, 0)
            const result = { category, items, startRef, totalIn, totalOut }
            startRef += items.length
            return result
        })
    }, [filteredRunning])

    const paymentModeBreakdown = useMemo(() => {
        const groups = new Map<string, {
            paymentMode: string
            entryCount: number
            totalIn: number
            totalOut: number
            countsInBalance: boolean
        }>()

        for (const movement of orderedMovements) {
            const existing = groups.get(movement.paymentMode) ?? {
                paymentMode: movement.paymentMode,
                entryCount: 0,
                totalIn: 0,
                totalOut: 0,
                countsInBalance: movement.countsInBalance
            }

            existing.entryCount += 1
            existing.countsInBalance = existing.countsInBalance || movement.countsInBalance

            if (movement.type === 'IN') {
                existing.totalIn += movement.amount
            } else {
                existing.totalOut += movement.amount
            }

            groups.set(movement.paymentMode, existing)
        }

        return Array.from(groups.values())
            .sort((a, b) => a.paymentMode.localeCompare(b.paymentMode, 'fr'))
            .map((row) => ({
                ...row,
                net: row.totalIn - row.totalOut
            }))
    }, [orderedMovements])

    const monthPaymentModeBreakdown = useMemo(() => {
        const groups = new Map<string, {
            paymentMode: string
            entryCount: number
            totalIn: number
            totalOut: number
            countsInBalance: boolean
        }>()

        for (const day of monthDayDetails) {
            for (const movement of day.movements) {
                const existing = groups.get(movement.paymentMode) ?? {
                    paymentMode: movement.paymentMode,
                    entryCount: 0,
                    totalIn: 0,
                    totalOut: 0,
                    countsInBalance: movement.countsInBalance
                }

                existing.entryCount += 1
                existing.countsInBalance = existing.countsInBalance || movement.countsInBalance

                if (movement.type === 'IN') {
                    existing.totalIn += movement.amount
                } else {
                    existing.totalOut += movement.amount
                }

                groups.set(movement.paymentMode, existing)
            }
        }

        return Array.from(groups.values())
            .sort((a, b) => a.paymentMode.localeCompare(b.paymentMode, 'fr'))
            .map((row) => ({
                ...row,
                net: row.totalIn - row.totalOut
            }))
    }, [monthDayDetails])

    const monthDetailRows = useMemo(() => {
        return monthDayDetails.map((day) => {
            const rows = day.movements.reduce<Array<Movement & { runningBalance: number }>>((acc, movement) => {
                const prev = acc.length ? acc[acc.length - 1].runningBalance : day.openingBalance
                const next = movement.countsInBalance ? prev + (movement.type === 'IN' ? movement.amount : -movement.amount) : prev
                acc.push({ ...movement, runningBalance: next })
                return acc
            }, [])

            const totalIn = rows.filter((movement) => movement.countsInBalance && movement.type === 'IN').reduce((sum, movement) => sum + movement.amount, 0)
            const totalOut = rows.filter((movement) => movement.countsInBalance && movement.type === 'OUT').reduce((sum, movement) => sum + movement.amount, 0)

            return {
                id: day.id,
                day: day.day,
                status: day.status,
                openingBalance: day.openingBalance,
                totalIn,
                totalOut,
                movementCount: rows.length,
                closingBalance: rows.length ? rows[rows.length - 1].runningBalance : day.openingBalance,
                rows
            }
        })
    }, [monthDayDetails])

    const monthPrintTotals = useMemo(() => {
        return monthDetailRows.reduce(
            (acc, row) => {
                acc.movementCount += row.movementCount
                acc.totalIn += row.totalIn
                acc.totalOut += row.totalOut
                return acc
            },
            { movementCount: 0, totalIn: 0, totalOut: 0 }
        )
    }, [monthDetailRows])

    const monthPrintOpening = defaultOpeningBalance
    const monthPrintClosing = monthPrintOpening + monthPrintTotals.totalIn - monthPrintTotals.totalOut

    const monthStatusSummary = useMemo(() => {
        const counts = new Map<string, number>()
        for (const row of monthDetailRows) {
            counts.set(row.status, (counts.get(row.status) ?? 0) + 1)
        }
        return Array.from(counts.entries())
            .map(([status, count]) => ({ status, label: dayStatusMeta(status).label, count }))
            .sort((a, b) => a.label.localeCompare(b.label, 'fr'))
    }, [monthDetailRows])

    const toggleMonthDay = (day: string) => {
        setExpandedMonthDays((current) => (current.includes(day) ? current.filter((value) => value !== day) : [...current, day]))
    }

    const normalizedOptionOrder = useMemo(() => sanitizeOptionOrder(optionOrder, formOptions), [optionOrder, formOptions])

    useEffect(() => {
        try {
            window.localStorage.setItem(FIELD_ORDER_STORAGE_KEY, JSON.stringify(movementFieldOrder))
        } catch {
            // Ignore storage failures.
        }
    }, [movementFieldOrder])

    useEffect(() => {
        try {
            window.localStorage.setItem(OPTION_ORDER_STORAGE_KEY, JSON.stringify(normalizedOptionOrder))
        } catch {
            // Ignore storage failures.
        }
    }, [normalizedOptionOrder])

    const categoryOptions = useMemo(
        () => orderValuesByPreference(withCurrentOption(formOptions.categories, movementForm.category), normalizedOptionOrder.categories),
        [formOptions.categories, movementForm.category, normalizedOptionOrder.categories]
    )
    const paymentModeOptions = useMemo(
        () => orderValuesByPreference(withCurrentOption(formOptions.paymentModes, movementForm.paymentMode), normalizedOptionOrder.paymentModes),
        [formOptions.paymentModes, movementForm.paymentMode, normalizedOptionOrder.paymentModes]
    )
    const sectionOptions = useMemo(
        () => orderValuesByPreference(withCurrentOption(formOptions.sections, movementForm.section), normalizedOptionOrder.sections),
        [formOptions.sections, movementForm.section, normalizedOptionOrder.sections]
    )

    const prevDay = moveDay(selectedDayKey, -1)
    const nextDay = moveDay(selectedDayKey, 1)
    const selectedMonthLabel = formatMonthLabel(selectedMonthKey)
    const dayViewHref = buildCaisseHref({ view: 'days', month: selectedMonthKey, day: selectedDayKey })
    const monthViewHref = buildCaisseHref({ view: 'months', month: selectedMonthKey, day: selectedDayKey })
    const prevDayHref = buildCaisseHref({ view: 'days', month: prevDay.slice(0, 7), day: prevDay })
    const nextDayHref = buildCaisseHref({ view: 'days', month: nextDay.slice(0, 7), day: nextDay })

    const createDay = async () => {
        if (!canCreateSelectedDay) return
        setLoadingAction('create-day')
        const res = await fetch('/api/caisse/days', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ day: selectedDayKey })
        })
        if (res.ok) {
            window.location.reload()
            return
        }
        const data = await res.json().catch(() => null)
        alert(data?.error || 'Impossible de creer la journee')
        setLoadingAction(null)
    }

    const startEditMovement = (m: Movement) => {
        setEditingMovementId(m.id)
        setMovementForm({
            date: m.date.slice(0, 10),
            type: m.type === 'IN' ? 'IN' : 'OUT',
            category: m.category,
            description: m.description,
            amount: String(m.amount),
            paymentMode: m.paymentMode,
            section: m.section,
            responsable: m.responsable,
            recuPar: m.recuPar
        })
    }

    const resetMovementForm = () => {
        setEditingMovementId(null)
        setMovementForm(initialMovementForm(selectedDayKey, formOptions))
    }

    const saveMovement = async () => {
        if (!currentDay) return
        if (!hasAllMovementOptions) {
            alert('Options manquantes. Configurez categories, modes de paiement et sections.')
            return
        }
        if (!movementForm.category || !movementForm.paymentMode || !movementForm.section) {
            alert('Categorie, mode de paiement et section sont obligatoires.')
            return
        }
        setLoadingAction('save-movement')
        const payload = { ...movementForm, amount: Number(movementForm.amount), date: movementForm.date }
        const endpoint = editingMovementId ? `/api/caisse/movements/${editingMovementId}` : `/api/caisse/days/${currentDay.id}/movements`
        const method = editingMovementId ? 'PATCH' : 'POST'
        const res = await fetch(endpoint, {
            method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        })
        if (res.ok) {
            window.location.reload()
            return
        }
        const data = await res.json().catch(() => null)
        alert(data?.error || 'Impossible de sauvegarder le mouvement')
        setLoadingAction(null)
    }

    const deleteMovement = async (movement: Movement) => {
        if (!window.confirm('Supprimer ce mouvement ?')) return
        setLoadingAction(`delete-${movement.id}`)
        const res = await fetch(`/api/caisse/movements/${movement.id}`, { method: 'DELETE' })
        if (res.ok) {
            window.location.reload()
            return
        }
        const data = await res.json().catch(() => null)
        alert(data?.error || 'Impossible de supprimer le mouvement')
        setLoadingAction(null)
    }

    const submitSimpleAction = async (name: string, endpoint: string, body?: unknown) => {
        setLoadingAction(name)
        const res = await fetch(endpoint, {
            method: 'POST',
            headers: body ? { 'Content-Type': 'application/json' } : undefined,
            body: body ? JSON.stringify(body) : undefined
        })
        if (res.ok) {
            if (name === 'print') window.print()
            window.location.reload()
            return
        }
        const data = await res.json().catch(() => null)
        alert(data?.error || 'Operation impossible')
        setLoadingAction(null)
    }

    const moveFieldBefore = (source: MovementFieldKey, target: MovementFieldKey) => {
        setMovementFieldOrder((current) => {
            const sourceIndex = current.indexOf(source)
            const targetIndex = current.indexOf(target)
            if (sourceIndex === -1 || targetIndex === -1) return current
            return moveItemInArray(current, sourceIndex, targetIndex)
        })
    }

    const moveOptionBefore = (group: OptionGroupKey, source: string, target: string) => {
        setOptionOrder((currentRaw) => {
            const current = sanitizeOptionOrder(currentRaw, formOptions)
            const options = current[group]
            const sourceIndex = options.indexOf(source)
            const targetIndex = options.indexOf(target)
            if (sourceIndex === -1 || targetIndex === -1) return current
            return { ...current, [group]: moveItemInArray(options, sourceIndex, targetIndex) }
        })
    }

    const moveOptionByOffset = (group: OptionGroupKey, value: string, offset: number) => {
        setOptionOrder((currentRaw) => {
            const current = sanitizeOptionOrder(currentRaw, formOptions)
            const options = current[group]
            const sourceIndex = options.indexOf(value)
            const targetIndex = sourceIndex + offset
            if (sourceIndex === -1 || targetIndex < 0 || targetIndex >= options.length) return current
            return { ...current, [group]: moveItemInArray(options, sourceIndex, targetIndex) }
        })
    }

    const resetMovementPreferences = () => {
        setMovementFieldOrder([...DEFAULT_MOVEMENT_FIELD_ORDER])
        setOptionOrder(initialOptionOrder(formOptions))
        setIsFieldReorderMode(false)
        setIsOptionReorderMode(false)
    }

    const updateTableFilter = <K extends keyof MovementTableFilters>(key: K, value: MovementTableFilters[K]) => {
        setTableFilters((current) => ({ ...current, [key]: value }))
    }

    const resetTableFilters = () => {
        setTableFilters(initialMovementTableFilters)
    }

    const optionGroupKeys: OptionGroupKey[] = ['categories', 'paymentModes', 'sections']

    const renderMovementFieldInput = (fieldKey: MovementFieldKey) => {
        if (fieldKey === 'date') {
            return (
                <input
                    type="date"
                    value={movementForm.date}
                    onChange={(e) => setMovementForm((v) => ({ ...v, date: e.target.value }))}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                />
            )
        }
        if (fieldKey === 'type') {
            return (
                <select
                    value={movementForm.type}
                    onChange={(e) => setMovementForm((v) => ({ ...v, type: e.target.value as 'IN' | 'OUT' }))}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                >
                    <option value="IN">Encaissement</option>
                    <option value="OUT">Decaissement</option>
                </select>
            )
        }
        if (fieldKey === 'category') {
            return (
                <select
                    value={movementForm.category}
                    onChange={(e) => setMovementForm((v) => ({ ...v, category: e.target.value }))}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                    disabled={!categoryOptions.length}
                >
                    {!categoryOptions.length && <option value="">Aucune categorie</option>}
                    {categoryOptions.map((category) => (
                        <option key={category} value={category}>
                            {category}
                        </option>
                    ))}
                </select>
            )
        }
        if (fieldKey === 'amount') {
            return (
                <input
                    placeholder="Montant"
                    type="number"
                    step="0.01"
                    value={movementForm.amount}
                    onChange={(e) => setMovementForm((v) => ({ ...v, amount: e.target.value }))}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                />
            )
        }
        if (fieldKey === 'paymentMode') {
            return (
                <select
                    value={movementForm.paymentMode}
                    onChange={(e) => setMovementForm((v) => ({ ...v, paymentMode: e.target.value }))}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                    disabled={!paymentModeOptions.length}
                >
                    {!paymentModeOptions.length && <option value="">Aucun mode</option>}
                    {paymentModeOptions.map((paymentMode) => (
                        <option key={paymentMode} value={paymentMode}>
                            {paymentMode}
                        </option>
                    ))}
                </select>
            )
        }
        if (fieldKey === 'section') {
            return (
                <select
                    value={movementForm.section}
                    onChange={(e) => setMovementForm((v) => ({ ...v, section: e.target.value }))}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                    disabled={!sectionOptions.length}
                >
                    {!sectionOptions.length && <option value="">Aucune section</option>}
                    {sectionOptions.map((section) => (
                        <option key={section} value={section}>
                            {section}
                        </option>
                    ))}
                </select>
            )
        }
        if (fieldKey === 'responsable') {
            return (
                <input
                    placeholder="Responsable (optionnel)"
                    value={movementForm.responsable}
                    onChange={(e) => setMovementForm((v) => ({ ...v, responsable: e.target.value }))}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                />
            )
        }
        return (
            <input
                placeholder="Recu par"
                value={movementForm.recuPar}
                onChange={(e) => setMovementForm((v) => ({ ...v, recuPar: e.target.value }))}
                className="w-full border border-slate-300 rounded-lg px-3 py-2"
            />
        )
    }

    return (
        <div className="space-y-6">
            {selectedView === 'days' && currentDay && (
                <section className="hidden print:block space-y-6 text-black">
                    <div className="border-b-2 border-slate-900 pb-4">
                        <div className="flex items-start justify-between gap-6">
                            <div>
                                <h1 className="text-2xl font-bold uppercase tracking-wide">Journal de caisse</h1>
                                <p className="mt-2 text-sm">Journee: {formatDayLabel(currentDay.day)}</p>
                                <p className="text-sm">Statut: {dayStatusMeta(currentDay.status).label}</p>
                            </div>
                            <div className="text-right text-sm">
                                <p>Date impression: {formatDateTime(currentDay.printedAt)}</p>
                                <p>Imprime par: {currentUserName}</p>
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-5 gap-3">
                        <div className="rounded-lg border border-slate-300 p-3">
                            <div className="text-[11px] uppercase tracking-wide text-slate-500">Solde initial</div>
                            <div className="mt-2 text-lg font-bold">{formatMoney(totals.opening)}</div>
                        </div>
                        <div className="rounded-lg border border-slate-300 p-3">
                            <div className="text-[11px] uppercase tracking-wide text-slate-500">Encaissement</div>
                            <div className="mt-2 text-lg font-bold text-emerald-700">{formatMoney(totals.totalIn)}</div>
                        </div>
                        <div className="rounded-lg border border-slate-300 p-3">
                            <div className="text-[11px] uppercase tracking-wide text-slate-500">Decaissement</div>
                            <div className="mt-2 text-lg font-bold text-rose-700">{formatMoney(totals.totalOut)}</div>
                        </div>
                        <div className="rounded-lg border border-slate-300 p-3">
                            <div className="text-[11px] uppercase tracking-wide text-slate-500">Solde cloture</div>
                            <div className="mt-2 text-lg font-bold text-indigo-700">{formatMoney(totals.closing)}</div>
                        </div>
                        <div className="rounded-lg border border-slate-300 p-3">
                            <div className="text-[11px] uppercase tracking-wide text-slate-500">Ecritures</div>
                            <div className="mt-2 text-lg font-bold">{running.length}</div>
                        </div>
                    </div>

                    <div>
                        <h2 className="text-lg font-semibold">Statistiques par mode de paiement</h2>
                        <table className="mt-3 w-full border-collapse text-sm">
                            <thead>
                                <tr className="bg-slate-100">
                                    <th className="border border-slate-300 px-3 py-2 text-left">Mode</th>
                                    <th className="border border-slate-300 px-3 py-2 text-right">Ecritures</th>
                                    <th className="border border-slate-300 px-3 py-2 text-right">Encaissement</th>
                                    <th className="border border-slate-300 px-3 py-2 text-right">Decaissement</th>
                                    <th className="border border-slate-300 px-3 py-2 text-right">Net</th>
                                    <th className="border border-slate-300 px-3 py-2 text-center">Compte caisse</th>
                                </tr>
                            </thead>
                            <tbody>
                                {paymentModeBreakdown.map((row) => (
                                    <tr key={row.paymentMode}>
                                        <td className="border border-slate-300 px-3 py-2 font-medium">{row.paymentMode}</td>
                                        <td className="border border-slate-300 px-3 py-2 text-right">{row.entryCount}</td>
                                        <td className="border border-slate-300 px-3 py-2 text-right text-emerald-700">{formatMoney(row.totalIn)}</td>
                                        <td className="border border-slate-300 px-3 py-2 text-right text-rose-700">{formatMoney(row.totalOut)}</td>
                                        <td className="border border-slate-300 px-3 py-2 text-right font-semibold">{formatMoney(row.net)}</td>
                                        <td className="border border-slate-300 px-3 py-2 text-center">{row.countsInBalance ? 'Oui' : 'Non'}</td>
                                    </tr>
                                ))}
                                {paymentModeBreakdown.length === 0 && (
                                    <tr>
                                        <td colSpan={6} className="border border-slate-300 px-3 py-6 text-center text-slate-500">Aucune operation.</td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>

                    <div>
                        <h2 className="text-lg font-semibold">Detail des ecritures</h2>
                        <table className="mt-3 w-full border-collapse text-xs">
                            <thead>
                                <tr className="bg-slate-100">
                                    <th className="border border-slate-300 px-2 py-2 text-left">#</th>
                                    <th className="border border-slate-300 px-2 py-2 text-left">Date</th>
                                    <th className="border border-slate-300 px-2 py-2 text-left">Type</th>
                                    <th className="border border-slate-300 px-2 py-2 text-left">Categorie</th>
                                    <th className="border border-slate-300 px-2 py-2 text-left">Reference</th>
                                    <th className="border border-slate-300 px-2 py-2 text-left">Mode</th>
                                    <th className="border border-slate-300 px-2 py-2 text-right">Montant</th>
                                    <th className="border border-slate-300 px-2 py-2 text-right">Solde</th>
                                </tr>
                            </thead>
                            <tbody>
                                {running.map((movement, idx) => (
                                    <tr key={movement.id}>
                                        <td className="border border-slate-300 px-2 py-2">{idx + 1}</td>
                                        <td className="border border-slate-300 px-2 py-2">{dayKeyToDate(movement.date).toLocaleDateString('fr-FR')}</td>
                                        <td className="border border-slate-300 px-2 py-2">{movementLabel(movement.type)}</td>
                                        <td className="border border-slate-300 px-2 py-2">{movement.category}</td>
                                        <td className="border border-slate-300 px-2 py-2">{movement.description || '-'}</td>
                                        <td className="border border-slate-300 px-2 py-2">{movement.paymentMode}</td>
                                        <td className={`border border-slate-300 px-2 py-2 text-right font-semibold ${movement.type === 'IN' ? 'text-emerald-700' : 'text-rose-700'}`}>
                                            {formatSignedMoney(movement.type === 'IN' ? movement.amount : -movement.amount)}
                                        </td>
                                        <td className="border border-slate-300 px-2 py-2 text-right font-semibold">{formatMoney(movement.runningBalance)}</td>
                                    </tr>
                                ))}
                                {running.length === 0 && (
                                    <tr>
                                        <td colSpan={8} className="border border-slate-300 px-2 py-6 text-center text-slate-500">Aucune ecriture pour cette journee.</td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </section>
            )}

            {selectedView === 'months' && (
                <section className="hidden print:block space-y-6 text-black">
                    <div className="border-b-2 border-slate-900 pb-4">
                        <div className="flex items-start justify-between gap-6">
                            <div>
                                <h1 className="text-2xl font-bold uppercase tracking-wide">Rapport mensuel caisse</h1>
                                <p className="mt-2 text-sm">Periode: {selectedMonthLabel}</p>
                            </div>
                            <div className="text-right text-sm">
                                <p>Imprime par: {currentUserName}</p>
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-5 gap-3">
                        <div className="rounded-lg border border-slate-300 p-3">
                            <div className="text-[11px] uppercase tracking-wide text-slate-500">Solde initial</div>
                            <div className="mt-2 text-lg font-bold">{formatMoney(monthPrintOpening)}</div>
                        </div>
                        <div className="rounded-lg border border-slate-300 p-3">
                            <div className="text-[11px] uppercase tracking-wide text-slate-500">Encaissement</div>
                            <div className="mt-2 text-lg font-bold text-emerald-700">{formatMoney(monthPrintTotals.totalIn)}</div>
                        </div>
                        <div className="rounded-lg border border-slate-300 p-3">
                            <div className="text-[11px] uppercase tracking-wide text-slate-500">Decaissement</div>
                            <div className="mt-2 text-lg font-bold text-rose-700">{formatMoney(monthPrintTotals.totalOut)}</div>
                        </div>
                        <div className="rounded-lg border border-slate-300 p-3">
                            <div className="text-[11px] uppercase tracking-wide text-slate-500">Solde cloture</div>
                            <div className="mt-2 text-lg font-bold text-indigo-700">{formatMoney(monthPrintClosing)}</div>
                        </div>
                        <div className="rounded-lg border border-slate-300 p-3">
                            <div className="text-[11px] uppercase tracking-wide text-slate-500">Ecritures</div>
                            <div className="mt-2 text-lg font-bold">{monthPrintTotals.movementCount}</div>
                        </div>
                    </div>

                    <div>
                        <h2 className="text-lg font-semibold">Statistiques par mode de paiement (mois)</h2>
                        <table className="mt-3 w-full border-collapse text-sm">
                            <thead>
                                <tr className="bg-slate-100">
                                    <th className="border border-slate-300 px-3 py-2 text-left">Mode</th>
                                    <th className="border border-slate-300 px-3 py-2 text-right">Ecritures</th>
                                    <th className="border border-slate-300 px-3 py-2 text-right">Encaissement</th>
                                    <th className="border border-slate-300 px-3 py-2 text-right">Decaissement</th>
                                    <th className="border border-slate-300 px-3 py-2 text-right">Net</th>
                                    <th className="border border-slate-300 px-3 py-2 text-center">Compte caisse</th>
                                </tr>
                            </thead>
                            <tbody>
                                {monthPaymentModeBreakdown.map((row) => (
                                    <tr key={`month-print-mode-${row.paymentMode}`}>
                                        <td className="border border-slate-300 px-3 py-2 font-medium">{row.paymentMode}</td>
                                        <td className="border border-slate-300 px-3 py-2 text-right">{row.entryCount}</td>
                                        <td className="border border-slate-300 px-3 py-2 text-right text-emerald-700">{formatMoney(row.totalIn)}</td>
                                        <td className="border border-slate-300 px-3 py-2 text-right text-rose-700">{formatMoney(row.totalOut)}</td>
                                        <td className="border border-slate-300 px-3 py-2 text-right font-semibold">{formatMoney(row.net)}</td>
                                        <td className="border border-slate-300 px-3 py-2 text-center">{row.countsInBalance ? 'Oui' : 'Non'}</td>
                                    </tr>
                                ))}
                                {monthPaymentModeBreakdown.length === 0 && (
                                    <tr>
                                        <td colSpan={6} className="border border-slate-300 px-3 py-6 text-center text-slate-500">Aucune operation.</td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>

                    <div>
                        <h2 className="text-lg font-semibold">Resume journalier</h2>
                        <table className="mt-3 w-full border-collapse text-sm">
                            <thead>
                                <tr className="bg-slate-100">
                                    <th className="border border-slate-300 px-3 py-2 text-left">Jour</th>
                                    <th className="border border-slate-300 px-3 py-2 text-left">Statut</th>
                                    <th className="border border-slate-300 px-3 py-2 text-right">Mouv.</th>
                                    <th className="border border-slate-300 px-3 py-2 text-right">Entrees</th>
                                    <th className="border border-slate-300 px-3 py-2 text-right">Sorties</th>
                                    <th className="border border-slate-300 px-3 py-2 text-right">Solde</th>
                                </tr>
                            </thead>
                            <tbody>
                                {monthDetailRows.map((row) => (
                                    <tr key={`print-month-${row.id}`}>
                                        <td className="border border-slate-300 px-3 py-2">{dayKeyToDate(row.day).toLocaleDateString('fr-FR')}</td>
                                        <td className="border border-slate-300 px-3 py-2">{dayStatusMeta(row.status).label}</td>
                                        <td className="border border-slate-300 px-3 py-2 text-right">{row.movementCount}</td>
                                        <td className="border border-slate-300 px-3 py-2 text-right text-emerald-700">{formatSignedMoney(row.totalIn)}</td>
                                        <td className="border border-slate-300 px-3 py-2 text-right text-rose-700">{formatSignedMoney(-row.totalOut)}</td>
                                        <td className="border border-slate-300 px-3 py-2 text-right font-semibold">{formatMoney(row.closingBalance)}</td>
                                    </tr>
                                ))}
                                {monthDetailRows.length === 0 && (
                                    <tr>
                                        <td colSpan={6} className="border border-slate-300 px-3 py-6 text-center text-slate-500">Aucune journee sur ce mois.</td>
                                    </tr>
                                )}
                                {monthDetailRows.length > 0 && (
                                    <tr className="bg-slate-100 font-semibold">
                                        <td className="border border-slate-300 px-3 py-2" colSpan={2}>Total mois</td>
                                        <td className="border border-slate-300 px-3 py-2 text-right">{monthPrintTotals.movementCount}</td>
                                        <td className="border border-slate-300 px-3 py-2 text-right text-emerald-700">{formatSignedMoney(monthPrintTotals.totalIn)}</td>
                                        <td className="border border-slate-300 px-3 py-2 text-right text-rose-700">{formatSignedMoney(-monthPrintTotals.totalOut)}</td>
                                        <td className="border border-slate-300 px-3 py-2 text-right">{formatMoney(monthPrintTotals.totalIn - monthPrintTotals.totalOut)}</td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>

                    {monthStatusSummary.length > 0 && (
                        <div>
                            <h2 className="text-lg font-semibold">Resume statuts</h2>
                            <p className="mt-2 text-sm">
                                {monthStatusSummary.map((item) => `${item.label}: ${item.count}`).join(' | ')}
                            </p>
                        </div>
                    )}
                </section>
            )}

            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 print:hidden">
                <div>
                    <h1 className="text-3xl font-bold text-slate-900">Caisse</h1>
                    <p className="text-slate-600 mt-1">Saisie journaliere des encaissements et decaissements.</p>
                </div>
                <div className="flex gap-2">
                    <Link href={prevDayHref} className="px-3 py-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50">Jour precedent</Link>
                    <Link href={nextDayHref} className="px-3 py-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50">Jour suivant</Link>
                    {selectedView === 'months' && (
                        <button onClick={() => window.print()} className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50">
                            <Printer className="h-4 w-4" /> Imprimer le mois
                        </button>
                    )}
                </div>
            </div>

            <div className="text-sm text-slate-700 print:hidden space-y-1">
                <div><span className="font-semibold">Mois selectionne: </span>{selectedMonthLabel}</div>
                <div><span className="font-semibold">Jour selectionne: </span>{formatDayLabel(selectedDayKey)}</div>
            </div>

            {currentDay && (
                <>
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4 print:hidden">
                        <div className="bg-slate-800 text-white rounded-xl p-4"><div className="text-xs uppercase">Solde initial</div><div className="text-2xl font-bold">{formatMoney(totals.opening)}</div></div>
                        <div className="bg-emerald-600 text-white rounded-xl p-4"><div className="text-xs uppercase">Encaissement</div><div className="text-2xl font-bold">{formatMoney(totals.totalIn)}</div></div>
                        <div className="bg-rose-600 text-white rounded-xl p-4"><div className="text-xs uppercase">Decaissement</div><div className="text-2xl font-bold">{formatMoney(totals.totalOut)}</div></div>
                        <div className="bg-indigo-600 text-white rounded-xl p-4"><div className="text-xs uppercase">Solde final</div><div className="text-2xl font-bold">{formatMoney(totals.closing)}</div></div>
                    </div>

                    <p className="text-xs text-slate-500 print:hidden">
                        Le solde caisse, les encaissements et les decaissements ne comptent que les modes Especes et PRE FACTURE.
                    </p>
                </>
            )}

            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 print:hidden space-y-3">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <h2 className="text-lg font-semibold text-slate-900">
                        {selectedView === 'days' ? `Jours du mois (${selectedMonthLabel})` : 'Mois avec activite'}
                    </h2>
                    <div className="inline-flex rounded-full border border-slate-200 bg-slate-50 p-1">
                        <Link
                            href={dayViewHref}
                            className={`rounded-full px-4 py-1.5 text-sm font-semibold transition-colors ${selectedView === 'days' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'}`}
                        >
                            Jours
                        </Link>
                        <Link
                            href={monthViewHref}
                            className={`rounded-full px-4 py-1.5 text-sm font-semibold transition-colors ${selectedView === 'months' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'}`}
                        >
                            Mois
                        </Link>
                    </div>
                </div>

                {selectedView === 'days' ? (
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="bg-slate-100 text-slate-700 text-xs uppercase font-semibold">
                                <tr>
                                    <th className="px-3 py-2 text-left">Jour</th>
                                    <th className="px-3 py-2 text-left">Statut</th>
                                    <th className="px-3 py-2 text-right">Mouv.</th>
                                    <th className="px-3 py-2 text-right">Entrees</th>
                                    <th className="px-3 py-2 text-right">Sorties</th>
                                </tr>
                            </thead>
                            <tbody>
                                {days.length === 0 && <tr><td colSpan={5} className="px-3 py-6 text-center text-slate-500">Aucune journee pour ce mois.</td></tr>}
                                {days.map((d) => (
                                    <tr key={d.id} className={d.day === selectedDayKey ? 'bg-blue-50' : ''}>
                                        <td className="px-3 py-2">
                                            <Link href={buildCaisseHref({ view: 'days', month: selectedMonthKey, day: d.day })} className="text-blue-700 hover:text-blue-900 font-semibold">
                                                {d.day}
                                            </Link>
                                        </td>
                                        <td className="px-3 py-2"><span className={`inline-flex px-2 py-1 rounded-full text-xs font-semibold ${dayStatusMeta(d.status).className}`}>{dayStatusMeta(d.status).label}</span></td>
                                        <td className="px-3 py-2 text-right">{d.movementCount}</td>
                                        <td className="px-3 py-2 text-right text-emerald-700">{formatSignedMoney(d.totalIn)}</td>
                                        <td className="px-3 py-2 text-right text-rose-700">{formatSignedMoney(-d.totalOut)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="bg-slate-100 text-slate-700 text-xs uppercase font-semibold">
                                <tr>
                                    <th className="px-3 py-2 text-left">Mois</th>
                                    <th className="px-3 py-2 text-right">Jours</th>
                                    <th className="px-3 py-2 text-right">Mouv.</th>
                                    <th className="px-3 py-2 text-right">Entrees</th>
                                    <th className="px-3 py-2 text-right">Sorties</th>
                                    <th className="px-3 py-2 text-right">Net</th>
                                </tr>
                            </thead>
                            <tbody>
                                {monthSummaries.length === 0 && <tr><td colSpan={6} className="px-3 py-6 text-center text-slate-500">Aucune activite caisse.</td></tr>}
                                {monthSummaries.map((month) => (
                                    <tr key={month.monthKey} className={month.monthKey === selectedMonthKey ? 'bg-blue-50' : ''}>
                                        <td className="px-3 py-2">
                                            <Link
                                                href={buildCaisseHref({ view: 'months', month: month.monthKey, day: month.latestDay })}
                                                className="text-blue-700 hover:text-blue-900 font-semibold capitalize"
                                            >
                                                {formatMonthLabel(month.monthKey)}
                                            </Link>
                                        </td>
                                        <td className="px-3 py-2 text-right">{month.dayCount}</td>
                                        <td className="px-3 py-2 text-right">{month.movementCount}</td>
                                        <td className="px-3 py-2 text-right text-emerald-700">{formatSignedMoney(month.totalIn)}</td>
                                        <td className="px-3 py-2 text-right text-rose-700">{formatSignedMoney(-month.totalOut)}</td>
                                        <td className={`px-3 py-2 text-right font-semibold ${month.net >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                                            {formatSignedMoney(month.net)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {!currentDay && selectedView === 'days' && (
                <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
                    <h2 className="text-xl font-semibold text-slate-900">Aucune journee pour cette date</h2>
                    {canCreateSelectedDay ? (
                        <div className="mt-4 space-y-3">
                            <p className="text-sm text-slate-600">
                                Le solde initial est fixe par l&apos;option admin caisse: {formatMoney(defaultOpeningBalance)}.
                            </p>
                            <button onClick={createDay} disabled={loadingAction === 'create-day'} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700 disabled:opacity-60">Creer la journee</button>
                        </div>
                    ) : (
                        <p className="mt-4 text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                            Nouvelle journee autorisee uniquement pour la date du jour ({todayDayKey}).
                        </p>
                    )}
                </div>
            )}

            {currentDay && selectedView === 'days' && (
                <>
                    <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 flex flex-wrap gap-2 items-center print:hidden">
                        <span className={`inline-flex px-3 py-1 rounded-full text-xs font-semibold ${dayStatusMeta(currentDay.status).className}`}>{dayStatusMeta(currentDay.status).label}</span>
                        {currentDay.printedAt && <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold bg-sky-100 text-sky-700"><Printer className="h-3 w-3" /> Imprime</span>}
                        {currentDay.correctionReason && <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold bg-rose-100 text-rose-700"><RotateCcw className="h-3 w-3" /> {currentDay.correctionReason}</span>}
                        <div className="ml-auto flex flex-wrap gap-2">
                            {canSubmitDay && <button onClick={() => submitSimpleAction('print', `/api/caisse/days/${currentDay.id}/print`)} disabled={loadingAction === 'print'} className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-300 text-slate-700 text-sm hover:bg-slate-50 disabled:opacity-60"><Printer className="h-4 w-4" /> Imprimer</button>}
                            {canSubmitDay && <button onClick={() => submitSimpleAction('submit', `/api/caisse/days/${currentDay.id}/submit`)} disabled={loadingAction === 'submit'} className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-amber-600 text-white text-sm font-semibold hover:bg-amber-700 disabled:opacity-60"><Send className="h-4 w-4" /> Fin de journee</button>}
                            {canReturnDay && <button onClick={() => { const reason = window.prompt('Raison du retour'); if (reason) void submitSimpleAction('return', `/api/caisse/days/${currentDay.id}/return`, { reason }) }} disabled={loadingAction === 'return'} className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-rose-600 text-white text-sm font-semibold hover:bg-rose-700 disabled:opacity-60"><RotateCcw className="h-4 w-4" /> Retour correction</button>}
                            {canValidateDay && <button onClick={() => { if (window.confirm('Valider cette journee ?')) void submitSimpleAction('validate', `/api/caisse/days/${currentDay.id}/validate`) }} disabled={loadingAction === 'validate'} className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-60"><CheckCircle2 className="h-4 w-4" /> Valider journee</button>}
                        </div>
                    </div>

                    {canEditDay && (
                        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 space-y-3 print:hidden">
                            <h3 className="text-lg font-semibold text-slate-900">{editingMovementId ? 'Modifier un mouvement' : 'Ajouter un mouvement'}</h3>
                            {!hasAllMovementOptions && (
                                <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                                    Options incompletes. Configurez Categories, Modes de paiement et Sections avant la saisie.
                                </p>
                            )}
                            <div className="flex flex-wrap gap-2">
                                <button
                                    type="button"
                                    onClick={() => setIsFieldReorderMode((value) => !value)}
                                    className={`px-3 py-1.5 rounded-lg border text-xs font-semibold ${isFieldReorderMode ? 'border-blue-300 bg-blue-50 text-blue-700' : 'border-slate-300 text-slate-700 hover:bg-slate-50'}`}
                                >
                                    {isFieldReorderMode ? 'Terminer ordre champs' : 'Reorganiser champs'}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setIsOptionReorderMode((value) => !value)}
                                    className={`px-3 py-1.5 rounded-lg border text-xs font-semibold ${isOptionReorderMode ? 'border-blue-300 bg-blue-50 text-blue-700' : 'border-slate-300 text-slate-700 hover:bg-slate-50'}`}
                                >
                                    {isOptionReorderMode ? 'Masquer ordre menus' : 'Reorganiser menus'}
                                </button>
                                <button
                                    type="button"
                                    onClick={resetMovementPreferences}
                                    className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                >
                                    Reinitialiser preferences
                                </button>
                            </div>

                            {isFieldReorderMode && (
                                <p className="text-xs text-blue-700 bg-blue-50 border border-blue-200 rounded-lg px-3 py-2">
                                    Glissez les champs pour changer leur position dans le formulaire.
                                </p>
                            )}

                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                                {movementFieldOrder.map((fieldKey) => (
                                    <div
                                        key={fieldKey}
                                        draggable={isFieldReorderMode}
                                        onDragStart={() => {
                                            if (!isFieldReorderMode) return
                                            setDraggingField(fieldKey)
                                        }}
                                        onDragOver={(event) => {
                                            if (!isFieldReorderMode) return
                                            event.preventDefault()
                                        }}
                                        onDrop={() => {
                                            if (!isFieldReorderMode || !draggingField) return
                                            moveFieldBefore(draggingField, fieldKey)
                                            setDraggingField(null)
                                        }}
                                        onDragEnd={() => setDraggingField(null)}
                                        className={`space-y-1 ${isFieldReorderMode ? 'rounded-lg border border-dashed border-slate-300 bg-slate-50 p-2' : ''} ${draggingField === fieldKey ? 'opacity-60' : ''}`}
                                    >
                                        <div className="flex items-center justify-between text-xs text-slate-600">
                                            <span>{MOVEMENT_FIELD_LABELS[fieldKey]}</span>
                                            {isFieldReorderMode && <span className="text-slate-400">Glisser</span>}
                                        </div>
                                        {renderMovementFieldInput(fieldKey)}
                                    </div>
                                ))}
                            </div>

                            {isOptionReorderMode && (
                                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-3">
                                    <p className="text-xs text-slate-600">
                                        Glissez les options pour definir l&apos;ordre dans les menus deroulants.
                                    </p>
                                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                                        {optionGroupKeys.map((groupKey) => (
                                            <div key={groupKey} className="rounded-lg border border-slate-200 bg-white p-2">
                                                <h4 className="text-xs font-semibold uppercase text-slate-500 mb-2">{OPTION_GROUP_LABELS[groupKey]}</h4>
                                                {normalizedOptionOrder[groupKey].length === 0 ? (
                                                    <p className="text-xs text-slate-500">Aucune option.</p>
                                                ) : (
                                                    <div className="space-y-1">
                                                        {normalizedOptionOrder[groupKey].map((value, index) => (
                                                            <div
                                                                key={`${groupKey}-${value}`}
                                                                draggable
                                                                onDragStart={() => setDraggingOption({ group: groupKey, value })}
                                                                onDragOver={(event) => event.preventDefault()}
                                                                onDrop={() => {
                                                                    if (draggingOption?.group !== groupKey) {
                                                                        setDraggingOption(null)
                                                                        return
                                                                    }
                                                                    moveOptionBefore(groupKey, draggingOption.value, value)
                                                                    setDraggingOption(null)
                                                                }}
                                                                onDragEnd={() => setDraggingOption(null)}
                                                                className={`flex items-center justify-between gap-2 rounded border px-2 py-1.5 text-sm ${draggingOption?.group === groupKey && draggingOption.value === value ? 'border-blue-400 bg-blue-50' : 'border-slate-200 bg-white'}`}
                                                            >
                                                                <span className="truncate">{value}</span>
                                                                <div className="inline-flex gap-1">
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => moveOptionByOffset(groupKey, value, -1)}
                                                                        disabled={index === 0}
                                                                        className="h-6 w-6 rounded border border-slate-200 text-slate-600 disabled:opacity-40"
                                                                    >
                                                                        U
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => moveOptionByOffset(groupKey, value, 1)}
                                                                        disabled={index === normalizedOptionOrder[groupKey].length - 1}
                                                                        className="h-6 w-6 rounded border border-slate-200 text-slate-600 disabled:opacity-40"
                                                                    >
                                                                        D
                                                                    </button>
                                                                </div>
                                                            </div>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                            <textarea placeholder="N° OR ou N° Facture" value={movementForm.description} onChange={(e) => setMovementForm((v) => ({ ...v, description: e.target.value }))} className="w-full border border-slate-300 rounded-lg px-3 py-2" rows={2} />
                            <div className="flex gap-2">
                                <button onClick={saveMovement} disabled={loadingAction === 'save-movement' || !hasAllMovementOptions} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700 disabled:opacity-60">Enregistrer</button>
                                {editingMovementId && <button onClick={resetMovementForm} className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50">Annuler</button>}
                            </div>
                        </div>
                    )}

                    <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden print:hidden">
                        <div className="border-b border-slate-200 p-3 space-y-3">
                            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-2">
                                <input
                                    type="text"
                                    placeholder="Recherche (description, responsable, mode...)"
                                    value={tableFilters.search}
                                    onChange={(event) => updateTableFilter('search', event.target.value)}
                                    className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
                                />
                                <select
                                    value={tableFilters.type}
                                    onChange={(event) => updateTableFilter('type', event.target.value as MovementTypeFilter)}
                                    className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
                                >
                                    <option value="ALL">Type: Tous</option>
                                    <option value="IN">Type: Encaissement</option>
                                    <option value="OUT">Type: Decaissement</option>
                                </select>
                                <select
                                    value={tableFilters.category}
                                    onChange={(event) => updateTableFilter('category', event.target.value)}
                                    className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
                                >
                                    <option value={ALL_FILTER_VALUE}>Categorie: Toutes</option>
                                    {movementTableFilterOptions.categories.map((category) => (
                                        <option key={category} value={category}>{category}</option>
                                    ))}
                                </select>
                                <select
                                    value={tableFilters.paymentMode}
                                    onChange={(event) => updateTableFilter('paymentMode', event.target.value)}
                                    className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
                                >
                                    <option value={ALL_FILTER_VALUE}>Mode: Tous</option>
                                    {movementTableFilterOptions.paymentModes.map((paymentMode) => (
                                        <option key={paymentMode} value={paymentMode}>{paymentMode}</option>
                                    ))}
                                </select>
                                <select
                                    value={tableFilters.section}
                                    onChange={(event) => updateTableFilter('section', event.target.value)}
                                    className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
                                >
                                    <option value={ALL_FILTER_VALUE}>Section: Toutes</option>
                                    {movementTableFilterOptions.sections.map((section) => (
                                        <option key={section} value={section}>{section}</option>
                                    ))}
                                </select>
                                <input
                                    type="date"
                                    value={tableFilters.dateFrom}
                                    onChange={(event) => updateTableFilter('dateFrom', event.target.value)}
                                    className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
                                />
                                <input
                                    type="date"
                                    value={tableFilters.dateTo}
                                    onChange={(event) => updateTableFilter('dateTo', event.target.value)}
                                    className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
                                />
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={resetTableFilters}
                                        className="px-3 py-2 rounded-lg border border-slate-300 text-slate-700 text-sm hover:bg-slate-50"
                                    >
                                        Effacer filtres
                                    </button>
                                    <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                                        <input
                                            type="checkbox"
                                            checked={groupByCategory}
                                            onChange={(event) => setGroupByCategory(event.target.checked)}
                                            className="rounded border-slate-300"
                                        />
                                        Regrouper par categorie
                                    </label>
                                </div>
                            </div>
                            <p className="text-xs text-slate-600">
                                {filteredRunning.length} mouvement(s) apres filtrage.
                            </p>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className="bg-slate-100 text-slate-700 uppercase text-xs font-semibold">
                                    <tr>
                                        <th className="px-3 py-2 text-left">Ref</th>
                                        <th className="px-3 py-2 text-left">Date</th>
                                        <th className="px-3 py-2 text-left">Mouvement</th>
                                        <th className="px-3 py-2 text-left">Categorie</th>
                                        <th className="px-3 py-2 text-left">Description</th>
                                        <th className="px-3 py-2 text-left">Montant</th>
                                        <th className="px-3 py-2 text-left">Mode</th>
                                        <th className="px-3 py-2 text-left">Section</th>
                                        <th className="px-3 py-2 text-left">Responsable</th>
                                        <th className="px-3 py-2 text-left">Recu par</th>
                                        <th className="px-3 py-2 text-left">Solde</th>
                                        {canEditDay && <th className="px-3 py-2 text-left">Actions</th>}
                                    </tr>
                                </thead>
                                <tbody>
                                    {filteredRunning.length === 0 && (
                                        <tr>
                                            <td colSpan={canEditDay ? 12 : 11} className="px-3 py-8 text-center text-slate-500">
                                                Aucun mouvement pour les filtres selectionnes.
                                            </td>
                                        </tr>
                                    )}

                                    {!groupByCategory && filteredRunning.map((m, idx) => (
                                        <tr key={m.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                                            <td className="px-3 py-2">{idx + 1}</td>
                                            <td className="px-3 py-2">{dayKeyToDate(m.date).toLocaleDateString('fr-FR')}</td>
                                            <td className="px-3 py-2"><span className={`inline-flex px-2 py-1 rounded-full text-xs font-semibold ${m.type === 'IN' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>{movementLabel(m.type)}</span></td>
                                            <td className="px-3 py-2">{m.category}</td>
                                            <td className="px-3 py-2">{m.description}</td>
                                            <td className={`px-3 py-2 font-semibold ${m.type === 'IN' ? 'text-emerald-700' : 'text-rose-700'}`}>{formatSignedMoney(m.type === 'IN' ? m.amount : -m.amount)}</td>
                                            <td className="px-3 py-2">{m.paymentMode}</td>
                                            <td className="px-3 py-2">{m.section}</td>
                                            <td className="px-3 py-2">{m.responsable || '-'}</td>
                                            <td className="px-3 py-2">{m.recuPar}</td>
                                            <td className="px-3 py-2 font-semibold">{formatMoney(m.runningBalance)}</td>
                                            {canEditDay && (
                                                <td className="px-3 py-2">
                                                    <div className="inline-flex gap-2">
                                                        <button disabled={!!m.recapTransaction} onClick={() => startEditMovement(m)} className="text-blue-600 hover:text-blue-800 disabled:text-slate-400">Modifier</button>
                                                        <button disabled={!!m.recapTransaction || loadingAction === `delete-${m.id}`} onClick={() => deleteMovement(m)} className="text-rose-600 hover:text-rose-800 disabled:text-slate-400">Supprimer</button>
                                                    </div>
                                                </td>
                                            )}
                                        </tr>
                                    ))}

                                    {groupByCategory && groupedFilteredRunning.flatMap((group) => [
                                        <tr key={`group-${group.category}`} className="bg-slate-100">
                                            <td colSpan={canEditDay ? 12 : 11} className="px-3 py-2 text-xs font-semibold text-slate-700">
                                                {group.category} | {group.items.length} mouvement(s) | {formatSignedMoney(group.totalIn)} | {formatSignedMoney(-group.totalOut)}
                                            </td>
                                        </tr>,
                                        ...group.items.map((m, idx) => (
                                            <tr key={m.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                                                <td className="px-3 py-2">{group.startRef + idx}</td>
                                                <td className="px-3 py-2">{dayKeyToDate(m.date).toLocaleDateString('fr-FR')}</td>
                                                <td className="px-3 py-2"><span className={`inline-flex px-2 py-1 rounded-full text-xs font-semibold ${m.type === 'IN' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>{movementLabel(m.type)}</span></td>
                                                <td className="px-3 py-2">{m.category}</td>
                                                <td className="px-3 py-2">{m.description}</td>
                                                <td className={`px-3 py-2 font-semibold ${m.type === 'IN' ? 'text-emerald-700' : 'text-rose-700'}`}>{formatSignedMoney(m.type === 'IN' ? m.amount : -m.amount)}</td>
                                                <td className="px-3 py-2">{m.paymentMode}</td>
                                                <td className="px-3 py-2">{m.section}</td>
                                                <td className="px-3 py-2">{m.responsable || '-'}</td>
                                                <td className="px-3 py-2">{m.recuPar}</td>
                                                <td className="px-3 py-2 font-semibold">{formatMoney(m.runningBalance)}</td>
                                                {canEditDay && (
                                                    <td className="px-3 py-2">
                                                        <div className="inline-flex gap-2">
                                                            <button disabled={!!m.recapTransaction} onClick={() => startEditMovement(m)} className="text-blue-600 hover:text-blue-800 disabled:text-slate-400">Modifier</button>
                                                            <button disabled={!!m.recapTransaction || loadingAction === `delete-${m.id}`} onClick={() => deleteMovement(m)} className="text-rose-600 hover:text-rose-800 disabled:text-slate-400">Supprimer</button>
                                                        </div>
                                                    </td>
                                                )}
                                            </tr>
                                        ))
                                    ])}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </>
            )}

            {selectedView === 'months' && (
                <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden print:hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="bg-slate-100 text-slate-700 uppercase text-xs font-semibold">
                                <tr>
                                    <th className="px-3 py-2 text-left">Jour</th>
                                    <th className="px-3 py-2 text-left">Statut</th>
                                    <th className="px-3 py-2 text-right">Mouv.</th>
                                    <th className="px-3 py-2 text-right">Entrees</th>
                                    <th className="px-3 py-2 text-right">Sorties</th>
                                    <th className="px-3 py-2 text-right">Solde</th>
                                </tr>
                            </thead>
                            <tbody>
                                {monthDetailRows.length === 0 && <tr><td colSpan={6} className="px-3 py-8 text-center text-slate-500">Aucun mouvement pour ce mois.</td></tr>}
                                {monthDetailRows.flatMap((dayRow) => {
                                    const isExpanded = expandedMonthDays.includes(dayRow.day)
                                    return [
                                        <tr key={`month-day-${dayRow.id}`} className="bg-white">
                                            <td className="px-3 py-2">
                                                <button
                                                    onClick={() => toggleMonthDay(dayRow.day)}
                                                    className="inline-flex items-center gap-2 font-semibold text-blue-700 hover:text-blue-900"
                                                >
                                                    {isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                                                    {dayRow.day}
                                                </button>
                                            </td>
                                            <td className="px-3 py-2"><span className={`inline-flex px-2 py-1 rounded-full text-xs font-semibold ${dayStatusMeta(dayRow.status).className}`}>{dayStatusMeta(dayRow.status).label}</span></td>
                                            <td className="px-3 py-2 text-right">{dayRow.movementCount}</td>
                                            <td className="px-3 py-2 text-right text-emerald-700">{formatSignedMoney(dayRow.totalIn)}</td>
                                            <td className="px-3 py-2 text-right text-rose-700">{formatSignedMoney(-dayRow.totalOut)}</td>
                                            <td className="px-3 py-2 text-right font-semibold">{formatMoney(dayRow.closingBalance)}</td>
                                        </tr>,
                                        isExpanded ? (
                                            <tr key={`month-day-details-${dayRow.id}`} className="bg-slate-50">
                                                <td colSpan={6} className="px-3 py-3">
                                                    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                                                        <div className="overflow-x-auto">
                                                            <table className="w-full text-sm">
                                                                <thead className="bg-slate-100 text-slate-700 uppercase text-xs font-semibold">
                                                                    <tr>
                                                                        <th className="px-3 py-2 text-left">Ref</th>
                                                                        <th className="px-3 py-2 text-left">Date</th>
                                                                        <th className="px-3 py-2 text-left">Mouvement</th>
                                                                        <th className="px-3 py-2 text-left">Categorie</th>
                                                                        <th className="px-3 py-2 text-left">Description</th>
                                                                        <th className="px-3 py-2 text-left">Montant</th>
                                                                        <th className="px-3 py-2 text-left">Mode</th>
                                                                        <th className="px-3 py-2 text-left">Section</th>
                                                                        <th className="px-3 py-2 text-left">Responsable</th>
                                                                        <th className="px-3 py-2 text-left">Recu par</th>
                                                                        <th className="px-3 py-2 text-left">Solde</th>
                                                                    </tr>
                                                                </thead>
                                                                <tbody>
                                                                    {dayRow.rows.length === 0 && <tr><td colSpan={11} className="px-3 py-6 text-center text-slate-500">Aucun mouvement.</td></tr>}
                                                                    {dayRow.rows.map((movement, idx) => (
                                                                        <tr key={movement.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                                                                            <td className="px-3 py-2">{idx + 1}</td>
                                                                            <td className="px-3 py-2">{dayKeyToDate(movement.date).toLocaleDateString('fr-FR')}</td>
                                                                            <td className="px-3 py-2"><span className={`inline-flex px-2 py-1 rounded-full text-xs font-semibold ${movement.type === 'IN' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>{movementLabel(movement.type)}</span></td>
                                                                            <td className="px-3 py-2">{movement.category}</td>
                                                                            <td className="px-3 py-2">{movement.description}</td>
                                                                            <td className={`px-3 py-2 font-semibold ${movement.type === 'IN' ? 'text-emerald-700' : 'text-rose-700'}`}>{formatSignedMoney(movement.type === 'IN' ? movement.amount : -movement.amount)}</td>
                                                                            <td className="px-3 py-2">{movement.paymentMode}</td>
                                                                            <td className="px-3 py-2">{movement.section}</td>
                                                                            <td className="px-3 py-2">{movement.responsable || '-'}</td>
                                                                            <td className="px-3 py-2">{movement.recuPar}</td>
                                                                            <td className="px-3 py-2 font-semibold">{formatMoney(movement.runningBalance)}</td>
                                                                        </tr>
                                                                    ))}
                                                                </tbody>
                                                            </table>
                                                        </div>
                                                    </div>
                                                </td>
                                            </tr>
                                        ) : null
                                    ]
                                })}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            <div className="text-xs text-slate-500 inline-flex items-center gap-1 print:hidden">
                <Clock3 className="h-3 w-3" />
                Journees validees en lecture seule pour la caisse.
            </div>
        </div>
    )
}


