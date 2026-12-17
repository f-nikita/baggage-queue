export type BaggageStatus = 'new' | 'in_progress'

export type BaggageFilter = 'all' | BaggageStatus

export interface BaggageCase {
  id: string
  subject: string
  status: BaggageStatus
}

export type RequestOrigin = 'initial' | 'user'

export type BaggageService = (
  filter: BaggageFilter,
  origin: RequestOrigin,
  signal: AbortSignal,
) => Promise<BaggageCase[]>
