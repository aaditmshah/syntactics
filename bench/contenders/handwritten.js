// The floors. JSON.parse is native code. The arithmetic floor is a handwritten
// recursive descent parser, because there's no native one.
const arithmetic = (input) => {
  let index = 0;
  const factor = () => {
    if (input[index] === "(") {
      index += 1;
      const result = expression();
      if (input[index] !== ")") throw new Error("syntax error");
      index += 1;
      return result;
    }
    const start = index;
    let result = 0;
    for (;;) {
      const digit = input.charCodeAt(index) - 48;
      if (!(digit >= 0 && digit <= 9)) break;
      result = result * 10 + digit;
      index += 1;
    }
    if (index === start) throw new Error("syntax error");
    return result;
  };
  const term = () => {
    let result = factor();
    for (;;) {
      const operator = input[index];
      if (operator !== "*" && operator !== "/") return result;
      index += 1;
      const right = factor();
      result = operator === "*" ? result * right : result / right;
    }
  };
  const expression = () => {
    let result = term();
    for (;;) {
      const operator = input[index];
      if (operator !== "+" && operator !== "-") return result;
      index += 1;
      const right = term();
      result = operator === "+" ? result + right : result - right;
    }
  };
  const result = expression();
  if (index < input.length) throw new Error("syntax error");
  return result;
};

export default { json: JSON.parse, arithmetic };
