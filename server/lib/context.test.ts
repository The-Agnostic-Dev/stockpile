import { describe, expect, it } from 'vitest'
import { currentStaff, setCurrentStaff } from './context.ts'
import type { Staff } from '../services/staff.ts'

const bisi: Staff = { id: 3, name: 'Bisi Adewale', role: 'counter' }
const musa: Staff = { id: 4, name: 'Musa Ibrahim', role: 'counter' }
const tunde: Staff = { id: 2, name: 'Tunde Bello', role: 'manager' }

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

describe('request staff context', () => {
  it('overlapping requests keep their own signed-in staff', async () => {
    const seen: string[] = []

    async function handleRequest(staff: Staff, delay: number) {
      setCurrentStaff(staff)
      await wait(delay)
      seen.push(currentStaff().name)
    }

    await Promise.all([
      handleRequest(bisi, 40),
      handleRequest(musa, 20),
      handleRequest(tunde, 10),
    ])

    expect(seen.sort()).toEqual(['Bisi Adewale', 'Musa Ibrahim', 'Tunde Bello'])
  })

  it('throws when nobody is signed in', () => {
    setCurrentStaff(null)

    expect(() => currentStaff()).toThrow('Please sign in again.')
  })
})
