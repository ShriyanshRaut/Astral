import { expand, topics } from "./topics.js";

const examples = Object.entries(topics).flatMap(([topic, profile]) =>
  profile.examples.map(text => ({ topic, text })));

function similarity(a, b) {
  let score = 0;
  for (let i = 0; i < a.length; i++) score += a[i] * b[i];
  return score;
}

export async function createMatcher(encode) {
  const anchors = await encode(examples.map(example => example.text));
  // Cache only the last view so changing a focus doesn't re-encode the day.
  let previous = new Map();
  return async (items, goal) => {
    const texts = items.map(item => expand(item.title) + (item.tags ? " · " + item.tags : ""));
    const focus = goal ? expand(goal) : "";
    const unique = new Set(texts);
    if (focus) unique.add(focus);
    const missing = [...unique].filter(text => !previous.has(text));
    const vectors = await encode(missing);
    missing.forEach((text, i) => previous.set(text, vectors[i]));
    previous = new Map([...unique].map(text => [text, previous.get(text)]));
    return texts.map(text => {
      const vector = previous.get(text);
      let score = 0, topic = null;
      anchors.forEach((anchor, i) => {
        const value = similarity(anchor, vector);
        if (value > score) {
          score = value;
          topic = examples[i].topic;
        }
      });
      return { topic: score >= 0.48 ? topic : null, score,
        relevance: focus ? similarity(previous.get(focus), vector) : 0 };
    });
  };
}
