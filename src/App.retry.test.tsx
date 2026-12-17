import { StrictMode } from 'react'
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import App from './App'
import * as serviceModule from './baggage/service'
import type { BaggageCase, BaggageService } from './baggage/types'

const selected: BaggageCase = {
  id: 'BAG-101',
  subject: 'Первое обращение',
  status: 'new',
}
const other: BaggageCase = {
  id: 'BAG-102',
  subject: 'Второе обращение',
  status: 'in_progress',
}

function controlledService() {
  const requests: {
    resolve: (items: BaggageCase[]) => void
    reject: (error: Error) => void
  }[] = []
  const service: BaggageService = () =>
    new Promise<BaggageCase[]>((resolve, reject) => {
      requests.push({ resolve, reject })
    })
  vi.spyOn(serviceModule, 'createBaggageService').mockReturnValue(service)
  return requests
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.useRealTimers()
  window.history.replaceState({}, '', '/')
})

test('empty query scenario shows an empty result for every filter', async () => {
  vi.useFakeTimers()
  window.history.replaceState({}, '', '/?scenario=empty')
  render(<App />)
  await act(async () => vi.advanceTimersByTimeAsync(300))
  expect(screen.getByText('Обращений нет')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Новые' }))
  await act(async () => vi.advanceTimersByTimeAsync(800))
  expect(screen.getByText('Обращений нет')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'В работе' }))
  await act(async () => vi.advanceTimersByTimeAsync(100))
  expect(screen.getByText('Обращений нет')).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()
})

test('error-once query retries the current filter and restores selected details in StrictMode', async () => {
  vi.useFakeTimers()
  window.history.replaceState({}, '', '/?scenario=error-once')
  render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
  await act(async () => vi.advanceTimersByTimeAsync(300))
  fireEvent.click(screen.getByRole('button', { name: /BAG-102/ }))

  fireEvent.click(screen.getByRole('button', { name: 'В работе' }))
  await act(async () => vi.advanceTimersByTimeAsync(100))
  expect(screen.getByRole('alert').textContent).toContain(
    'Не удалось загрузить обращения',
  )
  expect(screen.queryByRole('region', { name: 'Детали обращения' })).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: 'Повторить' }))
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.getByRole('status').textContent).toBe('Загрузка...')
  await act(async () => vi.advanceTimersByTimeAsync(100))

  expect(
    screen
      .getByRole('button', { name: 'В работе' })
      .getAttribute('aria-pressed'),
  ).toBe('true')
  expect(screen.queryByRole('button', { name: /BAG-101/ })).toBeNull()
  expect(
    within(screen.getByRole('region', { name: 'Детали обращения' })).getByText(
      /BAG-102/,
    ),
  ).toBeTruthy()
})

test('clears selected details when the retry response no longer contains the item', async () => {
  const requests = controlledService()
  render(<App />)
  await act(async () => requests[0].resolve([selected, other]))
  fireEvent.click(screen.getByRole('button', { name: /BAG-101/ }))
  fireEvent.click(screen.getByRole('button', { name: 'Все' }))
  await act(async () => requests[1].reject(new Error('failure')))
  fireEvent.click(screen.getByRole('button', { name: 'Повторить' }))
  await act(async () => requests[2].resolve([other]))
  expect(
    screen.getByRole('region', { name: 'Детали обращения' }).textContent,
  ).toContain('Выберите обращение из списка')
  expect(
    screen
      .getByRole('button', { name: /BAG-102/ })
      .getAttribute('aria-pressed'),
  ).toBe('false')
})

test('switching filters after an error clears the error and loads the new filter', async () => {
  const requests = controlledService()
  render(<App />)
  await act(async () => requests[0].reject(new Error('failure')))
  expect(screen.getByRole('alert')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Новые' }))
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.getByRole('status').textContent).toBe('Загрузка...')
  await act(async () => requests[1].resolve([selected]))
  expect(screen.getByRole('button', { name: /BAG-101/ })).toBeTruthy()
  expect(
    screen.getByRole('button', { name: 'Новые' }).getAttribute('aria-pressed'),
  ).toBe('true')
})

test.each(['success', 'error'] as const)(
  'ignores a stale %s while retry is loading and after it succeeds',
  async (outcome) => {
    const requests = controlledService()
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Новые' }))
    fireEvent.click(screen.getByRole('button', { name: 'Новые' }))
    await act(async () => requests[2].reject(new Error('current failure')))
    fireEvent.click(screen.getByRole('button', { name: 'Повторить' }))
    await act(async () => {
      if (outcome === 'success') requests[0].resolve([other])
      else requests[0].reject(new Error('old failure'))
    })
    expect(screen.getByRole('status').textContent).toBe('Загрузка...')
    expect(screen.queryByRole('alert')).toBeNull()
    await act(async () => requests[3].resolve([selected]))
    await act(async () => {
      if (outcome === 'success') requests[1].resolve([other])
      else requests[1].reject(new Error('old failure'))
    })
    expect(screen.getByRole('button', { name: /BAG-101/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /BAG-102/ })).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  },
)
