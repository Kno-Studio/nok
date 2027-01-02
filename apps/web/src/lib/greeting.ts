const USUAL = "What should we work on?";
const MORNING = ["Good morning. What’s first?", USUAL, "Fresh start. What’s first?"];
const AFTERNOON = [USUAL, "What’s next?", "Where were we?"];
const EVENING = ["Good evening. What’s next?", USUAL, "One more thing?"];
const NIGHT = ["Still up? What’s left?", "Late one. What are we fixing?"];
const FRIDAY = ["It’s Friday. Ship something small?"];

/** What the start screen asks. It follows the clock, and changes from day to day. */
export function greeting(now: Date): string {
  const hour = now.getHours();
  const lines =
    hour < 5 || hour >= 23
      ? NIGHT
      : hour < 12
        ? MORNING
        : now.getDay() === 5 && hour >= 15
          ? FRIDAY
          : hour < 18
            ? AFTERNOON
            : EVENING;
  return lines[now.getDate() % lines.length] ?? USUAL;
}
