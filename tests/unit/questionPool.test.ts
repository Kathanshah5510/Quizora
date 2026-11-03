import { describe, it, expect } from "vitest";
import { buildRandomizedOrders } from "@/lib/exam/randomize";
import { gradeAttempt } from "@/lib/grading/gradeAttempt";
import type { ExamGradingSettings, QuestionData } from "@/lib/grading/gradeQuestion";

describe("Question Pool Feature — 10 random questions from 18 question pool", () => {
  // Simulate 18 questions in the pool, each worth 2 marks
  const POOL_OF_18 = Array.from({ length: 18 }, (_, i) => ({
    id: `q-${i + 1}`,
    displayOrder: i + 1,
    optionIds: [`opt-${i + 1}-A`, `opt-${i + 1}-B`, `opt-${i + 1}-C`, `opt-${i + 1}-D`],
  }));

  const SETTINGS: ExamGradingSettings = {
    msqGradingPolicy: "STRICT",
    numericalTolerance: null,
    textGradingMode: "EXACT",
  };

  it("selects exactly 10 questions from the 18 questions pool", () => {
    const { questionOrder, optionOrders } = buildRandomizedOrders(
      POOL_OF_18,
      false, // keep relative displayOrder
      false, // keep options in order
      10     // pool size per attempt
    );

    expect(questionOrder).toHaveLength(10);
    expect(new Set(questionOrder).size).toBe(10);
    // Option orders only mapped for the 10 selected questions
    expect(Object.keys(optionOrders)).toHaveLength(10);
    for (const qId of questionOrder) {
      expect(optionOrders[qId]).toBeDefined();
    }
  });

  it("gives two different students different random subsets over multiple runs", () => {
    // Over multiple attempts, students should not all get the exact same subset
    const attempts = Array.from({ length: 5 }, () =>
      buildRandomizedOrders(POOL_OF_18, false, false, 10).questionOrder
    );

    // Check that not all attempts are identical
    const allSame = attempts.every((att) =>
      att.every((val, idx) => val === attempts[0][idx])
    );
    expect(allSame).toBe(false);
  });

  it("calculates maxScore based only on the 10 assigned questions (not the entire 18)", () => {
    const { questionOrder } = buildRandomizedOrders(POOL_OF_18, false, false, 10);

    // Build question data for the 10 assigned questions (each 2 marks)
    const assignedQuestionInputs = questionOrder.map((qId) => {
      const questionData: QuestionData = {
        type: "MCQ",
        marks: 2,
        negativeMarks: 0,
        correctOptionIds: [`opt-${qId.replace("q-", "")}-A`],
        numericalAnswer: null,
        numericalTolerance: null,
        textAnswer: null,
      };
      return {
        questionId: qId,
        question: questionData,
        // Student answered first 7 correctly, 3 incorrect
        response: {
          selectedOptionIds: [`opt-${qId.replace("q-", "")}-A`],
          textAnswer: null,
          numericalAnswer: null,
        },
      };
    });

    const result = gradeAttempt(assignedQuestionInputs, SETTINGS);

    // Max score must be 10 * 2 = 20 (NOT 18 * 2 = 36)
    expect(result.maxScore).toBe(20);
    expect(result.totalScore).toBe(20);
    expect(result.gradingStatus).toBe("COMPLETE");
    expect(Object.keys(result.perQuestionMarks)).toHaveLength(10);
  });

  it("supports option randomization on the pooled subset", () => {
    const { questionOrder, optionOrders } = buildRandomizedOrders(
      POOL_OF_18,
      true, // shuffle questions
      true, // shuffle options
      10
    );

    expect(questionOrder).toHaveLength(10);
    expect(Object.keys(optionOrders)).toHaveLength(10);

    for (const qId of questionOrder) {
      const originalOptions = POOL_OF_18.find((q) => q.id === qId)!.optionIds;
      expect(optionOrders[qId].sort()).toEqual([...originalOptions].sort());
    }
  });
});
