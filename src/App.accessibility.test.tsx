import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import App from './App'
import * as serviceModule from './baggage/service'
import type { BaggageCase, BaggageService } from './baggage/types'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.useRealTimers()
  window.history.replaceState({}, '', '/')
})

function setup() {
  const requests: {
    resolve: (items: BaggageCase[]) => void
    reject: (error: Error) => void
  }[] = []
  const service: BaggageService = () =>
    new Promise<BaggageCase[]>((resolve, reject) => {
      requests.push({ resolve, reject })
    })
  vi.spyOn(serviceModule, 'createBaggageService').mockReturnValue(service)
  const user = userEvent.setup()
  render(<App />)
  return { user, requests }
}

const newCase: BaggageCase = {
  id: 'BAG-101',
  subject: 'Чемодан',
  status: 'new',
}
const progressCase: BaggageCase = {
  id: 'BAG-102',
  subject: 'Багаж',
  status: 'in_progress',
}

test.each(['{Enter}', ' '])(
  'navigates filters and chooses a case with %s, maintaining accessible pressed states',
  async (key) => {
    const { user, requests } = setup()
    expect(screen.getByRole('status').textContent).toContain('Загрузка')
    await act(async () => requests[0].resolve([newCase, progressCase]))

    await user.tab()
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Все' }),
    )
    await user.tab()
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Новые' }),
    )
    await user.keyboard('{Enter}')
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Новые' }),
    )
    expect(
      screen
        .getByRole('button', { name: 'Новые' })
        .getAttribute('aria-pressed'),
    ).toBe('true')
    expect(
      screen.getByRole('button', { name: 'Все' }).getAttribute('aria-pressed'),
    ).toBe('false')

    await act(async () => requests[1].resolve([newCase]))
    expect(
      screen.getByRole('heading', { name: 'Список обращений' }),
    ).toBeTruthy()
    await user.tab()
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'В работе' }),
    )
    await user.tab()
    const caseButton = screen.getByRole('button', { name: /BAG-101/ })
    expect(document.activeElement).toBe(caseButton)
    await user.keyboard(key)
    expect(caseButton.getAttribute('aria-pressed')).toBe('true')
    const details = screen.getByRole('region', { name: 'Детали обращения' })
    expect(within(details).getByText('Статус')).toBeTruthy()
    expect(within(details).getByText('Новое')).toBeTruthy()

    await user.tab({ shift: true })
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'В работе' }),
    )
  },
)

test.each(['{Enter}', ' '])(
  'retries with %s and moves focus to the active filter when retry disappears',
  async (key) => {
    window.history.replaceState({}, '', '/?scenario=error-once')
    const { user, requests } = setup()
    await act(async () => requests[0].resolve([newCase, progressCase]))
    await user.tab()
    await user.tab()
    await user.tab()
    const filter = screen.getByRole('button', { name: 'В работе' })
    expect(document.activeElement).toBe(filter)
    await user.keyboard(' ')
    await act(async () => requests[1].reject(new Error('Ошибка')))
    expect(screen.getByRole('alert')).toBeTruthy()
    await user.tab()
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Повторить' }),
    )
    await user.keyboard(key)
    expect(document.activeElement).toBe(filter)
    expect(screen.getByRole('status').textContent).toContain('Загрузка')
    await act(async () => requests[2].resolve([progressCase]))
    expect(document.activeElement).toBe(filter)
    expect(
      screen.getByRole('button', { name: /BAG-102/ }).textContent,
    ).toContain('В работе')
  },
)

test('announces an empty result as a status', async () => {
  window.history.replaceState({}, '', '/?scenario=empty')
  vi.useFakeTimers()
  render(<App />)
  await act(async () => vi.advanceTimersByTimeAsync(300))
  expect(screen.getByRole('status').textContent).toContain('Обращений нет')
})
