// eslint-disable-next-line max-classes-per-file -- abstract data types
declare interface Cons<out A> {
  head: A;
  tail: List<A>;
}

declare type List<A> = Cons<A> | null;

declare type ParserResult<E, R> =
  | { success: false; errors: List<E> }
  | { success: true; values: Cons<R> };

declare type Codensity<out A> = <R>(morphism: (a: A) => R) => R;

declare abstract class Continuation<in out T, in out E, in out R, in A> {
  private readonly continuation: (
    value: A,
    state: ParseState<T, E, R>
  ) => Codensity<ParseState<T, E, R>>;
}

declare interface ParseState<in out T, in out E, in out R> {
  result: ParserResult<E, R>;
  continuations: List<Continuation<T, E, R, T>>;
}

declare abstract class Parser<in out T, in out E, out A> {
  private readonly parser: <R>(
    continuation: Continuation<T, E, R, A>,
    state: ParseState<T, E, R>
  ) => Codensity<ParseState<T, E, R>>;
}

declare type Parsers<in out T, in out E, out A> = {
  [K in keyof A]: Parser<T, E, A[K]>;
};

declare type Combinators<in out T, in out E, in out A> = {
  [K in keyof A]: (parsers: Parsers<T, E, A>) => Parser<T, E, A[K]>;
};

declare const pure: <T, E, A>(value: A) => Parser<T, E, A>;

declare const bind: <T, E, A, B>(
  parser: Parser<T, E, A>,
  arrow: (value: A) => Parser<T, E, B>
) => Parser<T, E, B>;

// The overloads infer every type from the parsers. The last one, which is for any
// number of parsers, can only infer the token and the error from the context.
declare interface MapFunction {
  <T, E, A1, B>(morphism: (a1: A1) => B, p1: Parser<T, E, A1>): Parser<T, E, B>;
  <T, E, A1, A2, B>(
    morphism: (a1: A1, a2: A2) => B,
    p1: Parser<T, E, A1>,
    p2: Parser<T, E, A2>
  ): Parser<T, E, B>;
  <T, E, A1, A2, A3, B>(
    morphism: (a1: A1, a2: A2, a3: A3) => B,
    p1: Parser<T, E, A1>,
    p2: Parser<T, E, A2>,
    p3: Parser<T, E, A3>
  ): Parser<T, E, B>;
  <T, E, A1, A2, A3, A4, B>(
    morphism: (a1: A1, a2: A2, a3: A3, a4: A4) => B,
    p1: Parser<T, E, A1>,
    p2: Parser<T, E, A2>,
    p3: Parser<T, E, A3>,
    p4: Parser<T, E, A4>
  ): Parser<T, E, B>;
  <T, E, A1, A2, A3, A4, A5, B>(
    morphism: (a1: A1, a2: A2, a3: A3, a4: A4, a5: A5) => B,
    p1: Parser<T, E, A1>,
    p2: Parser<T, E, A2>,
    p3: Parser<T, E, A3>,
    p4: Parser<T, E, A4>,
    p5: Parser<T, E, A5>
  ): Parser<T, E, B>;
  <T, E, A1, A2, A3, A4, A5, A6, B>(
    morphism: (a1: A1, a2: A2, a3: A3, a4: A4, a5: A5, a6: A6) => B,
    p1: Parser<T, E, A1>,
    p2: Parser<T, E, A2>,
    p3: Parser<T, E, A3>,
    p4: Parser<T, E, A4>,
    p5: Parser<T, E, A5>,
    p6: Parser<T, E, A6>
  ): Parser<T, E, B>;
  <T, E, A1, A2, A3, A4, A5, A6, A7, B>(
    morphism: (a1: A1, a2: A2, a3: A3, a4: A4, a5: A5, a6: A6, a7: A7) => B,
    p1: Parser<T, E, A1>,
    p2: Parser<T, E, A2>,
    p3: Parser<T, E, A3>,
    p4: Parser<T, E, A4>,
    p5: Parser<T, E, A5>,
    p6: Parser<T, E, A6>,
    p7: Parser<T, E, A7>
  ): Parser<T, E, B>;
  <T, E, A1, A2, A3, A4, A5, A6, A7, A8, B>(
    morphism: (
      a1: A1,
      a2: A2,
      a3: A3,
      a4: A4,
      a5: A5,
      a6: A6,
      a7: A7,
      a8: A8
    ) => B,
    p1: Parser<T, E, A1>,
    p2: Parser<T, E, A2>,
    p3: Parser<T, E, A3>,
    p4: Parser<T, E, A4>,
    p5: Parser<T, E, A5>,
    p6: Parser<T, E, A6>,
    p7: Parser<T, E, A7>,
    p8: Parser<T, E, A8>
  ): Parser<T, E, B>;
  <T, E, A extends unknown[], B>(
    morphism: (...a: A) => B,
    ...parsers: Parsers<T, E, A>
  ): Parser<T, E, B>;
}

declare const map: MapFunction;

declare const alt: <T, E, A>(...parsers: Parser<T, E, A>[]) => Parser<T, E, A>;

declare interface Forest<out A> {
  alternatives: A[];
}

declare const pack: <T, E, A>(
  parser: Parser<T, E, A>
) => Parser<T, E, Forest<A>>;

declare const fail: <T, E, A>(error: E) => Parser<T, E, A>;

declare const read: <T, E, A>(
  arrow: (token: T) => Parser<T, E, A>,
  label?: string | null
) => Parser<T, E, A>;

declare const fix: <T, E, A extends {}>(
  combinators: Combinators<T, E, A>
) => Parsers<T, E, A>;

declare const begin: <T, E, R>(parser: Parser<T, E, R>) => ParseState<T, E, R>;

declare const next: <T, E, R>(
  continuations: Cons<Continuation<T, E, R, T>>,
  token: T
) => ParseState<T, E, R>;

declare const expectations: <T, E, R>(
  continuations: ParseState<T, E, R>["continuations"]
) => string[];

export type {
  ParserResult,
  Continuation,
  ParseState,
  Parser,
  Parsers,
  Combinators,
  Forest
};
export {
  pure,
  bind,
  map,
  alt,
  pack,
  fail,
  read,
  fix,
  begin,
  next,
  expectations
};
