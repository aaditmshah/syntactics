// Chapter 9, warm-up. One small function in four forms. The engine goes through
// the same steps, from the second form to the last.
export const sum = (n) => (n === 0 ? 0 : n + sum(n - 1));

// 1. Continuations. Every call is a tail call.
export const sumK = (n, k) =>
  n === 0 ? k(0) : sumK(n - 1, (rest) => k(n + rest));

// 2. Records. `case` says which function it was, the rest is what it captured.
const applyK = (k, value) =>
  k.case === "done" ? value : applyK(k.next, k.n + value);

export const sumD = (n, k) =>
  n === 0 ? applyK(k, 0) : sumD(n - 1, { case: "add", n, next: k });

// 3. One loop. A tail call is an assignment to variables, and another turn.
export const sumLoop = (start) => {
  let n = start;
  let k = { case: "done" };
  while (n > 0) {
    k = { case: "add", n, next: k };
    n -= 1;
  }
  let value = 0;
  while (k.case !== "done") {
    value = k.n + value;
    k = k.next;
  }
  return value;
};
