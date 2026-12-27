// Examples describe the work. Minutes are suggested focus blocks, never
// estimates of the full task duration or deadlines.
export const topics = {
  questions: {
    match: /\bquestions?\s*(?:and|&)\s*answers?\b|\bq\s*&\s*a\b/i,
    examples: ["Practice exam questions and answers", "Recall answers without notes and review gaps"],
    minutes: 25, step: "Cover the answers and outline each one from memory. Check your notes, mark missing points and retry the hardest questions.",
  },
  algorithms: {
    match: /\b(?:dsa|data structures? and algorithms?)\b/i,
    examples: ["Data structures and algorithms coding practice", "Solve a programming problem using trees, arrays or dynamic programming"],
    minutes: 25, step: "Solve one problem without notes, then check its time complexity.",
  },
  databases: {
    match: /\b(?:dbms|rdbms|sql)\b/i,
    examples: ["Database management systems and SQL", "Practice relational queries, joins and database normalization"],
    minutes: 20, step: "Write a LEFT JOIN for two small tables. Predict which rows survive, then check the result.",
  },
  intelligence: {
    match: /^(?:(?:study|review|revise) )?(?:ai|artificial intelligence)$/i,
    examples: ["Artificial intelligence concepts", "Study search algorithms and intelligent agents"],
    minutes: 15, step: "Trace BFS and DFS on the same small graph. Compare the visit order without looking at your notes.",
  },
  learning: {
    match: /^(?:(?:study|review|revise) )?(?:ml|machine learning)$/i,
    examples: ["Machine learning and model evaluation", "Practice training and testing a classifier"],
    minutes: 25, step: "Sketch a confusion matrix from memory. Calculate precision and recall, then explain why they differ.",
  },
  math: {
    match: /\b(?:linear algebra|calculus|discrete math)\b/i,
    examples: ["Linear algebra matrices and vectors", "Solve mathematics exercises in calculus or probability"],
    minutes: 25, step: "Work through one example on paper, then check the step you found hardest.",
  },
  study: {
    examples: ["Revise lecture notes for an exam", "Study a chapter and practice recall", "Prepare for a test or quiz"],
    minutes: 20, step: "Write down three things you remember, then check the gaps against your notes.",
  },
  coding: {
    examples: ["Implement a software feature", "Debug code and fix failing tests", "Develop a web application"],
    minutes: 25, step: "Define one testable outcome and get the smallest version working.",
  },
  writing: {
    examples: ["Draft a report or essay", "Prepare a presentation or write an article"],
    minutes: 25, step: "Outline the main points, then draft the first section.",
  },
  submission: {
    examples: ["Hand in a homework assignment", "Submit the final project report", "Send in an application before the deadline"],
    minutes: 15, step: "Check the requirements, then confirm what still needs to be submitted.",
  },
  admin: {
    examples: ["Reply to emails or messages", "Send a quick update", "Schedule a meeting or book an appointment"],
    minutes: 10, step: "Decide what response or confirmation you need and handle that first.",
  },
  organize: {
    examples: ["Tidy up the downloads folder", "Sort files, photos and bookmarks", "Organize my desk"],
    minutes: 10, step: "Choose one small batch and finish it before opening another.",
  },
};

export function topicFor(text) {
  return Object.keys(topics).find(key => topics[key].match?.test(text.trim()));
}

export function expand(text) {
  const topic = topicFor(text);
  return topic ? text + " · " + topics[topic].examples[0] : text;
}
