# Annotated bibliography

What each source contributes to understanding _this_ library, and how much of it we have really read.

**How to read the `Access:` line.** It uses one of three labels:

- _read in full_
- _read abstract/secondary source_: an abstract, a search-engine extract, documentation, or parts of a source file. This is not the same as having read the paper.
- _recalled, not verified_: general knowledge. Check it before relying on it.

**Two papers were read in full: the ones which the README cites, by Claessen and by Kiselyov and others.** The Wikipedia articles which the README links were opened too. When the rest of this page was written (2026-12-27), nearly every host that serves papers was unreachable, and web pages were read
through a tool that returns extracts. Statements about the inside of those papers are labelled as recalled unless an extract supported them. See [Awaiting access](#awaiting-access).

## Cited by the README

### Claessen 2004

Koen Claessen. "Functional Pearl: Parallel Parsing Processes". _Journal of Functional Programming_ 14(6), 741–757, 2004.
DOI 10.1017/S0956796804005192. <https://research.chalmers.se/en/publication/2546>

- **Contributes:** breadth-first parsing with a monadic interface. The paper starts from a specification, and derives the parser from it by ten laws. The central one, L10, says that two parsers which both begin by reading a symbol can read it once, together. So all alternatives go in lockstep, and none
  holds on to the input, as backtracking would.
- **Contributes:** the first continuation. Section 8 passes each parser its context, so that left-nested `bind`s aren't quadratic, and arrives at `p >>= f = λk → p (λx → f x k)`. That is our `bind`. It remarks that this is the well-known continuation-passing monad.
- **Difference:** the paper merges two processes with a function that matches on their shapes (`Fail`, `SymbolBind`, `ReturnPlus`). We have no merge. The second continuation passes one state through all the branches, and they add to it. A state of ours is a merged process of the paper, written as two lists: the `ReturnPlus`
  values, and the `SymbolBind` functions before they are joined.
- **Run:** the paper's last parser (figure 2) and this library without `fix` and `pack` give the same values, and agree on whether anything still waits, after every token of 20,000 random parsers. All ten laws hold for the values of our engine, in 5,000 cases each. L6 and L7, which say that a failing alternative
  leaves no trace, don't hold for our error lists: we report why it failed ([probe](probes/claessen.mjs)).
- **Does not contribute:** left recursion. The paper doesn't mention it. Its example grammar has the rule `Form & Form`, and the parser beside it has been rewritten by hand to avoid it. LR parsing isn't mentioned either.
- **Limits which it states:** it is efficient for "almost deterministic" grammars, an informal term. Correctness is partial: _if_ there is a result, it's right. Termination is left open. It reports no measurements of its own, and refers to Ljunglöf for a comparison.
- **Access:** read in full, from a copy which the owner supplied. The copy isn't in this repository, because the publisher holds the copyright.

The paper mentions two libraries built on it, one with an interface compatible with Parsec, and one used inside GHC for `read`. The Hackage package [`parsek`](https://hackage.haskell.org/package/parsek-1.0.1/docs/src/Text-ParserCombinators-Parsek.html) credits this paper too.
**Access** (`parsek`): read abstract/secondary source (extracts of the source).

### Kiselyov, Shan, Friedman and Sabry 2005 (LogicT)

Oleg Kiselyov, Chung-chieh Shan, Daniel P. Friedman, Amr Sabry. "Backtracking, Interleaving, and Terminating Monad Transformers".
_ICFP 2005_, _SIGPLAN Notices_ 40(9), 192–203. Indexes give two DOIs, 10.1145/1086365.1086390 (proceedings) and 10.1145/1090189.1086390 (Notices).
<https://okmij.org/ftp/papers/LogicT.pdf>

- **Contributes:** the representation used by `apply`. Section 5.1 defines a computation as a function of a success continuation `sk` and a failure continuation `fk`, for any type of answer: `mplus m1 m2` is `λsk fk → m1 sk (m2 sk fk)`, and `mzero` is
  `λ_ fk → fk`. Our `alt` and `fail` are the same functions, defunctionalized. `continuation` is `sk`, and `morphism` is `fk`.
- **Run:** with the paper's four definitions unchanged, and an answer of type `State => State`, adding `read` and a driver gives this library without `fix` and `pack`. On 20,000 random parsers the results and the number of waiting reads agree after every token ([probe](probes/logict.mjs)).
- **Difference:** the use, not the representation. In the paper a second answer is computed when it's asked for. Our outermost success continuation and our `read` always go on with `fk`, so every branch runs in every step.
- **Does not contribute:** parsing, or avoiding backtracking. The paper is about backtracking: fair choice, cut, and `msplit`. "Without backtracking" comes from Claessen.
- **Access:** read in full.

### The linked Wikipedia articles

Opened on 2026-12-27: _Recursive ascent parser_ in full, most of _Left recursion_, and the relevant passages of _Context-free language_, _Context-sensitive language_, _Online algorithm_, _Applicative functor_, _Monad_ and _Parametric polymorphism_.

- **Recursive ascent parser** says that each function of such a parser is one state of an LR automaton. It credits Pennello (1986) with the first description. That is the definition which our [landscape page](../explanation/parsing-landscape.md#is-it-recursive-ascent) tests the library against. It confirms the antithesis there.
- **Left recursion** names Frost and Hafiz as earlier work on combinators with left recursion and compact forests for ambiguity.
- **Online algorithm** defines the term as we use it: the input is processed piece by piece, in order, without having all of it at the start.
- Nothing in the others contradicts the README.
- **Access:** read (an encyclopedia, so a secondary source for everything it reports).

## Left recursion through continuations

### Johnson 1995

Mark Johnson. "Memoization in Top-Down Parsing". _Computational Linguistics_ 21(3), 1995. <https://arxiv.org/abs/cmp-lg/9504016>
(also <https://aclanthology.org/J95-3005.pdf>)

- **Contributes:** the central trick behind `fix`. Top-down recognisers in continuation-passing style are memoised, and terminate on
  left-recursive grammars. A later thesis describes each memo entry as two sets: results found so far, and continuations waiting for them.
- **Difference:** `fix` keeps only the waiting continuations, and only while the nonterminal is being entered.
- **Access:** read abstract/secondary source.

### Izmaylova, Afroozeh and van der Storm 2016 (Meerkat)

Anastasia Izmaylova, Ali Afroozeh, Tijs van der Storm. "Practical, General Parser Combinators". _PEPM 2016_.
DOI 10.1145/2847538.2847539. <https://ir.cwi.nl/pub/25145/>

- **Contributes:** the best map of what this library could become. It starts from Johnson's recognisers, makes them cubic, and builds a
  binarised shared packed parse forest. `syntactics` has neither the bound nor the forest.
- **Access:** read abstract/secondary source.

### Afroozeh and Izmaylova 2019

Ali Afroozeh, Anastasia Izmaylova. _Practical General Top-Down Parsers_. PhD thesis, University of Amsterdam, 2019.
<https://www.cwi.nl/documents/199072/thesis_final.pdf>

- **Contributes:** the link between Johnson's continuation sets and GLL.
- **Access:** read abstract/secondary source.

### Frost, Hafiz and Callaghan 2008

Richard A. Frost, Rahmatullah Hafiz, Paul Callaghan. "Parser Combinators for Ambiguous Left-Recursive Grammars". _PADL 2008_, LNCS 4902, 167–181.
DOI 10.1007/978-3-540-77442-6*12. <https://bibtex.github.io/PADL-2008-FrostHC.html>.
Precursor: "Modular and Efficient Top-Down Parsing for Ambiguous Left-Recursive Grammars", \_IWPT 2007*. <https://aclanthology.org/W07-2215/>

- **Contributes:** an earlier combinator library with left recursion and ambiguity. We recall that it limits the depth of left-recursive calls by the remaining
  input. `fix` needs no such count, so it does not need to know the input length and can work online.
- **Access:** read abstract/secondary source (the depth limit is recalled, not verified).

## General parsing as a combinator library

### Fredriksson, `Earley`

Olle Fredriksson. `Earley`, a Haskell library. <https://hackage.haskell.org/package/Earley>, <https://github.com/ollef/Earley>;
notes in `docs/implementation.md`, code in `Text/Earley/Parser/Internal.hs`.

- **Contributes:** the closest known relative of this engine. A rule holds a mutable list of continuations. The first use at a position adds the rule's
  body to the work list; later uses at that position only add a continuation. It is online too: parsing proceeds position by position.
- **Difference:** its list lives until the position ends, so siblings share. Its interface is applicative, not monadic.
- **Access:** read abstract/secondary source (extracts of the notes and the source).

### Spiewak 2010, `gll-combinators`

Daniel Spiewak. "Generalized Parser Combinators". University of Wisconsin–Milwaukee, 2010. Library: <https://github.com/djspiewak/gll-combinators>

- **Contributes:** GLL as a Scala combinator library, with a trampoline that holds pending alternatives.
- **Access:** read abstract/secondary source (extracts of the library's README; paper not opened).

### Ridge 2014 (P3)

Tom Ridge. "Simple, Efficient, Sound and Complete Combinator Parsing for All Context-Free Grammars, Using an Oracle". _SLE 2014_, LNCS 8706.
<https://researchr.org/publication/Ridge14>

- **Contributes:** the opposite design. Combinators _describe_ a grammar, a general parser does the work, and the results guide the semantic actions.
- **Access:** read abstract/secondary source.

### van Binsbergen, Scott and Johnstone 2018

L. Thomas van Binsbergen, Elizabeth Scott, Adrian Johnstone. "GLL Parsing with Flexible Combinators". _SLE 2018_, 16–28.
DOI 10.1145/3276604.3276618. <https://ir.cwi.nl/pub/29666/>

- **Contributes:** grammar combinators without forced binarisation, and measurements of what binarisation costs.
- **Access:** read abstract/secondary source.

### Ljunglöf 2002

Peter Ljunglöf. _Pure Functional Parsing: an advanced tutorial_. Licentiate thesis, Chalmers and Göteborg University, 2002.
<https://gup.ub.gu.se/file/207637>

- **Contributes:** a survey of combinator implementations, and combinators that expose grammar structure so that algorithms other than recursive descent can run.
- **Access:** read abstract/secondary source.

## LR parsing, functions and continuations

### Roberts 1988; Kruseman Aretz 1988; Pennello 1986

- George H. Roberts. "Recursive Ascent: An LR Analog to Recursive Descent". _SIGPLAN Notices_ 23(8), 23–29, 1988. <https://dl.acm.org/doi/pdf/10.1145/47907.47909>
- F. E. J. Kruseman Aretz. "On a Recursive Ascent Parser". _Information Processing Letters_ 29, 201–206, 1988.
- Thomas J. Pennello. "Very Fast LR Parsing". _SIGPLAN Symposium on Compiler Construction_, _SIGPLAN Notices_ 21(7), 145–151, 1986.

- **Contributes:** the meaning of "recursive ascent": an LR parser whose _automaton states_ are mutually recursive functions. This is the definition the
  library's claim has to be tested against.
- **Access:** read abstract/secondary source.

### Leermakers 1991, 1992, 1993

- René Leermakers. "Non-deterministic Recursive Ascent Parsing". _EACL 1991_. <https://aclanthology.org/E91-1012/>
- René Leermakers, Lex Augusteijn, F. E. J. Kruseman Aretz. "A Functional LR Parser". _Theoretical Computer Science_ 104, 313–323, 1992. <https://research.tue.nl/en/publications/a-functional-lr-parser/>
- René Leermakers. _The Functional Treatment of Parsing_. Kluwer, 1993.

- **Contributes:** the strongest support for calling this library recursive ascent. The 1991 abstract describes a purely functional parser that covers
  non-LR grammars, with cubic time if the functions are memoised. Nondeterminism alone does not disqualify a parser from being recursive ascent.
- **Access:** read abstract/secondary source (book: a review's extract).

### Sperber and Thiemann 1995, 2000

- Michael Sperber, Peter Thiemann. "The Essence of LR Parsing". _PEPM 1995_, 146–155. <https://www.deinprogramm.de/sperber/papers/lr-essence-pepm.pdf>
- Michael Sperber, Peter Thiemann. "Generation of LR Parsers by Partial Evaluation". _TOPLAS_ 22(2), 224–264, 2000 (volume and pages recalled, not verified).

- **Contributes:** LR(k) written with continuations in place of an explicit parse stack. The abstract describes a direct-style version and a CPS version, both without a stack.
- **Access:** read abstract/secondary source.

### Hinze and Paterson 2003

Ralf Hinze, Ross Paterson. "Derivation of a Typed Functional LR Parser". Draft, listed as "in preparation", 2003. <https://www.cs.ox.ac.uk/ralf.hinze/publications/TypedLR.pdf>

- **Contributes:** the closest _theoretical_ relative on the LR side. The abstract describes typed, stackless, table-free parsers that pursue alternatives in parallel,
  with each alternative represented by a continuation argument.
- **Difference:** its functions correspond to states of the LR automaton and are generated from a whole grammar.
- **Access:** read abstract/secondary source.

### Pepper 1999

Peter Pepper. "LR Parsing = Grammar Transformation + LL Parsing: Making LR Parsing More Understandable and More Efficient". Technical Report 99-5, TU Berlin, 1999.
<https://www.semanticscholar.org/paper/Lr-Parsing-=-Grammar-Transformation-+-Ll-Parsing-Lr-Pepper/eaaca46325a93cedb08ca4e051617477958e7f22>

- **Contributes:** a warning against treating LL and LR as opposites. If LR is LL on a transformed grammar, "top-down or bottom-up?" depends on the point of view.
- **Access:** read abstract/secondary source.

## LR from inside a host language

### Fernandes, Saraiva and Visser, HaGLR

João Fernandes. "Generalized LR Parsing in Haskell". Technical report, University of Minho (date not confirmed; we recall 2004).
<https://webarchive.di.uminho.pt/wiki.di.uminho.pt/twiki/pub/Personal/Joao/--TwikiJoaoPublications/technicalReport.pdf>

- **Contributes:** a direct challenge to "first". An extract describes GLR support "directly in Haskell", "in the form of parser combinators".
- **Access:** read abstract/secondary source. A second search summary could not confirm how far the interface is combinator-based, so the report must be read.

### Fredriksson, Grempa

Olle Fredriksson. `Grempa`: "Embedded grammar DSL and LALR parser generator". Haskell, 2010. <https://hackage.haskell.org/package/Grempa>

- **Contributes:** LALR grammars written with typed operators inside Haskell. `mkDynamicParser` makes a parser from a grammar value at run time.
- **Access:** read abstract/secondary source (extracts of the documentation).

### tree-sitter

tree-sitter documentation, "The Grammar DSL". <https://tree-sitter.github.io/tree-sitter/creating-parsers/2-the-grammar-dsl.html>

- **Contributes:** a JavaScript grammar notation (`seq`, `choice`, `repeat`) that feeds a parser generator. That the generator is GLR is recalled, not verified.
- **Access:** read abstract/secondary source.

### Mailing-list evidence

- Andy Gill, "LRparsing combinators", haskell-cafe, 5 July 2002, with a reply by Andrew Bromage on 23 July. <https://mail.haskell.org/pipermail/haskell-cafe/2002-July/003190.html>
- Alex Rubinsteyn, "LR Parser Combinator?", comp.compilers, 11 May 2007. <https://compilers.iecc.com/comparch/article/07-05-042>

- **Contributes:** evidence that people looked for this and did not find it easy. According to the search extract, Bromage thought LR a poor fit, because bottom-up parsers
  do not decompose the way LL parsers do.
- **Access:** read abstract/secondary source.

## Parsing foundations

- **Knuth 1965.** Donald E. Knuth. "On the Translation of Languages from Left to Right". _Information and Control_ 8(6), 607–639. Defines LR(k).
  <https://lclem.github.io/bibliographer/articles/10.1016/s0019-9958(65)90426-2>. **Access:** read abstract/secondary source.
- **Earley 1970.** Jay Earley. "An Efficient Context-Free Parsing Algorithm". _CACM_ 13(2), 94–102. DOI 10.1145/362007.362035. <https://doi.org/10.1145/362007.362035>.
  The benchmark for this engine: cubic in general, quadratic for unambiguous grammars, linear for a large class. **Access:** read abstract/secondary source.
- **Leo 1991.** Joop M. I. M. Leo. "A General Context-Free Parsing Algorithm Running in Linear Time on Every LR(k) Grammar Without Using Lookahead". _TCS_ 82(1), 165–176.
  DOI 10.1016/0304-3975(91)90180-A. Shows that "no lookahead" and "linear on LR(k)" are compatible, which this library does not achieve. **Access:** read abstract/secondary source.
- **Tomita 1987.** Masaru Tomita. "An Efficient Augmented-Context-Free Parsing Algorithm". _Computational Linguistics_ 13(1–2). Introduces the graph-structured stack.
  <https://aclanthology.org/J87-1004.pdf>. **Access:** read abstract/secondary source.
- **Scott and Johnstone 2010.** Elizabeth Scott, Adrian Johnstone. "GLL Parsing". _ENTCS_ 253(7), 177–189. DOI 10.1016/j.entcs.2010.08.041.
  <https://pure.royalholloway.ac.uk/en/publications/gll-parsing>. **Access:** read abstract/secondary source.
- **Nederhof 1993.** Mark-Jan Nederhof. "Generalized Left-Corner Parsing". _EACL 1993_. <https://aclanthology.org/E93-1036>.
  Credits Rosenkrantz and Lewis (1970) with the first formal definition of left-corner parsing. **Access:** read abstract/secondary source.

## Parser combinators

- **Wadler 1985.** Philip Wadler. "How to Replace Failure by a List of Successes". _FPCA 1985_, LNCS 201, 113–128. The representation with which the course starts: a parser
  returns every result in a list, and the empty list means failure. **Access:** recalled, not verified, including the page numbers.

## Program transformation

- **Reynolds 1972.** John C. Reynolds. "Definitional Interpreters for Higher-Order Programming Languages". _ACM Annual Conference_, 717–740. DOI 10.1145/800194.805852.
  <https://doi.org/10.1145/800194.805852>. The origin of defunctionalization. **Access:** read abstract/secondary source.
- **Danvy and Nielsen 2001.** Olivier Danvy, Lasse R. Nielsen. "Defunctionalization at Work". _PPDP 2001_, 162–174. DOI 10.1145/773184.773202.
  <https://www.brics.dk/RS/01/23/>. **Access:** read abstract/secondary source.
- **Voigtländer 2008.** Janis Voigtländer. "Asymptotic Improvement of Computations over Free Monads". _MPC 2008_, LNCS 5133, 388–403. DOI 10.1007/978-3-540-70594-9_20.
  <https://jvoigtlaender.github.io/Voi08d.html>. Why passing the continuation avoids the cost of left-nested `bind`. **Access:** read abstract/secondary source.
- **Ganz, Friedman and Wand 1999.** Steven E. Ganz, Daniel P. Friedman, Mitchell Wand. "Trampolined Style". _ICFP 1999_, 18–27. DOI 10.1145/317636.317779.
  <https://researchr.org/publication/GanzFW99/bibtex>. **Access:** citation found; contents recalled, not verified.

## Awaiting access

Tried once and refused:

| Host                            | What to check there                                                                 |
| ------------------------------- | ----------------------------------------------------------------------------------- |
| `www.cs.ox.ac.uk`               | Hinze and Paterson: related-work section, treatment of left recursion and conflicts |
| `arxiv.org`, `aclanthology.org` | Johnson's code; Leermakers' treatment of nondeterminism                             |
| `ir.cwi.nl`                     | Meerkat: complexity argument, support for `bind`, related work                      |
| `www.deinprogramm.de`           | Sperber and Thiemann's CPS parser                                                   |
| `mail.haskell.org`              | the full 2002 thread on LR combinators                                              |
| `hackage-content.haskell.org`   | the Frown manual on Paterson's `stackless` output                                   |

Found by search but not tried: the HaGLR report (`webarchive.di.uminho.pt`, **the most important one to read**), Ljunglöf's thesis (`gup.ub.gu.se`; Claessen's paper cites his 2002 licentiate thesis, _Pure Functional Parsing_, for a comparison of parser combinators), and the
comp.compilers thread (`compilers.iecc.com`).
