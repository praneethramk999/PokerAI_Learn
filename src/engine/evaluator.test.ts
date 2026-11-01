import { describe, expect, it } from 'vitest'
import { parseCards } from './cards'
import { compareHands, describeHandValue, evaluateBest, evaluateFive, HAND_CATEGORY } from './evaluator'

function score(text: string) {
  return evaluateFive(parseCards(text))
}

describe('hand rankings', () => {
  it('ranks categories in the standard order', () => {
    const high = score('As Kd 9c 7h 2s')
    const pair = score('As Ad 9c 7h 2s')
    const twoPair = score('As Ad 9c 9h 2s')
    const trips = score('As Ad Ac 7h 2s')
    const straight = score('9s 8d 7c 6h 5s')
    const flush = score('As Js 9s 7s 2s')
    const boat = score('As Ad Ac 7h 7s')
    const quads = score('As Ad Ac Ah 2s')
    const sf = score('9s 8s 7s 6s 5s')
    const royal = score('As Ks Qs Js Ts')

    expect(high[0]).toBe(HAND_CATEGORY.highCard)
    expect(pair[0]).toBe(HAND_CATEGORY.pair)
    expect(twoPair[0]).toBe(HAND_CATEGORY.twoPair)
    expect(trips[0]).toBe(HAND_CATEGORY.threeOfAKind)
    expect(straight[0]).toBe(HAND_CATEGORY.straight)
    expect(flush[0]).toBe(HAND_CATEGORY.flush)
    expect(boat[0]).toBe(HAND_CATEGORY.fullHouse)
    expect(quads[0]).toBe(HAND_CATEGORY.fourOfAKind)
    expect(sf[0]).toBe(HAND_CATEGORY.straightFlush)
    expect(royal[0]).toBe(HAND_CATEGORY.straightFlush)

    const ladder = [high, pair, twoPair, trips, straight, flush, boat, quads, sf, royal]
    for (let i = 0; i < ladder.length - 1; i++) {
      const left = ladder[i]
      const right = ladder[i + 1]
      expect(left).toBeDefined()
      expect(right).toBeDefined()
      expect(compareHands(right!, left!)).toBeGreaterThan(0)
    }
  })

  it('treats A-5 as a five-high wheel straight', () => {
    const wheel = score('As 5d 4c 3h 2s')
    const sixHigh = score('6s 5d 4c 3h 2s')
    expect(wheel[0]).toBe(HAND_CATEGORY.straight)
    expect(wheel[1]).toBe(5)
    expect(compareHands(sixHigh, wheel)).toBeGreaterThan(0)
  })

  it('identifies a royal flush', () => {
    const royal = score('Ah Kh Qh Jh Th')
    expect(describeHandValue(royal)).toBe('Royal Flush')
  })

  it('uses kickers to break ties', () => {
    const acePairKing = score('As Ad Kd 8c 2h')
    const acePairQueen = score('Ah Ac Qd 8s 2c')
    expect(compareHands(acePairKing, acePairQueen)).toBeGreaterThan(0)
  })

  it('picks the best five-card combination from seven cards', () => {
    const value = evaluateBest(parseCards('As Ad Ac 2h 3c Kh Kd'))
    expect(value[0]).toBe(HAND_CATEGORY.fullHouse)
    expect(value[1]).toBe(14)
    expect(value[2]).toBe(13)
    expect(describeHandValue(value)).toBe('Full House')
  })

  it('does not invent a straight from paired ranks', () => {
    const value = score('As Ad 5c 4h 3s')
    expect(value[0]).toBe(HAND_CATEGORY.pair)
  })
})
