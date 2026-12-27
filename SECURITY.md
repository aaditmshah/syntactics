# Security policy

## Reporting a vulnerability

Please don't open a public issue. Use GitHub's private vulnerability reporting: open the repository's **Security** tab and choose **Report a vulnerability**.

Only the latest release receives security fixes.

## What to expect from untrusted input

Parsing never evaluates its input and never uses the JavaScript stack for nesting. However, the cost of parsing depends on the grammar.

- **Unambiguous, left-recursive grammars** are safe to use on long inputs.
- **Ambiguous grammars** return every parse. The number of parses can grow exponentially with the length of the input, unless every ambiguous nonterminal uses `pack`.
- **Right-recursive grammars** can take quadratic time.
- **Cyclic grammars**, in which a nonterminal can derive itself, never terminate, unless they use `pack`.

Limit the length of untrusted input. For full control, call `next` yourself and stop whenever you want to.
