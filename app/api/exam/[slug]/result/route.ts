import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { mediaUrl } from "@/lib/utils/mediaUrl";
import { buildResultSummary, isResultVisibleToStudent } from "@/lib/results/resultDomain";
import type { PerQuestionMark } from "@/lib/results/resultDomain";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const { searchParams } = new URL(req.url);
  const attemptId = searchParams.get("attemptId");
  const sessionToken = req.headers.get("x-session-token");

  if (!attemptId || !sessionToken) {
    return NextResponse.json(
      { error: "attemptId and X-Session-Token header are required" },
      { status: 400 }
    );
  }

  // Verify session — same pattern as all other exam routes
  const attempt = await db.examAttempt.findFirst({
    where: { id: attemptId, sessionToken, exam: { slug } },
    select: {
      id: true,
      status: true,
      studentId: true,
      studentName: true,
      startedAt: true,
      submittedAt: true,
      submissionId: true,
      examId: true,
      randomizedQuestionOrder: true,
      exam: {
        select: {
          title: true,
          resultRelease: true,
          availabilityEnd: true,
        },
      },
      result: {
        select: {
          totalScore: true,
          maxScore: true,
          gradingStatus: true,
          isReleased: true,
          releasedAt: true,
          perQuestionMarks: true,
        },
      },
      responses: {
        select: {
          questionId: true,
          selectedOptionIds: true,
          textAnswer: true,
          numericalAnswer: true,
        },
      },
    },
  });

  if (!attempt) {
    return NextResponse.json({ error: "Attempt not found or invalid session" }, { status: 404 });
  }

  if (attempt.status === "IN_PROGRESS" || attempt.status === "ABANDONED") {
    return NextResponse.json(
      { error: "Results are available only after the exam is submitted" },
      { status: 400 }
    );
  }

  if (!attempt.result) {
    return NextResponse.json({ visible: false, reason: "GRADING_PENDING" });
  }

  const summary = buildResultSummary(attempt.result);
  const visible = isResultVisibleToStudent(
    attempt.exam.resultRelease as "AUTO" | "MANUAL",
    summary.gradingStatus,
    attempt.result.isReleased
  );

  if (!visible) {
    return NextResponse.json({
      visible: false,
      reason:
        attempt.exam.resultRelease === "AUTO"
          ? "GRADING_INCOMPLETE"
          : "NOT_RELEASED",
    });
  }

  // For AUTO mode: show correct answers only after the availability window has ended.
  // For MANUAL mode: answers are shown whenever the result is released (isReleased=true).
  const availabilityEnd = attempt.exam.availabilityEnd;
  const showAnswers =
    attempt.exam.resultRelease === "MANUAL"
      ? attempt.result.isReleased
      : !availabilityEnd || new Date() > availabilityEnd;

  const assignedIds = Array.isArray(attempt.randomizedQuestionOrder)
    ? (attempt.randomizedQuestionOrder as string[])
    : null;

  // Build per-question breakdown with correct answers (only sent when showAnswers is true)
  const rawQuestions = await db.question.findMany({
    where: {
      examId: attempt.examId,
      ...(assignedIds && assignedIds.length > 0 ? { id: { in: assignedIds } } : {}),
    },
    orderBy: { displayOrder: "asc" },
    select: {
      id: true,
      type: true,
      text: true,
      marks: true,
      negativeMarks: true,
      numericalAnswer: true,
      numericalTolerance: true,
      textAnswer: true,
      displayOrder: true,
      mediaAsset: { select: { id: true } },
      options: {
        orderBy: { displayOrder: "asc" },
        select: { id: true, text: true, isCorrect: true },
      },
    },
  });

  const questions = assignedIds && assignedIds.length > 0
    ? assignedIds
        .map((id) => rawQuestions.find((q) => q.id === id))
        .filter((q): q is (typeof rawQuestions)[number] => q !== undefined)
    : rawQuestions;

  const responseMap = new Map(attempt.responses.map((r) => [r.questionId, r]));
  const perQ = (attempt.result.perQuestionMarks ?? {}) as unknown as Record<string, PerQuestionMark>;

  const questionBreakdown = questions.map((q) => {
    const resp = responseMap.get(q.id) ?? null;
    const grade = perQ[q.id] ?? null;

    return {
      questionId: q.id,
      type: q.type,
      text: q.text,
      displayOrder: q.displayOrder,
      marks: Number(q.marks),
      mediaUrl: q.mediaAsset ? mediaUrl(q.mediaAsset.id) : null,
      // Student's response
      selectedOptionIds: resp
        ? (Array.isArray(resp.selectedOptionIds)
            ? (resp.selectedOptionIds as string[])
            : null)
        : null,
      textAnswer: resp?.textAnswer ?? null,
      numericalAnswer: resp?.numericalAnswer != null ? Number(resp.numericalAnswer) : null,
      // Correct answer — only sent when answers are revealed
      correctOptionIds: showAnswers ? q.options.filter((o) => o.isCorrect).map((o) => o.id) : [],
      correctNumericalAnswer: showAnswers && q.numericalAnswer != null ? Number(q.numericalAnswer) : null,
      correctNumericalTolerance: showAnswers && q.numericalTolerance != null ? Number(q.numericalTolerance) : null,
      expectedTextAnswer: showAnswers ? q.textAnswer : null,
      // Options list — isCorrect only sent when answers are revealed
      options: q.options.map((o) => ({
        id: o.id,
        text: o.text,
        isCorrect: showAnswers ? o.isCorrect : false,
      })),
      // Per-question grade
      earned: grade?.earned ?? null,
      maxForQuestion: grade?.max ?? Number(q.marks),
      isCorrect: grade?.isCorrect ?? null,
      gradingStatus: grade?.status ?? "pending",
    };
  });

  return NextResponse.json({
    visible: true,
    examTitle: attempt.exam.title,
    studentName: attempt.studentName,
    studentId: attempt.studentId,
    submissionId: attempt.submissionId,
    startedAt: attempt.startedAt.toISOString(),
    submittedAt: attempt.submittedAt?.toISOString() ?? null,
    totalScore: summary.totalScore,
    maxScore: summary.maxScore,
    percentage: summary.percentage,
    gradingStatus: summary.gradingStatus,
    showAnswers,
    availabilityEnd: availabilityEnd?.toISOString() ?? null,
    questions: questionBreakdown,
  });
}
