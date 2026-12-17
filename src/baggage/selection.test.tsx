import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useBaggageQueue } from './useBaggageQueue'
import type { BaggageCase, BaggageService } from './types'

const selected: BaggageCase = {
  id: 'BAG-101',
  subject: 'Первое',
  status: 'new',
}
const other: BaggageCase = {
  id: 'BAG-102',
  subject: 'Второе',
  status: 'in_progress',
}

function setup() {
  const requests: {
    resolve: (items: BaggageCase[]) => void
    reject: (error: Error) => void
  }[] = []
  const service: BaggageService = vi.fn(
    () =>
      new Promise<BaggageCase[]>((resolve, reject) =>
        requests.push({ resolve, reject }),
      ),
  )
  const hook = renderHook(() => useBaggageQueue(service))
  return { ...hook, requests }
}

afterEach(cleanup)

describe('selection', () => {
  it('keeps the selected ID through loading and an error, and preserves it when the next response contains the item', async () => {
    const { result, requests } = setup()
    await act(async () => requests[0].resolve([selected, other]))
    act(() => result.current.select(selected.id))
    act(() => result.current.load('new'))
    expect(result.current.state).toMatchObject({
      status: 'loading',
      selectedId: selected.id,
    })
    await act(async () => requests[1].reject(new Error('failure')))
    expect(result.current.state).toMatchObject({
      status: 'error',
      selectedId: selected.id,
    })
    act(() => result.current.load('new'))
    await act(async () => requests[2].resolve([selected]))
    expect(result.current.state).toMatchObject({
      status: 'success',
      selectedId: selected.id,
      items: [selected],
    })
  })

  it.each([{ items: [other] }, { items: [] }])(
    'clears selection atomically when the new result is $items',
    async ({ items }) => {
      const { result, requests } = setup()
      await act(async () => requests[0].resolve([selected, other]))
      act(() => result.current.select(selected.id))
      act(() => result.current.load('all'))
      await act(async () => requests[1].resolve(items))
      expect(result.current.state).toMatchObject({
        status: 'success',
        selectedId: null,
        items,
      })
    },
  )

  it.each(['success', 'error'] as const)(
    'does not change current selection when an old request finishes with %s',
    async (outcome) => {
      const { result, requests } = setup()
      await act(async () => requests[0].resolve([selected, other]))
      act(() => result.current.select(selected.id))
      act(() => result.current.load('in_progress'))
      act(() => result.current.load('all'))
      await act(async () => requests[2].resolve([selected]))
      await act(async () => {
        if (outcome === 'success') requests[1].resolve([other])
        else requests[1].reject(new Error('old error'))
      })
      expect(result.current.state).toMatchObject({
        status: 'success',
        selectedId: selected.id,
        items: [selected],
      })
    },
  )
})
