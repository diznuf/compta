export type Role = 'SUPERADMIN' | 'CEO' | 'ACCOUNTING' | 'CASHDESK' | 'MAGASIN' | 'GENERAL_RESOURCES'

export const adminRoles: Role[] = ['SUPERADMIN', 'CEO', 'ACCOUNTING']
export const requesterRoles: Role[] = ['MAGASIN', 'GENERAL_RESOURCES']
export const cashierRoles: Role[] = ['CASHDESK']

export function hasRole(role: Role | string, allowed: Role[]) {
    return allowed.includes(role as Role)
}

export function isAdmin(role: Role | string) {
    return hasRole(role, adminRoles)
}

export function isRequester(role: Role | string) {
    return hasRole(role, requesterRoles)
}

export function isCashier(role: Role | string) {
    return hasRole(role, cashierRoles)
}
