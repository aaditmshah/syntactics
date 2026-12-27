import { EmbeddedActionsParser, Lexer, createToken } from "chevrotain";

import { numberRegex, stringRegex } from "./lexers.js";

const token = (name, pattern) => createToken({ name, pattern });

const Space = createToken({
  name: "Space",
  pattern: /[ \n\r\t]+/,
  group: Lexer.SKIPPED
});
const [LeftBrace, RightBrace, LeftSquare, RightSquare, Comma, Colon] = [
  ["LeftBrace", "{"],
  ["RightBrace", "}"],
  ["LeftSquare", "["],
  ["RightSquare", "]"],
  ["Comma", ","],
  ["Colon", ":"]
].map(([name, text]) => token(name, text));
const True = token("True", "true");
const False = token("False", "false");
const Null = token("Null", "null");
const String = token("String", stringRegex);
const Number_ = token("Number", numberRegex);
const jsonTokens = [
  Space,
  LeftBrace,
  RightBrace,
  LeftSquare,
  RightSquare,
  Comma,
  Colon,
  True,
  False,
  Null,
  String,
  Number_
];

class JSONParser extends EmbeddedActionsParser {
  constructor() {
    super(jsonTokens);
    this.RULE("value", () =>
      this.OR([
        { ALT: () => this.SUBRULE(this.object) },
        { ALT: () => this.SUBRULE(this.array) },
        {
          ALT: () => {
            const { image } = this.CONSUME(String);
            return this.ACTION(() => JSON.parse(image));
          }
        },
        { ALT: () => Number(this.CONSUME(Number_).image) },
        {
          ALT: () => {
            this.CONSUME(True);
            return true;
          }
        },
        {
          ALT: () => {
            this.CONSUME(False);
            return false;
          }
        },
        {
          ALT: () => {
            this.CONSUME(Null);
            return null;
          }
        }
      ])
    );
    this.RULE("array", () => {
      const values = [];
      this.CONSUME(LeftSquare);
      this.MANY_SEP({
        SEP: Comma,
        DEF: () => values.push(this.SUBRULE(this.value))
      });
      this.CONSUME(RightSquare);
      return values;
    });
    this.RULE("object", () => {
      const object = {};
      this.CONSUME(LeftBrace);
      this.MANY_SEP({
        SEP: Comma,
        DEF: () => {
          const { image } = this.CONSUME(String);
          this.CONSUME(Colon);
          const value = this.SUBRULE(this.value);
          this.ACTION(() => {
            object[JSON.parse(image)] = value;
          });
        }
      });
      this.CONSUME(RightBrace);
      return object;
    });
    this.performSelfAnalysis();
  }
}

const Integer = token("Integer", /[0-9]+/);
const Left = token("Left", "(");
const Right = token("Right", ")");
const Additive = createToken({ name: "Additive", pattern: /[-+]/ });
const Multiplicative = createToken({ name: "Multiplicative", pattern: /[*/]/ });
const arithmeticTokens = [Integer, Additive, Multiplicative, Left, Right];

class ArithmeticParser extends EmbeddedActionsParser {
  constructor() {
    super(arithmeticTokens);
    this.RULE("expression", () => {
      let result = this.SUBRULE(this.term);
      this.MANY(() => {
        const { image } = this.CONSUME(Additive);
        const right = this.SUBRULE2(this.term);
        result = image === "+" ? result + right : result - right;
      });
      return result;
    });
    this.RULE("term", () => {
      let result = this.SUBRULE(this.factor);
      this.MANY(() => {
        const { image } = this.CONSUME(Multiplicative);
        const right = this.SUBRULE2(this.factor);
        result = image === "*" ? result * right : result / right;
      });
      return result;
    });
    this.RULE("factor", () =>
      this.OR([
        { ALT: () => Number(this.CONSUME(Integer).image) },
        {
          ALT: () => {
            this.CONSUME(Left);
            const result = this.SUBRULE(this.expression);
            this.CONSUME(Right);
            return result;
          }
        }
      ])
    );
    this.performSelfAnalysis();
  }
}

const run = (tokens, parser, rule) => {
  const lexer = new Lexer(tokens, { positionTracking: "onlyOffset" });
  return (input) => {
    const { tokens: lexed, errors } = lexer.tokenize(input);
    parser.input = lexed;
    const result = parser[rule]();
    if (errors.length > 0 || parser.errors.length > 0)
      throw new Error("syntax error");
    return result;
  };
};

export default {
  json: run(jsonTokens, new JSONParser(), "value"),
  arithmetic: run(arithmeticTokens, new ArithmeticParser(), "expression")
};
