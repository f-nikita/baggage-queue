import type { BaggageCase, BaggageFilter, BaggageService } from './types'

const cases: BaggageCase[] = [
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

// Задание не задаёт задержку для all; используем фиксированные 300 мс.
const delays: Record<BaggageFilter, number> = {
  all: 300,
  new: 800,
  in_progress: 100,
}

/** search — строка query-параметров; новый экземпляр сбрасывает error-once. */
export function createBaggageService(search: string): BaggageService {
  const scenario = new URLSearchParams(search).get('scenario')
  let errorAvailable = scenario === 'error-once'

  return (filter, origin, signal) => {
    if (signal.aborted) {
      return Promise.reject(new DOMException('Запрос отменён', 'AbortError'))
    }

    const shouldFail = errorAvailable && origin === 'user'
    if (shouldFail) errorAvailable = false

    return new Promise((resolve, reject) => {
      const onAbort = () => {
        clearTimeout(timer)
        reject(new DOMException('Запрос отменён', 'AbortError'))
      }
      const timer = setTimeout(() => {
        signal.removeEventListener('abort', onAbort)
        if (shouldFail) {
          reject(new Error('Не удалось загрузить обращения'))
          return
        }

        const result =
          scenario === 'empty'
            ? []
            : cases
                .filter((item) => filter === 'all' || item.status === filter)
                .map((item) => ({ ...item }))
        resolve(result)
      }, delays[filter])
      signal.addEventListener('abort', onAbort, { once: true })
    })
  }
}
