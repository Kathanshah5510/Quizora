import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  extractQuestionsFromPDF,
  extractQuestionsFromText,
  QuestionExtractionError,
  QuestionExtractionNotConfiguredError,
} from "@/lib/ai/extractQuestions";

// All network access is mocked: these tests pin down the request shape and the
// fallback behaviour without calling (or paying for) the real API.

const QUESTIONS = [
  {
    type: "MCQ",
    text: "What is 2 + 2?",
    options: [
      { text: "3", isCorrect: false },
      { text: "4", isCorrect: true },
    ],
    marks: 1,
    negativeMarks: 0,
    numericalAnswer: null,
    numericalTolerance: null,
    textAnswer: null,
  },
];

function ok(text = JSON.stringify(QUESTIONS), finishReason = "STOP") {
  return new Response(
    JSON.stringify({ candidates: [{ finishReason, content: { parts: [{ text }] } }] }),
    { status: 200 }
  );
}
const fail = (status: number, body = "{}") => new Response(body, { status });

const fetchMock = vi.fn();
const urlOf = (call: unknown[]) => String(call[0]);
const bodyOf = (call: unknown[]) => JSON.parse(String((call[1] as RequestInit).body));

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  process.env.GEMINI_API_KEY = "test-key";
  process.env.GEMINI_MODEL = "primary-flash";
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.GEMINI_MODEL;
});

describe("request shape", () => {
  it("asks for JSON, a large output budget, and no thinking on Flash models", async () => {
    fetchMock.mockResolvedValueOnce(ok());
    await extractQuestionsFromPDF("AAAA");
    const cfg = bodyOf(fetchMock.mock.calls[0]).generationConfig;
    expect(cfg.responseMimeType).toBe("application/json");
    expect(cfg.maxOutputTokens).toBe(65536);
    expect(cfg.thinkingConfig).toEqual({ thinkingBudget: 0 });
  });

  it("sends the API key in a header, never in the URL", async () => {
    fetchMock.mockResolvedValueOnce(ok());
    await extractQuestionsFromText("q,a");
    const call = fetchMock.mock.calls[0];
    expect(urlOf(call)).not.toContain("test-key");
    expect((call[1] as RequestInit).headers).toMatchObject({ "x-goog-api-key": "test-key" });
  });

  it("does not set a thinking override on non-Flash models", async () => {
    process.env.GEMINI_MODEL = "some-pro-model";
    fetchMock.mockResolvedValueOnce(ok());
    await extractQuestionsFromPDF("AAAA");
    expect(bodyOf(fetchMock.mock.calls[0]).generationConfig.thinkingConfig).toBeUndefined();
  });
});

describe("result handling", () => {
  it("parses and normalises questions", async () => {
    fetchMock.mockResolvedValueOnce(ok());
    const { questions } = await extractQuestionsFromPDF("AAAA");
    expect(questions).toHaveLength(1);
    expect(questions[0].options.find((o) => o.isCorrect)?.text).toBe("4");
  });

  it("recovers a JSON array wrapped in stray text", async () => {
    fetchMock.mockResolvedValueOnce(ok("Here you go:\n" + JSON.stringify(QUESTIONS)));
    const { questions } = await extractQuestionsFromPDF("AAAA");
    expect(questions).toHaveLength(1);
  });

  it("reports truncated output instead of a confusing parse error", async () => {
    fetchMock.mockResolvedValueOnce(ok('[{"type":"MCQ"', "MAX_TOKENS"));
    await expect(extractQuestionsFromPDF("AAAA")).rejects.toThrow(/more questions than can be processed/);
  });

  it("throws NotConfigured without an API key", async () => {
    delete process.env.GEMINI_API_KEY;
    await expect(extractQuestionsFromPDF("AAAA")).rejects.toBeInstanceOf(QuestionExtractionNotConfiguredError);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("model fallback", () => {
  it("falls through to the next model when the first is overloaded (503)", async () => {
    fetchMock.mockResolvedValueOnce(fail(503)).mockResolvedValueOnce(ok());
    const { questions } = await extractQuestionsFromPDF("AAAA");
    expect(questions).toHaveLength(1);
    expect(urlOf(fetchMock.mock.calls[0])).toContain("primary-flash");
    expect(urlOf(fetchMock.mock.calls[1])).toContain("gemini-3.5-flash");
  });

  it("falls through when the model has been retired (404)", async () => {
    fetchMock.mockResolvedValueOnce(fail(404)).mockResolvedValueOnce(ok());
    await extractQuestionsFromPDF("AAAA");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("falls through when a request times out", async () => {
    fetchMock.mockRejectedValueOnce(new DOMException("timed out", "TimeoutError")).mockResolvedValueOnce(ok());
    await extractQuestionsFromPDF("AAAA");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not try other models for a real error such as a bad key (401)", async () => {
    fetchMock.mockResolvedValueOnce(fail(401, '{"error":"bad key"}'));
    await expect(extractQuestionsFromPDF("AAAA")).rejects.toThrow(/401/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("gives a friendly message when every model is overloaded", async () => {
    fetchMock.mockResolvedValue(fail(503));
    const err = await extractQuestionsFromPDF("AAAA").catch((e) => e);
    expect(err).toBeInstanceOf(QuestionExtractionError);
    expect(err.message).toMatch(/busy right now/);
    expect(fetchMock).toHaveBeenCalledTimes(3); // primary + two fallbacks
  });

  it("retries a model without the thinking override if it rejects it (400)", async () => {
    fetchMock.mockResolvedValueOnce(fail(400)).mockResolvedValueOnce(ok());
    await extractQuestionsFromPDF("AAAA");
    expect(bodyOf(fetchMock.mock.calls[0]).generationConfig.thinkingConfig).toBeDefined();
    expect(bodyOf(fetchMock.mock.calls[1]).generationConfig.thinkingConfig).toBeUndefined();
    expect(urlOf(fetchMock.mock.calls[1])).toContain("primary-flash");
  });

  it("does not list the same model twice when the primary is also a fallback", async () => {
    process.env.GEMINI_MODEL = "gemini-3.5-flash";
    fetchMock.mockResolvedValue(fail(503));
    await extractQuestionsFromPDF("AAAA").catch(() => undefined);
    expect(fetchMock).toHaveBeenCalledTimes(2); // 3.5-flash + flash-latest
  });
});
