import { useRef } from 'react'
import { useBaggageQueue } from './baggage/useBaggageQueue'
import type { BaggageFilter, BaggageStatus } from './baggage/types'
import styles from './App.module.css'

const filters: { value: BaggageFilter; label: string }[] = [
  { value: 'all', label: 'Все' },
  { value: 'new', label: 'Новые' },
  { value: 'in_progress', label: 'В работе' },
]
const statusLabels: Record<BaggageStatus, string> = {
  new: 'Новое',
  in_progress: 'В работе',
}

export default function App() {
  const { state, load, select } = useBaggageQueue()
  const activeFilterRef = useRef<HTMLButtonElement>(null)
  const selected =
    state.status === 'success'
      ? state.items.find((item) => item.id === state.selectedId)
      : undefined

  return (
    <main className={styles.main}>
      <p className={styles.eyebrow}>Багажная служба</p>
      <h1>Очередь обращений по багажу</h1>
      <div
        className={styles.filters}
        aria-label="Фильтры обращений"
        role="group"
      >
        {filters.map(({ value, label }) => (
          <button
            key={value}
            ref={state.filter === value ? activeFilterRef : undefined}
            type="button"
            aria-pressed={state.filter === value}
            onClick={() => load(value)}
          >
            {label}
          </button>
        ))}
      </div>
      <p className={styles.message} role="status">
        {state.status === 'loading'
          ? 'Загрузка...'
          : state.status === 'success' && state.items.length === 0
            ? 'Обращений нет'
            : ''}
      </p>
      {state.status === 'error' && (
        <div className={styles.error}>
          <p role="alert">Не удалось загрузить обращения</p>
          <button
            type="button"
            onClick={() => {
              activeFilterRef.current?.focus()
              load(state.filter)
            }}
          >
            Повторить
          </button>
        </div>
      )}
      {state.status === 'success' && state.items.length > 0 && (
        <div className={styles.content}>
          <section className={styles.panel} aria-labelledby="list-heading">
            <div className={styles.panelHeader}>
              <h2 id="list-heading">Список обращений</h2>
              <span className={styles.count}>{state.items.length}</span>
            </div>
            <ul className={styles.list}>
              {state.items.map((item) => (
                <li key={item.id}>
                  <button
                    className={styles.caseButton}
                    type="button"
                    aria-pressed={item.id === state.selectedId}
                    onClick={() => select(item.id)}
                  >
                    <span className={styles.caseMeta}>
                      <span className={styles.caseId}>{item.id}</span>
                      <span
                        className={`${styles.badge} ${styles[item.status]}`}
                      >
                        {statusLabels[item.status]}
                      </span>
                    </span>
                    <span className={styles.subject}>{item.subject}</span>
                    {item.id === state.selectedId && (
                      <span className={styles.selectedMark}>✓ Выбрано</span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </section>
          <section
            className={`${styles.panel} ${styles.details}`}
            aria-labelledby="details-heading"
          >
            <h2 id="details-heading">Детали обращения</h2>
            {selected ? (
              <dl className={styles.fields}>
                <div>
                  <dt>Идентификатор</dt>
                  <dd className={styles.detailId}>{selected.id}</dd>
                </div>
                <div>
                  <dt>Тема</dt>
                  <dd>{selected.subject}</dd>
                </div>
                <div>
                  <dt>Статус</dt>
                  <dd>
                    <span
                      className={`${styles.badge} ${styles[selected.status]}`}
                    >
                      {statusLabels[selected.status]}
                    </span>
                  </dd>
                </div>
              </dl>
            ) : (
              <p className={styles.placeholder}>Выберите обращение из списка</p>
            )}
          </section>
        </div>
      )}
    </main>
  )
}
