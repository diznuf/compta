'use client'

import { useMemo } from 'react'
import { Chart as ChartJS, ArcElement, Tooltip, Legend, LineElement, PointElement, CategoryScale, LinearScale } from 'chart.js'
import { Doughnut, Line } from 'react-chartjs-2'

ChartJS.register(ArcElement, Tooltip, Legend, LineElement, PointElement, CategoryScale, LinearScale)

type ChartKind = 'donut' | 'line'

type CategoryDatum = {
    cat: string
    val: number
    pct: number
}

const palette = ['#0ea5e9', '#6366f1', '#22c55e', '#f97316', '#eab308', '#ef4444', '#14b8a6', '#9333ea', '#06b6d4']

export function RecapChart({ data, chartType }: { data: CategoryDatum[]; chartType: ChartKind }) {
    const chartData = useMemo(() => {
        const labels = data.map((d) => d.cat)
        const values = data.map((d) => Math.abs(d.val))
        const colors = data.map((_, i) => palette[i % palette.length])
        const hover = colors.map((c) => `${c}cc`)
        if (chartType === 'donut') {
            return {
                labels,
                datasets: [
                    {
                        data: values,
                        backgroundColor: colors,
                        hoverBackgroundColor: hover,
                        borderWidth: 1,
                        borderColor: '#ffffff',
                        circumference: 360,
                    }
                ]
            }
        }
        return {
            labels,
            datasets: [
                {
                    label: 'Montant net',
                    data: values,
                    borderColor: '#2563eb',
                    backgroundColor: '#2563eb33',
                    pointBackgroundColor: colors,
                    pointBorderColor: '#ffffff',
                    pointBorderWidth: 1.5,
                    tension: 0.35,
                    fill: true
                }
            ]
        }
    }, [data, chartType])

    const commonOptions = {
        plugins: {
            legend: {
                display: false
            },
            tooltip: {
                callbacks: {
                    label: (ctx: any) => {
                        const label = ctx.label || ''
                        const value = ctx.raw as number
                        const total = (ctx.dataset.data as number[]).reduce((a, b) => a + b, 0)
                        const pct = total ? Math.round((value / total) * 1000) / 10 : 0
                        return `${label}: ${value.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} DA (${pct}%)`
                    }
                }
            }
        },
        maintainAspectRatio: false,
        responsive: true
    }

    const donutOptions = {
        ...commonOptions,
        cutout: '55%',
    }

    const lineOptions = {
        ...commonOptions,
        scales: {
            x: {
                ticks: { color: '#475569' },
                grid: { display: false }
            },
            y: {
                ticks: { color: '#475569' },
                grid: { color: '#e2e8f0' }
            }
        },
        plugins: {
            ...commonOptions.plugins,
            legend: { display: false }
        }
    }

    return (
        <div className="w-full h-64 lg:h-72 flex items-center justify-center">
            {chartType === 'donut' ? (
                <Doughnut data={chartData} options={donutOptions as any} />
            ) : (
                <Line data={chartData} options={lineOptions as any} />
            )}
        </div>
    )
}
