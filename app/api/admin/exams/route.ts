import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { CreateExamSchema } from "@/lib/validation/exam";
import { generateExamSlug } from "@/lib/utils";
import { datetimeLocalToUtc } from "@/lib/datetime";
import { canAccessCourse } from "@/lib/courseAccess";

export async function GET() {
  const user = await requireAdmin();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const exams = await db.exam.findMany({
    where: {
      isDeleted: false,
      ...(user.role !== "SUPER_ADMIN" && {
        course: { OR: [{ createdById: user.id }, { teachers: { some: { userId: user.id } } }] },
      }),
    },
    orderBy: { createdAt: "desc" },
    include: {
      course: { select: { id: true, name: true, code: true } },
      _count: { select: { questions: true, attempts: true } },
    },
  });

  return NextResponse.json({ exams });
}

export async function POST(req: NextRequest) {
  const user = await requireAdmin();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });

  const parsed = CreateExamSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.errors[0].message }, { status: 400 });
  }

  const course = await db.course.findUnique({
    where: { id: parsed.data.courseId },
    select: { id: true, roster: { select: { studentId: true, name: true, email: true } } },
  });
  if (!course) return NextResponse.json({ error: "Course not found" }, { status: 404 });
  if (!(await canAccessCourse(user, course.id))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const slug = generateExamSlug(parsed.data.title);

  const exam = await db.exam.create({
    data: {
      courseId: parsed.data.courseId,
      title: parsed.data.title,
      description: parsed.data.description ?? null,
      instructorName: parsed.data.instructorName,
      taNames: parsed.data.taNames ?? [],
      slug,
      durationMinutes: parsed.data.durationMinutes,
      timerMode: parsed.data.timerMode,
      perQuestionSeconds: parsed.data.perQuestionSeconds ?? null,
      attemptsAllowed: parsed.data.attemptsAllowed,
      questionsPerAttempt: parsed.data.questionsPerAttempt ?? null,
      randomizeQuestions: parsed.data.randomizeQuestions,
      randomizeOptions: parsed.data.randomizeOptions,
      allowBacktracking: parsed.data.allowBacktracking,
      allowExternalStudents: parsed.data.allowExternalStudents,
      continueAfterAvailability: parsed.data.continueAfterAvailability,
      fullScreenRequired: parsed.data.fullScreenRequired,
      defaultMarks: parsed.data.defaultMarks,
      defaultNegativeMarks: parsed.data.defaultNegativeMarks,
      msqGradingPolicy: parsed.data.msqGradingPolicy,
      numericalTolerance: parsed.data.numericalTolerance ?? null,
      textGradingMode: parsed.data.textGradingMode,
      resultRelease: parsed.data.resultRelease,
      availabilityStart: datetimeLocalToUtc(parsed.data.availabilityStart),
      availabilityEnd: datetimeLocalToUtc(parsed.data.availabilityEnd),
      createdById: user.id,
    },
  });

  if (course.roster.length > 0) {
    await db.studentRoster.createMany({
      data: course.roster.map((s) => ({
        examId: exam.id,
        studentId: s.studentId,
        name: s.name,
        email: s.email,
      })),
    });
  }

  return NextResponse.json({ exam }, { status: 201 });
}
