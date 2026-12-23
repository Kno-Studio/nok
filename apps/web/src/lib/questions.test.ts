import { describe, expect, it } from "vitest";
import { answersAsMessage, typedAnswer } from "./questions";

const question = (id: string, question: string, secret = false) => ({
  id,
  header: "",
  question,
  options: [],
  multiple: false,
  secret,
});
const drink = question("a", "Tea or coffee?");
const temperature = question("b", "Hot or iced?");

describe("questions", () => {
  it("answer in a message, naming each question when there are several", () => {
    expect(answersAsMessage([drink], { a: ["Coffee"] })).toBe("Coffee");
    expect(answersAsMessage([drink, temperature], { a: ["Coffee"], b: ["Iced"] })).toBe(
      "Tea or coffee? Coffee\nHot or iced? Iced",
    );
  });

  it("take a typed reply as the answer only when it can be for one question", () => {
    expect(typedAnswer([drink], "Water")).toEqual({ a: ["Water"] });
    expect(typedAnswer([drink, temperature], "Water")).toBeNull();
    expect(typedAnswer([question("p", "Password?", true)], "x")).toBeNull();
  });
});
