import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createBaggageService } from './service'

const freshSignal = () => new AbortController().signal

const records = [
  { id: 'BAG-101', subject: 'Чемодан не выдан после прилёта', status: 'new' },
  {
    id: 'BAG-102',
    subject: 'Уточнить адрес доставки найденного багажа',
    status: 'in_progress',
  },
  {
    id: 'BAG-103',
    subject: 'Проверить обращение о повреждении чемодана',
    status: 'in_progress',
  },
]

describe('baggage service', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('cancels a pending request and clears its timer', async () => {
    const controller = new AbortController()
    const service = createBaggageService('')
    const response = service('new', 'user', controller.signal)
    const rejection = expect(response).rejects.toMatchObject({
      name: 'AbortError',
    })
    expect(vi.getTimerCount()).toBe(1)
    controller.abort()
    await rejection
    expect(vi.getTimerCount()).toBe(0)
  })

  it('rejects an already aborted request without scheduling a timer', async () => {
    const controller = new AbortController()
    controller.abort()
    const service = createBaggageService('')
    await expect(
      service('all', 'user', controller.signal),
    ).rejects.toMatchObject({
      name: 'AbortError',
    })
    expect(vi.getTimerCount()).toBe(0)
  })

  it('removes its abort listener when a request completes', async () => {
    const controller = new AbortController()
    const removeListener = vi.spyOn(controller.signal, 'removeEventListener')
    const service = createBaggageService('')
    const response = service('all', 'user', controller.signal)
    await vi.runAllTimersAsync()
    await expect(response).resolves.toEqual(records)
    expect(removeListener).toHaveBeenCalledWith('abort', expect.any(Function))
  })

  it('does not consume error-once for a request aborted before it starts', async () => {
    const controller = new AbortController()
    controller.abort()
    const service = createBaggageService('?scenario=error-once')
    await expect(
      service('all', 'user', controller.signal),
    ).rejects.toMatchObject({
      name: 'AbortError',
    })
    const failure = expect(
      service('all', 'user', freshSignal()),
    ).rejects.toThrow('Не удалось загрузить обращения')
    await vi.runAllTimersAsync()
    await failure
  })

  it.each([
    ['all', 300, records],
    ['new', 800, [records[0]]],
    ['in_progress', 100, records.slice(1)],
  ] as const)(
    'returns the %s records in order after %i ms',
    async (filter, delay, expected) => {
      const service = createBaggageService('')
      const completed = vi.fn()
      const response = service(filter, 'user', freshSignal()).then((result) => {
        completed()
        return result
      })

      await vi.advanceTimersByTimeAsync(delay - 1)
      expect(completed).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(1)
      await expect(response).resolves.toEqual(expected)
      expect(completed).toHaveBeenCalledOnce()
    },
  )

  it.each(['all', 'new', 'in_progress'] as const)(
    'returns an empty result for %s in the empty scenario',
    async (filter) => {
      const service = createBaggageService('?scenario=empty')
      const response = service(filter, 'user', freshSignal())
      await vi.runAllTimersAsync()
      await expect(response).resolves.toEqual([])
    },
  )

  it('preserves the filter delay for the empty scenario', async () => {
    const service = createBaggageService('?scenario=empty')
    const completed = vi.fn()
    const response = service('new', 'user', freshSignal()).then((result) => {
      completed()
      return result
    })
    await vi.advanceTimersByTimeAsync(799)
    expect(completed).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    await expect(response).resolves.toEqual([])
  })

  it('does not expose mutable source records to callers', async () => {
    const service = createBaggageService('')
    const first = service('all', 'user', freshSignal())
    await vi.advanceTimersByTimeAsync(300)
    const result = await first
    result[0].subject = 'Изменено'

    const second = service('all', 'user', freshSignal())
    await vi.advanceTimersByTimeAsync(300)
    await expect(second).resolves.toEqual(records)
  })

  it('does not consume error-once during repeated initial requests and succeeds on retry', async () => {
    const service = createBaggageService('?scenario=error-once')
    const firstInitial = service('all', 'initial', freshSignal())
    const secondInitial = service('all', 'initial', freshSignal())
    await vi.advanceTimersByTimeAsync(300)
    await expect(firstInitial).resolves.toEqual(records)
    await expect(secondInitial).resolves.toEqual(records)

    const failure = expect(
      service('new', 'user', freshSignal()),
    ).rejects.toThrow()
    await vi.advanceTimersByTimeAsync(800)
    await failure

    const retry = service('new', 'user', freshSignal())
    await vi.advanceTimersByTimeAsync(800)
    await expect(retry).resolves.toEqual([records[0]])
  })

  it('assigns the one error to the first user request even when requests overlap', async () => {
    const service = createBaggageService('?scenario=error-once')
    const failure = expect(
      service('new', 'user', freshSignal()),
    ).rejects.toThrow()
    const success = service('in_progress', 'user', freshSignal())
    await vi.advanceTimersByTimeAsync(100)
    await expect(success).resolves.toEqual(records.slice(1))
    await vi.advanceTimersByTimeAsync(700)
    await failure
  })

  it('uses the normal mode for an unknown scenario and resets error-once per instance', async () => {
    const normal = createBaggageService('?scenario=other')
    const normalResult = normal('all', 'user', freshSignal())
    await vi.advanceTimersByTimeAsync(300)
    await expect(normalResult).resolves.toEqual(records)

    const fresh = createBaggageService('?scenario=error-once')
    const failure = expect(
      fresh('all', 'user', freshSignal()),
    ).rejects.toThrow()
    await vi.advanceTimersByTimeAsync(300)
    await failure
  })
})
