/**
 * Pure Fisher-Yates shuffle for question and option order randomization.
 * Deterministic relative to the input array — caller must decide whether to shuffle.
 */
export function shuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    // crypto.getRandomValues is available in Node 18+ / browser
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export interface QuestionOrderInput {
  id: string;
  displayOrder: number;
  optionIds: string[];
}

export interface RandomizedOrders {
  /** Ordered list of question IDs for this attempt */
  questionOrder: string[];
  /** Map of questionId → ordered option IDs */
  optionOrders: Record<string, string[]>;
}

export function buildRandomizedOrders(
  questions: QuestionOrderInput[],
  randomizeQuestions: boolean,
  randomizeOptions: boolean,
  questionsPerAttempt?: number | null
): RandomizedOrders {
  const sorted = [...questions].sort((a, b) => a.displayOrder - b.displayOrder);

  let selectedQuestions: QuestionOrderInput[];
  if (
    questionsPerAttempt &&
    questionsPerAttempt > 0 &&
    questionsPerAttempt < sorted.length
  ) {
    // Pick a random subset of `questionsPerAttempt` questions from the pool
    const poolShuffled = shuffle(sorted);
    const subset = poolShuffled.slice(0, questionsPerAttempt);
    selectedQuestions = randomizeQuestions
      ? subset
      : [...subset].sort((a, b) => a.displayOrder - b.displayOrder);
  } else {
    selectedQuestions = randomizeQuestions ? shuffle(sorted) : sorted;
  }

  const questionOrder = selectedQuestions.map((q) => q.id);

  const optionOrders: Record<string, string[]> = {};
  for (const q of selectedQuestions) {
    optionOrders[q.id] = randomizeOptions ? shuffle(q.optionIds) : q.optionIds;
  }

  return { questionOrder, optionOrders };
}
