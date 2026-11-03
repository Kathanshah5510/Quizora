import { describe, it, expect } from "vitest";
import { shuffle, buildRandomizedOrders } from "@/lib/exam/randomize";

const QUESTIONS = [
  { id: "q1", displayOrder: 1, optionIds: ["o1a", "o1b", "o1c"] },
  { id: "q2", displayOrder: 2, optionIds: ["o2a", "o2b"] },
  { id: "q3", displayOrder: 3, optionIds: ["o3a", "o3b", "o3c", "o3d"] },
];

describe("shuffle", () => {
  it("returns array of same length", () => {
    expect(shuffle([1, 2, 3, 4, 5])).toHaveLength(5);
  });

  it("contains all original elements", () => {
    const original = [1, 2, 3, 4, 5];
    const result = shuffle(original);
    expect(result.sort()).toEqual([...original].sort());
  });

  it("does not mutate the original array", () => {
    const original = [1, 2, 3];
    const copy = [...original];
    shuffle(original);
    expect(original).toEqual(copy);
  });

  it("handles empty array", () => {
    expect(shuffle([])).toEqual([]);
  });

  it("handles single element", () => {
    expect(shuffle([42])).toEqual([42]);
  });
});

describe("buildRandomizedOrders — no randomization", () => {
  it("preserves displayOrder for questions", () => {
    const { questionOrder } = buildRandomizedOrders(QUESTIONS, false, false);
    expect(questionOrder).toEqual(["q1", "q2", "q3"]);
  });

  it("preserves option order when randomizeOptions=false", () => {
    const { optionOrders } = buildRandomizedOrders(QUESTIONS, false, false);
    expect(optionOrders["q1"]).toEqual(["o1a", "o1b", "o1c"]);
    expect(optionOrders["q2"]).toEqual(["o2a", "o2b"]);
    expect(optionOrders["q3"]).toEqual(["o3a", "o3b", "o3c", "o3d"]);
  });

  it("includes all questions in optionOrders map", () => {
    const { optionOrders } = buildRandomizedOrders(QUESTIONS, false, false);
    expect(Object.keys(optionOrders)).toHaveLength(3);
  });
});

describe("buildRandomizedOrders — with randomization", () => {
  it("question IDs contain all original IDs when randomized", () => {
    const { questionOrder } = buildRandomizedOrders(QUESTIONS, true, false);
    expect(questionOrder.sort()).toEqual(["q1", "q2", "q3"]);
  });

  it("option IDs contain all original options when randomized", () => {
    const { optionOrders } = buildRandomizedOrders(QUESTIONS, false, true);
    expect(optionOrders["q1"].sort()).toEqual(["o1a", "o1b", "o1c"]);
    expect(optionOrders["q2"].sort()).toEqual(["o2a", "o2b"]);
  });

  it("question order length matches input", () => {
    const { questionOrder } = buildRandomizedOrders(QUESTIONS, true, true);
    expect(questionOrder).toHaveLength(3);
  });
});

describe("buildRandomizedOrders — question pooling (subset selection)", () => {
  const POOL_OF_18 = Array.from({ length: 18 }, (_, i) => ({
    id: `q${i + 1}`,
    displayOrder: i + 1,
    optionIds: [`opt-${i + 1}-a`, `opt-${i + 1}-b`],
  }));

  it("selects exactly 10 questions from an 18-question pool", () => {
    const { questionOrder, optionOrders } = buildRandomizedOrders(POOL_OF_18, false, false, 10);
    expect(questionOrder).toHaveLength(10);
    // Unique questions
    expect(new Set(questionOrder).size).toBe(10);
    // All 10 must be from the original pool
    const poolIds = new Set(POOL_OF_18.map((q) => q.id));
    for (const qId of questionOrder) {
      expect(poolIds.has(qId)).toBe(true);
    }
    // optionOrders only contains entries for selected questions
    expect(Object.keys(optionOrders)).toHaveLength(10);
  });

  it("preserves relative displayOrder when randomizeQuestions=false", () => {
    const { questionOrder } = buildRandomizedOrders(POOL_OF_18, false, false, 10);
    // Indices in POOL_OF_18 should be strictly increasing
    const indices = questionOrder.map((id) =>
      POOL_OF_18.findIndex((q) => q.id === id)
    );
    const sortedIndices = [...indices].sort((a, b) => a - b);
    expect(indices).toEqual(sortedIndices);
  });

  it("returns all questions if questionsPerAttempt is equal to pool size", () => {
    const { questionOrder } = buildRandomizedOrders(QUESTIONS, false, false, 3);
    expect(questionOrder).toHaveLength(3);
    expect(questionOrder).toEqual(["q1", "q2", "q3"]);
  });

  it("returns all questions if questionsPerAttempt is greater than pool size", () => {
    const { questionOrder } = buildRandomizedOrders(QUESTIONS, false, false, 10);
    expect(questionOrder).toHaveLength(3);
    expect(questionOrder).toEqual(["q1", "q2", "q3"]);
  });

  it("returns all questions if questionsPerAttempt is null or undefined or <= 0", () => {
    expect(buildRandomizedOrders(QUESTIONS, false, false, null).questionOrder).toHaveLength(3);
    expect(buildRandomizedOrders(QUESTIONS, false, false, undefined).questionOrder).toHaveLength(3);
    expect(buildRandomizedOrders(QUESTIONS, false, false, 0).questionOrder).toHaveLength(3);
  });
});

describe("buildRandomizedOrders — edge cases", () => {
  it("handles empty question list", () => {
    const { questionOrder, optionOrders } = buildRandomizedOrders([], false, false);
    expect(questionOrder).toEqual([]);
    expect(optionOrders).toEqual({});
  });

  it("handles questions with no options", () => {
    const noOpts = [{ id: "q1", displayOrder: 1, optionIds: [] }];
    const { optionOrders } = buildRandomizedOrders(noOpts, false, true);
    expect(optionOrders["q1"]).toEqual([]);
  });
});
