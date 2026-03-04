const notificationTypeLabels: Record<string, string> = {
    REQUEST: 'Demande',
    TRANSACTION: 'Transaction',
    CAISSE: 'Caisse',
    INFO: 'Information',
    ALERT: 'Alerte'
}

export function getNotificationTypeLabel(type?: string) {
    if (!type) return 'Notification'
    return notificationTypeLabels[type] ?? type
}
