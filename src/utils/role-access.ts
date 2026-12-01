import type { PublicUser, UserRole } from '../types/types'

export function hasRole(user: Pick<PublicUser, 'role' | 'isItAdmin'>, role: UserRole) {
  return user.role === role || (role === 'IT Admin' && user.isItAdmin)
}
