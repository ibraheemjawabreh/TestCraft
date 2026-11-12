import 'server-only'
import { choice, fixture, normalizeAnswer, paired, practicalCase, type Answer, type Outcome, type Task } from './model'

export function gradeTask(task: Task, answer: Answer | undefined): Outcome {
  const base = { task: task.id, answer: answer ?? null }
  if (answer === undefined || answer === '' || (Array.isArray(answer) && !answer.some(Boolean))) {
    return { ...base, points: 0, state: 'unanswered' }
  }
  if (task.manual) {
    const text = typeof answer === 'string' ? answer : typeof answer === 'object' && !Array.isArray(answer) ? answer.notes : ''
    return text.trim() ? { ...base, points: null, state: 'pending' } : { ...base, points: 0, state: 'unanswered' }
  }

  const { kind, correct, points } = task
  let earned = 0
  if (kind === 'blank' && typeof answer === 'string') {
    earned = correct.some(value => normalizeAnswer(value) === normalizeAnswer(answer)) ? points : 0
  } else if ((kind === 'web' || kind === 'api') && typeof answer === 'object' && !Array.isArray(answer)) {
    earned = practicalCase(kind, answer.input) === task.check && fixture(kind, answer.input).status === answer.status ? points : 0
  } else if (kind === 'multiple' && Array.isArray(answer)) {
    const selected = new Set(answer)
    if (answer.length !== selected.size || answer.some(id => !task.options.some(option => option.id === id))) {
      return { ...base, points: 0, state: 'graded' }
    }
    const matches = correct.filter(id => selected.has(id)).length
    const incorrect = selected.size - matches
    earned = task.partial ? Math.round(points * Math.max(0, matches - incorrect) / correct.length)
      : matches === correct.length && incorrect === 0 ? points : 0
  } else if ((kind === 'ordering' || paired.has(kind)) && Array.isArray(answer)) {
    earned = answer.length === correct.length && correct.every((id, i) => answer[i] === id) ? points : 0
  } else if ((choice.has(kind) || kind === 'boolean') && typeof answer === 'string') {
    earned = answer === correct[0] ? points : 0
  }
  return { ...base, points: earned, state: 'graded' }
}

