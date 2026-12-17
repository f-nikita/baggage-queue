import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useBaggageQueue } from './useBaggageQueue'
import type { BaggageCase, BaggageService } from './types'

const newCase: BaggageCase = { id: 'BAG-101', subject: 'Новый', status: 'new' }
const progressCase: BaggageCase = {
  id: 'BAG-102',
  subject: 'В работе',
  status: 'in_progress',
}

function controlledService() {
  const requests: {
    resolve: (value: BaggageCase[]) => void
    reject: (error: Error) => void
  }[] = []
  const service: BaggageService = vi.fn(
    () =>
      new Promise<BaggageCase[]>((resolve, reject) => {
        requests.push({ resolve, reject })
      }),
  )
  return { service, requests }
}

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('useBaggageQueue', () => {
  it('aborts the previous request on every load and the current request on unmount', () => {
    const signals: AbortSignal[] = []
    const service: BaggageService = (_filter, _origin, signal) => {
      signals.push(signal)
      return new Promise(() => {})
    }
    const { result, unmount } = renderHook(() => useBaggageQueue(service))
    act(() => result.current.load('new'))
    expect(signals[0].aborted).toBe(true)
    expect(signals[1].aborted).toBe(false)
    act(() => result.current.load('new'))
    expect(signals[1].aborted).toBe(true)
    expect(signals[2].aborted).toBe(false)
    unmount()
    expect(signals[2].aborted).toBe(true)
  })

  it('starts loading all and displays the successful response in its original order', async () => {
    const { service, requests } = controlledService()
    const { result } = renderHook(() => useBaggageQueue(service))
    expect(service).toHaveBeenCalledWith(
      'all',
      'initial',
      expect.any(AbortSignal),
    )
    expect(result.current.state).toMatchObject({
      status: 'loading',
      filter: 'all',
    })
    await act(async () => requests[0].resolve([progressCase, newCase]))
    expect(result.current.state).toMatchObject({
      status: 'success',
      filter: 'all',
      items: [progressCase, newCase],
    })
  })

  it.each(['success', 'error'] as const)(
    'ignores stale %s while the latest request is loading and after it succeeds',
    async (outcome) => {
      const { service, requests } = controlledService()
      const { result } = renderHook(() => useBaggageQueue(service))
      act(() => result.current.load('new'))
      await act(async () => {
        if (outcome === 'success') requests[0].resolve([progressCase])
        else requests[0].reject(new Error('old error'))
      })
      expect(result.current.state).toMatchObject({
        status: 'loading',
        filter: 'new',
      })
      act(() => result.current.load('in_progress'))
      await act(async () => requests[2].resolve([progressCase]))
      await act(async () => {
        if (outcome === 'success') requests[1].resolve([newCase])
        else requests[1].reject(new Error('old error'))
      })
      expect(result.current.state).toMatchObject({
        status: 'success',
        filter: 'in_progress',
        items: [progressCase],
      })
    },
  )

  it('does not replace the current error with a stale success', async () => {
    const { service, requests } = controlledService()
    const { result } = renderHook(() => useBaggageQueue(service))
    act(() => result.current.load('new'))
    await act(async () => requests[1].reject(new Error('failure')))
    expect(result.current.state).toMatchObject({
      status: 'error',
      filter: 'new',
    })
    await act(async () => requests[0].resolve([progressCase]))
    expect(result.current.state).toMatchObject({
      status: 'error',
      filter: 'new',
    })
  })

  it('distinguishes A → B → A and same-filter requests by request, not filter', async () => {
    const { service, requests } = controlledService()
    const { result } = renderHook(() => useBaggageQueue(service))
    act(() => {
      result.current.load('new')
      result.current.load('in_progress')
      result.current.load('new')
      result.current.load('new')
    })
    const [initial, firstNew, inProgress, secondNew, latestNew] = requests

    await act(async () => latestNew.resolve([newCase]))
    for (const complete of [
      () => firstNew.resolve([progressCase]),
      () => inProgress.reject(new Error('old')),
      () => secondNew.resolve([]),
      () => initial.resolve([]),
    ]) {
      await act(async () => complete())
      expect(result.current.state).toMatchObject({
        status: 'success',
        filter: 'new',
        items: [newCase],
      })
    }
  })

  it('invalidates an old request immediately when a new one starts', async () => {
    const { service, requests } = controlledService()
    const { result } = renderHook(() => useBaggageQueue(service))
    await act(async () => {
      requests[0].resolve([newCase])
      result.current.load('in_progress')
      await Promise.resolve()
    })
    expect(result.current.state).toMatchObject({
      status: 'loading',
      filter: 'in_progress',
    })
  })

  it('invalidates the first StrictMode effect and accepts the second', async () => {
    const { service, requests } = controlledService()
    const { result } = renderHook(() => useBaggageQueue(service), {
      reactStrictMode: true,
    })
    expect(requests).toHaveLength(2)
    await act(async () => requests[0].resolve([newCase]))
    expect(result.current.state).toMatchObject({
      status: 'loading',
      filter: 'all',
    })
    await act(async () => requests[1].resolve([progressCase]))
    expect(result.current.state).toMatchObject({
      status: 'success',
      filter: 'all',
      items: [progressCase],
    })
  })

  it('ignores a response after unmount', async () => {
    const { service, requests } = controlledService()
    const { result, unmount } = renderHook(() => useBaggageQueue(service))
    unmount()
    await act(async () => requests[0].resolve([newCase]))
    expect(result.current.state).toMatchObject({
      status: 'loading',
      filter: 'all',
    })
  })
})
