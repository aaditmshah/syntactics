import type { ParseOutcome } from "./driver";
import { outcomeOf, outcomeOfTrailing } from "./driver";
import type { Parser, ParseState } from "./parsers";
import { begin, next } from "./parsers";

interface Session<T, E, R> {
  /**
   * Replaces `deleteCount` tokens at `start` by the inserted tokens, like
   * `Array.prototype.splice`, and returns the new outcome. Only the tokens after
   * the last checkpoint before `start` are parsed again.
   */
  edit: (
    start: number,
    deleteCount: number,
    inserted: Iterable<T>
  ) => ParseOutcome<E, R>;
}

/**
 * Parses a sequence of tokens which changes over time, e.g. in a text editor. It
 * remembers the parse state after every `interval` tokens.
 */
const createSession = <T, E, R>(
  parser: Parser<T, E, R>,
  interval = 64
): Session<T, E, R> => {
  let tokens: T[] = [];
  // The state at index `i` is the state after `i * interval` tokens.
  const checkpoints: ParseState<T, E, R>[] = [begin(parser)];

  const run = (): ParseOutcome<E, R> => {
    let index = (checkpoints.length - 1) * interval;
    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion, unicorn/prefer-at -- never empty, and old browsers don't have `at`
    let state = checkpoints[checkpoints.length - 1]!;
    for (const token of tokens.slice(index)) {
      if (state.continuations === null)
        return outcomeOfTrailing(state, Math.max(index - 1, 0), index);
      state = next(state.continuations, token);
      index += 1;
      if (index % interval === 0) checkpoints.push(state);
    }
    return outcomeOf(state, Math.max(index - 1, 0), index);
  };

  return {
    edit: (start, deleteCount, inserted) => {
      const first = Math.min(Math.max(start, 0), tokens.length);
      tokens = [
        ...tokens.slice(0, first),
        ...inserted,
        ...tokens.slice(first + deleteCount)
      ];
      checkpoints.length = Math.min(
        checkpoints.length,
        Math.floor(first / interval) + 1
      );
      return run();
    }
  };
};

export type { Session };
export { createSession };
