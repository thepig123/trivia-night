import { playableQuestions, type QuestionBank, type BankQuestion } from "./bank.js";
import type { Question } from "./types.js";

/** Sample a detached copy; neither pack membership nor used status is written back. */
export function practiceQuestions(bank: QuestionBank, perCategory: 1 | 2): Question[] {
  const groups = new Map<string, BankQuestion[]>();
  for (const q of playableQuestions(bank) as BankQuestion[]) {
    const group=groups.get(q.category) ?? [];group.push(q);groups.set(q.category,group);
  }
  return [...groups].sort(([a], [b]) => a.localeCompare(b, "nb")).flatMap(([, questions]) => {
    for (let i = questions.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [questions[i], questions[j]] = [questions[j], questions[i]];
    }
    // With two questions, prefer a different format to exercise more of the UI.
    const second = questions.findIndex((q, i) => i > 0 && q.format !== questions[0].format);
    if (perCategory === 2 && second > 1) [questions[1], questions[second]] = [questions[second], questions[1]];
    return questions.slice(0, perCategory);
  });
}
