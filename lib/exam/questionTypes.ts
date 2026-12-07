export interface QuestionTypeInfo {
  /** Short name shown as a badge */
  label: string;
  /** Instruction shown next to the badge so students know how to answer */
  hint: string;
}

const TYPE_INFO: Record<string, QuestionTypeInfo> = {
  MCQ: { label: "Single choice", hint: "Select one answer" },
  MSQ: { label: "Multiple choice", hint: "Select all that apply" },
  TRUE_FALSE: { label: "True / False", hint: "Select one answer" },
  IMAGE_BASED: { label: "Image based", hint: "Select one answer" },
  SHORT_TEXT: { label: "Short answer", hint: "Type your answer" },
  NUMERICAL: { label: "Numerical", hint: "Enter a number" },
};

export function questionTypeInfo(type: string): QuestionTypeInfo {
  return TYPE_INFO[type] ?? { label: type, hint: "" };
}
