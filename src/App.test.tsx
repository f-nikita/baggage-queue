import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import App from './App'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  window.history.replaceState({}, '', '/')
})

test('renders the application heading', () => {
  render(<App />)
  expect(
    screen.getByRole('heading', { name: 'Очередь обращений по багажу' }),
  ).toBeTruthy()
})

test('keeps filters available and ignores the slow response after switching in 50 ms', async () => {
  vi.useFakeTimers()
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Новые' }))
  await act(async () => vi.advanceTimersByTimeAsync(50))
  fireEvent.click(screen.getByRole('button', { name: 'В работе' }))
  expect(screen.getByRole('button', { name: 'Новые' })).not.toHaveProperty(
    'disabled',
    true,
  )
  await act(async () => vi.advanceTimersByTimeAsync(100))
  expect(screen.getByText('BAG-102')).toBeTruthy()
  expect(screen.getByText('BAG-103')).toBeTruthy()
  await act(async () => vi.advanceTimersByTimeAsync(650))
  expect(screen.queryByText('BAG-101')).toBeNull()
  expect(screen.getByText('BAG-102')).toBeTruthy()
  expect(screen.getByText('BAG-103')).toBeTruthy()
})

test('uses query parameters to select the empty scenario', async () => {
  vi.useFakeTimers()
  window.history.replaceState({}, '', '/?scenario=empty')
  render(<App />)
  await act(async () => vi.advanceTimersByTimeAsync(300))
  expect(screen.getByText('Обращений нет')).toBeTruthy()
})

test('keeps error-once state between renders and filter requests', async () => {
  vi.useFakeTimers()
  window.history.replaceState({}, '', '/?scenario=error-once')
  render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
  await act(async () => vi.advanceTimersByTimeAsync(300))
  fireEvent.click(screen.getByRole('button', { name: 'В работе' }))
  await act(async () => vi.advanceTimersByTimeAsync(100))
  expect(screen.getByRole('alert')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'В работе' }))
  await act(async () => vi.advanceTimersByTimeAsync(100))
  expect(screen.getByText('BAG-102')).toBeTruthy()
})

test('shows selected details and hides list and details during loading and error', async () => {
  vi.useFakeTimers()
  window.history.replaceState({}, '', '/?scenario=error-once')
  render(<App />)
  await act(async () => vi.advanceTimersByTimeAsync(300))
  const button = screen.getByRole('button', { name: /BAG-101/ })
  fireEvent.click(button)
  expect(button.getAttribute('aria-pressed')).toBe('true')
  const details = screen.getByRole('region', { name: 'Детали обращения' })
  expect(details.textContent).toContain('BAG-101')
  expect(details.textContent).toContain('Чемодан не выдан после прилёта')
  expect(details.textContent).toContain('Новое')
  fireEvent.click(screen.getByRole('button', { name: 'Новые' }))
  expect(screen.queryByRole('region', { name: 'Детали обращения' })).toBeNull()
  expect(screen.queryByRole('button', { name: /BAG-101/ })).toBeNull()
  await act(async () => vi.advanceTimersByTimeAsync(800))
  expect(screen.getByRole('alert')).toBeTruthy()
  expect(screen.queryByRole('region', { name: 'Детали обращения' })).toBeNull()
  expect(screen.queryByRole('button', { name: /BAG-101/ })).toBeNull()
})

test('restores details when the selected item remains and clears them when it is absent', async () => {
  vi.useFakeTimers()
  render(<App />)
  await act(async () => vi.advanceTimersByTimeAsync(300))
  fireEvent.click(screen.getByRole('button', { name: /BAG-102/ }))
  fireEvent.click(screen.getByRole('button', { name: 'В работе' }))
  expect(screen.queryByRole('region', { name: 'Детали обращения' })).toBeNull()
  await act(async () => vi.advanceTimersByTimeAsync(100))
  expect(
    screen.getByRole('region', { name: 'Детали обращения' }).textContent,
  ).toContain('BAG-102')
  expect(
    screen
      .getByRole('button', { name: /BAG-102/ })
      .getAttribute('aria-pressed'),
  ).toBe('true')
  fireEvent.click(screen.getByRole('button', { name: 'Новые' }))
  await act(async () => vi.advanceTimersByTimeAsync(800))
  expect(
    screen.getByRole('region', { name: 'Детали обращения' }).textContent,
  ).toContain('Выберите обращение из списка')
})
