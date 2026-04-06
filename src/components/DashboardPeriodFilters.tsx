import Link from 'next/link'

export type DashboardScope = 'day' | 'month'

export function DashboardPeriodFilters({
    scope,
    selectedDay,
    selectedMonth,
    todayDay,
    currentMonth
}: {
    scope: DashboardScope
    selectedDay: string
    selectedMonth: string
    todayDay: string
    currentMonth: string
}) {
    const dayHref = `/dashboard?scope=day&day=${selectedDay}`
    const monthHref = `/dashboard?scope=month&month=${selectedMonth}`

    return (
        <div className="rounded-2xl border border-slate-200 bg-white/85 p-4 shadow-sm backdrop-blur-sm">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="space-y-3">
                    <div className="inline-flex rounded-full border border-slate-200 bg-slate-50 p-1">
                        <Link
                            href={dayHref}
                            className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors ${scope === 'day' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'}`}
                        >
                            Jour
                        </Link>
                        <Link
                            href={monthHref}
                            className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors ${scope === 'month' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'}`}
                        >
                            Mois
                        </Link>
                    </div>
                    <div className="flex flex-wrap gap-2 text-sm">
                        <Link href={`/dashboard?scope=day&day=${todayDay}`} className="rounded-full border border-slate-200 px-3 py-1.5 text-slate-700 hover:bg-slate-50">
                            Aujourd hui
                        </Link>
                        <Link href={`/dashboard?scope=month&month=${currentMonth}`} className="rounded-full border border-slate-200 px-3 py-1.5 text-slate-700 hover:bg-slate-50">
                            Ce mois
                        </Link>
                    </div>
                </div>

                <form action="/dashboard" className="flex flex-col gap-3 sm:flex-row sm:items-center">
                    <input type="hidden" name="scope" value={scope} />
                    {scope === 'day' ? (
                        <input
                            type="date"
                            name="day"
                            defaultValue={selectedDay}
                            className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 outline-none ring-0 transition focus:border-slate-900"
                        />
                    ) : (
                        <input
                            type="month"
                            name="month"
                            defaultValue={selectedMonth}
                            className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 outline-none ring-0 transition focus:border-slate-900"
                        />
                    )}
                    <button
                        type="submit"
                        className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
                    >
                        Appliquer
                    </button>
                </form>
            </div>
        </div>
    )
}

