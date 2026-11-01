import { useTrainingSession } from '../hooks/useTrainingSession'
import { TRAINING_ACTION_LABELS } from '../training'
import type {
  AnswerEvaluation,
  EvaluationGrade,
  TrainingAction,
  TrainingCategory,
  TrainingScenario,
  TrainingStats,
} from '../training'
import { CloudSyncNotice } from './CloudSyncNotice'
import { PlayingCard } from './PlayingCard'

const CATEGORY_LABELS: Record<TrainingCategory, string> = {
  'opening-range': 'Opening range',
  'facing-open': 'Facing an open',
  'facing-three-bet': 'Facing a 3-bet',
  'blind-defense': 'Blind defense',
}

export function TrainingMode() {
  const training = useTrainingSession()

  return (
    <section className="panel training-panel">
      <div className="panel-heading">
        <div>
          <h1>Training</h1>
          <p className="panel-copy">
            Curated preflop spots with structured feedback. This is a practice aid, not a solver output.
          </p>
        </div>
        {training.progressStats.attempted > 0 ? (
          <button
            type="button"
            className="btn"
            disabled={training.syncStatus.state === 'syncing'}
            onClick={training.resetProgress}
          >
            Reset progress
          </button>
        ) : null}
      </div>

      <CloudSyncNotice status={training.syncStatus} onRetry={training.retrySync} />

      <div className="training-stats" aria-label="Training progress">
        <TrainingStat label="Attempted" value={String(training.progressStats.attempted)} />
        <TrainingStat label="Correct" value={String(training.progressStats.correct)} />
        <TrainingStat label="Accuracy" value={training.progressStats.accuracy + '%'} />
        <TrainingStat label="Sessions" value={String(training.sessionsCompleted)} />
      </div>

      {training.completed ? (
        <SessionComplete
          stats={training.sessionStats}
          sessionsCompleted={training.sessionsCompleted}
          onRestart={training.restart}
        />
      ) : training.scenario ? (
        <ScenarioCard
          scenario={training.scenario}
          feedback={training.feedback}
          sessionIndex={training.sessionIndex}
          totalScenarios={training.totalScenarios}
          isLastScenario={training.isLastScenario}
          onAnswer={training.answer}
          onNext={training.next}
        />
      ) : null}
    </section>
  )
}

function TrainingStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="training-stat">
      <span className="training-stat-value">{value}</span>
      <span className="training-stat-label">{label}</span>
    </div>
  )
}

interface ScenarioCardProps {
  scenario: TrainingScenario
  feedback: AnswerEvaluation | null
  sessionIndex: number
  totalScenarios: number
  isLastScenario: boolean
  onAnswer: (action: TrainingAction) => void
  onNext: () => void
}

function ScenarioCard({
  scenario,
  feedback,
  sessionIndex,
  totalScenarios,
  isLastScenario,
  onAnswer,
  onNext,
}: ScenarioCardProps) {
  return (
    <article className="training-card">
      <div className="training-card-head">
        <div>
          <span className="training-kicker">{CATEGORY_LABELS[scenario.category]}</span>
          <h2>{scenario.title}</h2>
        </div>
        <span className="training-counter">
          Question {sessionIndex + 1} / {totalScenarios}
        </span>
      </div>

      <div className="training-meta">
        <span>Position {scenario.position}</span>
        <span>{scenario.effectiveStackBb} BB effective</span>
        <span>
          Blinds {scenario.blinds.small}/{scenario.blinds.big}
        </span>
      </div>

      <div className="training-spot">
        <div className="training-hole-cards" aria-label="Your hole cards">
          {scenario.holeCards.map((card, index) => (
            <PlayingCard key={index} card={card} />
          ))}
        </div>
        <p className="training-action-before">{scenario.actionBefore}</p>
      </div>

      <div className="training-actions">
        {scenario.availableActions.map((action) => (
          <button
            key={action}
            type="button"
            className={answerClass(action, feedback, scenario.recommendedAction)}
            disabled={Boolean(feedback)}
            onClick={() => onAnswer(action)}
          >
            {TRAINING_ACTION_LABELS[action]}
          </button>
        ))}
      </div>

      {feedback ? (
        <div className={'training-feedback ' + feedback.grade} role="status">
          <div className="feedback-head">
            <strong>{gradeLabel(feedback.grade)}</strong>
            <span>Recommended: {TRAINING_ACTION_LABELS[feedback.recommendedAction]}</span>
          </div>
          <p>{feedback.feedback}</p>
          <p className="muted">{feedback.explanation}</p>
          <button type="button" className="btn btn-primary" onClick={onNext}>
            {isLastScenario ? 'Finish session' : 'Next scenario'}
          </button>
        </div>
      ) : null}
    </article>
  )
}

interface SessionCompleteProps {
  stats: TrainingStats
  sessionsCompleted: number
  onRestart: () => void
}

function SessionComplete({ stats, sessionsCompleted, onRestart }: SessionCompleteProps) {
  return (
    <div className="training-complete">
      <span className="training-kicker">Session complete</span>
      <h2>
        {stats.correct} of {stats.attempted} recommended actions
      </h2>
      <div className="training-score">
        <span>{stats.accuracy}%</span>
        <span className="muted">accuracy</span>
      </div>
      <p className="muted">
        {stats.reasonable} reasonable alternative{stats.reasonable === 1 ? '' : 's'} · {stats.poor} poor choice
        {stats.poor === 1 ? '' : 's'}
      </p>
      <p className="muted">Sessions completed: {sessionsCompleted}</p>
      <button type="button" className="btn btn-primary" onClick={onRestart}>
        Practice again
      </button>
    </div>
  )
}

function answerClass(
  action: TrainingAction,
  feedback: AnswerEvaluation | null,
  recommendedAction: TrainingAction,
): string {
  const classes = ['btn', 'btn-answer']
  if (feedback && action === feedback.chosenAction) classes.push('chosen-' + feedback.grade)
  if (feedback && action === recommendedAction) classes.push('recommended')
  return classes.join(' ')
}

function gradeLabel(grade: EvaluationGrade): string {
  if (grade === 'correct') return 'Correct'
  if (grade === 'acceptable') return 'Reasonable alternative'
  return 'Poor choice'
}
