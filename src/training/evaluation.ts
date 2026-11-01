import type { AnswerEvaluation, EvaluationGrade, TrainingAction, TrainingScenario } from './types'

export const TRAINING_ACTION_LABELS: Record<TrainingAction, string> = {
  fold: 'Fold',
  call: 'Call',
  raise: 'Raise',
}

export function evaluateAnswer(scenario: TrainingScenario, action: TrainingAction): AnswerEvaluation {
  if (!scenario.availableActions.includes(action)) {
    throw new Error('That action is not available for this scenario')
  }

  const correct = action === scenario.recommendedAction
  let grade: EvaluationGrade
  if (correct) {
    grade = 'correct'
  } else if (scenario.acceptableActions.includes(action)) {
    grade = 'acceptable'
  } else {
    grade = 'poor'
  }

  const recommended = TRAINING_ACTION_LABELS[scenario.recommendedAction]
  let feedback: string
  if (grade === 'correct') {
    feedback = 'That matches the recommended action for this spot.'
  } else if (grade === 'acceptable') {
    feedback = 'That is a reasonable alternative. The recommended action is ' + recommended + '.'
  } else {
    feedback = 'That is a poor choice for this spot. The recommended action is ' + recommended + '.'
  }

  return {
    grade,
    correct,
    chosenAction: action,
    recommendedAction: scenario.recommendedAction,
    feedback,
    explanation: scenario.explanation,
  }
}
