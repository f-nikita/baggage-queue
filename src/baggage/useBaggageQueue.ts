import { useCallback, useEffect, useRef, useState } from 'react'
import { createBaggageService } from './service'
import type {
  BaggageCase,
  BaggageFilter,
  BaggageService,
  RequestOrigin,
} from './types'

type QueueState = { selectedId: string | null } & (
  | { status: 'loading'; filter: BaggageFilter }
  | { status: 'success'; filter: BaggageFilter; items: BaggageCase[] }
  | { status: 'error'; filter: BaggageFilter }
)

export function useBaggageQueue(serviceOverride?: BaggageService) {
  const [service] = useState(
    () => serviceOverride ?? createBaggageService(window.location.search),
  )
  const [state, setState] = useState<QueueState>({
    status: 'loading',
    filter: 'all',
    selectedId: null,
  })
  const requestId = useRef(0)
  const activeRequest = useRef<AbortController | null>(null)

  const start = useCallback(
    (filter: BaggageFilter, origin: RequestOrigin) => {
      const id = ++requestId.current
      activeRequest.current?.abort()

      const controller = new AbortController()
      activeRequest.current = controller

      setState((previous) => ({
        status: 'loading',
        filter,
        selectedId: previous.selectedId,
      }))
      void service(filter, origin, controller.signal).then(
        (items) => {
          if (requestId.current === id && !controller.signal.aborted) {
            setState((previous) => ({
              status: 'success',
              filter,
              items,
              selectedId: items.some((item) => item.id === previous.selectedId)
                ? previous.selectedId
                : null,
            }))
          }
        },
        () => {
          if (requestId.current === id && !controller.signal.aborted) {
            setState((previous) => ({
              status: 'error',
              filter,
              selectedId: previous.selectedId,
            }))
          }
        },
      )
    },
    [service],
  )

  useEffect(() => {
    start('all', 'initial')
    return () => {
      requestId.current += 1
      activeRequest.current?.abort()
    }
  }, [start])

  const load = useCallback(
    (filter: BaggageFilter) => start(filter, 'user'),
    [start],
  )

  const select = useCallback((id: string) => {
    setState((previous) =>
      previous.status === 'success' &&
      previous.items.some((item) => item.id === id)
        ? { ...previous, selectedId: id }
        : previous,
    )
  }, [])

  return { state, load, select }
}
