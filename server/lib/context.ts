import { AsyncLocalStorage } from 'node:async_hooks'
import type { Staff } from '../services/staff.ts'
import { ApiError } from './http.ts'

// Who is signed in for the request being handled. Set by the auth middleware
// so services can stamp sales, adjustments and stock receipts with a name.
const staffContext = new AsyncLocalStorage<Staff | undefined>()

export function runWithStaff<T>(staff: Staff, fn: () => T): T {
  return staffContext.run(staff, fn)
}

export function setCurrentStaff(staff: Staff | null) {
  staffContext.enterWith(staff ?? undefined)
}

export function currentStaff(): Staff {
  const staff = staffContext.getStore()
  if (!staff) throw new ApiError(401, 'Please sign in again.')
  return staff
}
