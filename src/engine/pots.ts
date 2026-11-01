import type { Pot } from './types'

export interface Contributor {
  id: string
  committed: number
  folded: boolean
}

export function buildPots(players: Contributor[]): Pot[] {
  const contribs = players
    .filter((player) => player.committed > 0)
    .map((player) => ({
      id: player.id,
      amount: player.committed,
      folded: player.folded,
    }))

  const layers: Pot[] = []
  while (contribs.some((entry) => entry.amount > 0)) {
    const active = contribs.filter((entry) => entry.amount > 0)
    let min = Infinity
    for (const entry of active) {
      if (entry.amount < min) min = entry.amount
    }
    const amount = min * active.length
    const eligibleIds = active.filter((entry) => !entry.folded).map((entry) => entry.id)
    layers.push({ amount, eligibleIds })
    for (const entry of active) {
      entry.amount -= min
    }
  }

  return layers
}

export function potTotal(players: Contributor[]): number {
  let total = 0
  for (const player of players) {
    total += player.committed
  }
  return total
}
