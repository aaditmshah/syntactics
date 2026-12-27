# Security policy

## Reporting a vulnerability

Please don't open a public issue. Use GitHub's private vulnerability reporting: open the repository's **Security** tab and choose **Report a vulnerability**.

Only the latest release receives security fixes.

## What to expect from untrusted input

Parsing never evaluates its input and never uses the JavaScript stack for nesting. However, the cost of parsing depends on the grammar.

- **Left-recursive lists and operators** take linear time, e.g. `fold` and `operators`.
- **`many`, `some`, `separatedBy` and `separatedBy1`** copy the array after every item. Hence, they take quadratic time. Use `fold` for long lists.
- **Other unambiguous grammars** can take quadratic time, e.g. right-recursive grammars and palindromes.
- **Ambiguous grammars** return every parse. The number of parses can grow exponentially with the length of the input, unless every ambiguous nonterminal uses `pack`.
- **Cyclic grammars**, in which a nonterminal can derive itself, never terminate, unless every cycle goes through a `pack`. In particular, don't repeat a parser which accepts nothing, e.g. `many(optional(parser))`.
- **`tokenize`** can take quadratic time if a rule reads far ahead and then fails.

Limit the length of untrusted input. You can also call `next` yourself and stop between two tokens. However, that can't interrupt a single step, which can itself take exponential time or never terminate if the grammar is ambiguous or cyclic. For untrusted grammars, use a separate process with limits on its time and memory.
