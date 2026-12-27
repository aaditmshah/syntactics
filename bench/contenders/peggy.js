import peggy from "peggy";

const json = peggy.generate(String.raw`
document = _ @value
value = @(object / array / string / number / keyword) _
keyword = "true" { return true; } / "false" { return false; }
  / "null" { return null; }
array = "[" _ @value|.., "," _| "]"
object = "{" _ pairs:pair|.., "," _| "}" { return Object.fromEntries(pairs); }
pair = @string _ ":" _ @value
string = text:$('"' ([^"\\\x00-\x1F] / "\\" escape)* '"')
  { return JSON.parse(text); }
escape = ["\\/bfnrt] / "u" hex hex hex hex
hex = [0-9A-Fa-f]
number = text:$("-"? ("0" / [1-9] [0-9]*) ("." [0-9]+)? ([Ee] [-+]? [0-9]+)?)
  { return Number(text); }
_ = [ \n\r\t]*
`);

const arithmetic = peggy.generate(`
{{
  const chain = (first, rest) => rest.reduce(
    (a, [f, b]) => f === "+" ? a + b : f === "-" ? a - b
      : f === "*" ? a * b : a / b, first);
}}
expression = first:term rest:([-+] term)* { return chain(first, rest); }
term = first:factor rest:([*/] factor)* { return chain(first, rest); }
factor = text:$[0-9]+ { return Number(text); } / "(" @expression ")"
`);

export default {
  json: (input) => json.parse(input),
  arithmetic: (input) => arithmetic.parse(input)
};
