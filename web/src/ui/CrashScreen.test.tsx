import { render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import CrashScreen from './CrashScreen'

test('a broken screen shows a message and a way out, not a blank page', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const Broken = () => {
    throw new Error('boom')
  }
  render(
    <CrashScreen>
      <Broken />
    </CrashScreen>,
  )
  expect(screen.getByRole('alert').textContent).toContain('boom')
  expect(screen.getByRole('button', { name: 'Reload' })).toBeTruthy()
  vi.restoreAllMocks()
})
