import type { ParseFailure, ParseOutcome } from "./driver";
import { outcomeOf, outcomeOfTrailing, widthIn } from "./driver";
import type { Parser } from "./parsers";
import { begin, next } from "./parsers";

interface Recovered<E, R> {
  /** The outcome of parsing the tokens which weren't skipped. */
  outcome: ParseOutcome<E, R>;
  /** Why each token was skipped. The indices count every token of the input. */
  skipped: ParseFailure<E>[];
}

/**
 * Parses the tokens, skipping every token which can't continue any parse. At
 * most `limit` tokens are skipped. This works because parse states are
 * persistent, i.e. the state before a rejected token can still be continued.
 */
const parseTolerantly = <T, E, R>(
  parser: Parser<T, E, R>,
  tokens: Iterable<T>,
  limit = Number.POSITIVE_INFINITY
): Recovered<E, R> => {
  const skipped: ParseFailure<E>[] = [];
  const width = widthIn(tokens);
  let state = begin(parser);
  // The last token which wasn't skipped starts here.
  let previous = 0;
  let index = 0;

  for (const token of tokens) {
    const start = index;
    index += width(token);
    const { continuations } = state;
    const following =
      continuations === null ? null : next(continuations, token);

    if (
      following !== null &&
      (following.result.success || following.continuations !== null)
    ) {
      state = following;
      previous = start;
      continue;
    }

    const failure =
      following === null
        ? outcomeOfTrailing(state, previous, start)
        : outcomeOf(following, start, index);
    if (failure.success || skipped.length >= limit)
      return { outcome: failure, skipped };
    skipped.push(failure);
  }

  return { outcome: outcomeOf(state, previous, index), skipped };
};

export type { Recovered };
export { parseTolerantly };
