import { describe, it, expect } from "vitest";
import { isTimeLow, describeTimeLeft, stepTimeWarning, WARNING_FRACTION } from "@/lib/exam/timerWarning";

describe("isTimeLow — last fifth of the time", () => {
  it("uses exactly one fifth", () => {
    expect(WARNING_FRACTION).toBe(1 / 5);
  });

  it("20 minute exam: warns from 4:00 remaining", () => {
    const total = 20 * 60;
    expect(isTimeLow(5 * 60, total)).toBe(false);
    expect(isTimeLow(241, total)).toBe(false);
    expect(isTimeLow(240, total)).toBe(true);
    expect(isTimeLow(60, total)).toBe(true);
  });

  it("scales with the exam: 60 minutes warns at 12:00, 10 minutes at 2:00", () => {
    expect(isTimeLow(12 * 60, 60 * 60)).toBe(true);
    expect(isTimeLow(12 * 60 + 1, 60 * 60)).toBe(false);
    expect(isTimeLow(2 * 60, 10 * 60)).toBe(true);
    expect(isTimeLow(2 * 60 + 1, 10 * 60)).toBe(false);
  });

  it("per-question mode: 30 second limit warns at 6 seconds", () => {
    expect(isTimeLow(7, 30)).toBe(false);
    expect(isTimeLow(6, 30)).toBe(true);
    expect(isTimeLow(1, 30)).toBe(true);
  });

  it("is off when time has run out or the total is unknown", () => {
    expect(isTimeLow(0, 1200)).toBe(false);
    expect(isTimeLow(-5, 1200)).toBe(false);
    expect(isTimeLow(100, 0)).toBe(false);
    expect(isTimeLow(100, NaN)).toBe(false);
  });
});

describe("describeTimeLeft", () => {
  it("rounds to whole minutes with correct plurals", () => {
    expect(describeTimeLeft(240)).toBe("4 minutes");
    expect(describeTimeLeft(120)).toBe("2 minutes");
    expect(describeTimeLeft(60)).toBe("1 minute");
    expect(describeTimeLeft(215)).toBe("4 minutes");
    expect(describeTimeLeft(150)).toBe("3 minutes");
  });

  it("switches to seconds under a minute", () => {
    expect(describeTimeLeft(59)).toBe("59 seconds");
    expect(describeTimeLeft(45)).toBe("45 seconds");
    expect(describeTimeLeft(1)).toBe("1 second");
  });

  it("never says zero", () => {
    expect(describeTimeLeft(0.2)).toBe("1 second");
  });
});

describe("stepTimeWarning — show once per low period", () => {
  it("shows the banner when the last fifth begins", () => {
    const step = stepTimeWarning(false, true, 240);
    expect(step).toEqual({ raised: true, action: "show", message: "4 minutes" });
  });

  it("does nothing while time is plentiful", () => {
    expect(stepTimeWarning(false, false, 900)).toEqual({ raised: false, action: "none", message: null });
  });

  it("does not show it again while still low (so a dismissed banner stays dismissed)", () => {
    expect(stepTimeWarning(true, true, 200)).toEqual({ raised: true, action: "none", message: null });
  });

  it("clears the banner if time goes back up, e.g. an admin extension", () => {
    expect(stepTimeWarning(true, false, 700)).toEqual({ raised: false, action: "hide", message: null });
  });

  it("can warn again if the student later runs low a second time", () => {
    let raised = false;
    let step = stepTimeWarning(raised, true, 240);
    expect(step.action).toBe("show");
    raised = step.raised;

    step = stepTimeWarning(raised, false, 700); // time extended
    expect(step.action).toBe("hide");
    raised = step.raised;

    step = stepTimeWarning(raised, true, 230); // low again
    expect(step.action).toBe("show");
    expect(step.message).toBe("4 minutes");
  });

  it("walks a whole exam: nothing, one warning, then silence until the end", () => {
    const total = 20 * 60;
    let raised = false;
    const shown: number[] = [];
    for (let remaining = total; remaining > 0; remaining--) {
      const step = stepTimeWarning(raised, isTimeLow(remaining, total), remaining);
      raised = step.raised;
      if (step.action === "show") shown.push(remaining);
    }
    // Evaluated every second here; the page only evaluates when the low state flips.
    expect(shown).toEqual([240]);
  });
});
