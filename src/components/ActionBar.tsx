import { useMemo, useState } from 'react'
import type { BettingAction, LegalActions } from '../engine'

interface ActionBarProps {
  legal: LegalActions
  enabled: boolean
  streetComplete: boolean
  onAction: (action: BettingAction) => void
  onNextHand: () => void
}

export function ActionBar({ legal, enabled, streetComplete, onAction, onNextHand }: ActionBarProps) {
  const sliderMin = legal.canBet ? legal.minBetTo : legal.minRaiseTo
  const sliderMax = legal.canBet ? legal.maxBetTo : legal.maxRaiseTo
  const [amount, setAmount] = useState(sliderMin)

  const sized = useMemo(() => {
    if (Number.isNaN(amount)) return sliderMin
    return Math.min(sliderMax, Math.max(sliderMin, amount))
  }, [amount, sliderMax, sliderMin])

  if (streetComplete) {
    return (
      <div className="action-bar">
        <button type="button" className="btn btn-primary" onClick={onNextHand}>
          Next hand
        </button>
      </div>
    )
  }

  return (
    <div className="action-bar">
      <div className="action-buttons">
        <button type="button" className="btn" disabled={!enabled || !legal.canFold} onClick={() => onAction({ type: 'fold' })}>
          Fold
        </button>
        {legal.canCheck ? (
          <button type="button" className="btn" disabled={!enabled} onClick={() => onAction({ type: 'check' })}>
            Check
          </button>
        ) : (
          <button type="button" className="btn" disabled={!enabled || !legal.canCall} onClick={() => onAction({ type: 'call' })}>
            Call {legal.callAmount}
          </button>
        )}
        {legal.canBet ? (
          <button
            type="button"
            className="btn btn-accent"
            disabled={!enabled}
            onClick={() => onAction({ type: 'bet', amount: sized })}
          >
            Bet {sized}
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-accent"
            disabled={!enabled || !legal.canRaise}
            onClick={() => onAction({ type: 'raise', amount: sized })}
          >
            Raise to {sized}
          </button>
        )}
        <button type="button" className="btn btn-danger" disabled={!enabled || !legal.canAllIn} onClick={() => onAction({ type: 'allin' })}>
          All-in
        </button>
      </div>
      {(legal.canBet || legal.canRaise) && enabled ? (
        <label className="raise-control">
          <span>Amount</span>
          <input
            type="range"
            min={sliderMin}
            max={sliderMax}
            value={sized}
            onChange={(event) => setAmount(Number(event.target.value))}
          />
          <input
            type="number"
            min={sliderMin}
            max={sliderMax}
            value={sized}
            onChange={(event) => setAmount(Number(event.target.value))}
          />
        </label>
      ) : null}
    </div>
  )
}
