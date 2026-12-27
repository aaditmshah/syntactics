# How people learn: evidence for the syntactics course

> Status: research notes, 2026-12-27. The rules drawn from this page are in [course-design.md](course-design.md).
> Audience: whoever writes or reviews the course.

## How far to trust this page

**Only one source on this page was opened: [_Learnable Programming_](#bret-victor-learnable-programming).** Page fetching was blocked for the other hosts tried (`diataxis.fr`,
`creativetech.mat.ucsb.edu`, `core.ac.uk`, `qmro.qmul.ac.uk`), so everything else comes from web-search summaries of abstracts
and secondary pages, or from memory. Each source has an `Access:` line:

- **read**: opened and read.
- **abstract/secondary source**: the claim appeared in a search summary of the abstract, or of a page about the work.
- **recalled, not verified**: from the author's general knowledge. Check before quoting or relying on it.

Numbers are given only where a search summary reported them. The only verbatim quotes are from _Learnable Programming_. URLs are where to check, not
proof that we checked.

## The short version

1. Learners build on the model they already have. Find that model, then show where it breaks (Piaget).
2. Give them something to build, run and debug. A bug is information, not a verdict (Papert).
3. Struggle first helps when the problem is small enough to attempt, and full instruction follows. When many parts interact at
   once, explain first. This course needs both orders (see [the central conflict](#the-central-conflict-discover-or-be-told)).
4. Ask for a prediction before every run.
5. Teach the machine explicitly, and have learners trace it by hand.
6. Make them recall old chapters, later, without looking.
7. Keep long explanations out of the building steps, but do not remove the reasons.

## Piaget: a model changes when it stops working

- **Assimilation** fits a new experience into an existing scheme. **Accommodation** changes the scheme, or makes a new one, because
  the experience does not fit. The two work together.
- **Disequilibrium** is the state when something does not fit. **Equilibration** is the process of restoring balance, and Piaget
  treats it as a main driver of development.

**For this course.** A JavaScript programmer will assimilate "parser" to "function that walks a string" and "grammar rule" to
"function that calls other functions". Both are good first schemes. Left recursion breaks the second: a rule that calls itself first never
returns. The learner must accommodate: entering a rule becomes _registering interest in its result_, not _calling it_. That is
the hardest step in the course, so it must follow a failure the learner has seen.

**Limit.** Piaget described children's development over years. Using his terms for an adult in one lesson is an analogy, not a
finding. We use it as a design heuristic.

Sources:

- [Equilibration, SAGE Encyclopedia of Educational Psychology](https://sk.sagepub.com/ency/edvol/embed/educationalpsychology/chpt/equilibration).
  Access: abstract/secondary source.
- [Disequilibrium theories, SAGE](https://sk.sagepub.com/ency/edvol/embed/edleadership/chpt/disequilibrium-theories).
  Access: abstract/secondary source.
- Piaget's own books and lectures. Access: recalled, not verified. Nothing on this page rests on his exact wording.

## Papert: build it, run it, debug it

- **Constructionism.** Papert and Harel share constructivism's view that learners build their own knowledge structures. They add that
  this happens especially well when the learner is building something public that others can see. Their examples run from a sand
  castle to a theory of the universe.
- **Objects to think with.** The Logo turtle is a concrete thing through which an abstract idea can be handled. Papert wanted such objects
  to combine cultural presence, embedded knowledge and personal identification.
- **Microworlds.** A small, bounded world in which certain ideas arise naturally and can be explored safely.
- **Debugging as learning.** Nobody expects a program to work first time. The useful question is how to fix it, not whether it was right.
  Bugs are to be studied, not forgotten.

**For this course.**

- The object to think with is the **token stepper**: feed one token, see which reads are waiting. It is just `begin` and `next`, so
  learners build the object themselves and it survives, unchanged, into the final engine.
- Each chapter is a microworld: one tiny grammar, one tiny engine, short inputs.
- The public object is a working copy of the library, checked against the real one.
- Failures are staged as bugs to study. The reader should never be made to feel that the failure was theirs.

Sources:

- Papert, _Mindstorms_ (1980). A search summary says the full text is free at `mindstorms.media.mit.edu`.
  Access: abstract/secondary source, through [a book report](https://tomkersten.com/book-reports/mindstorms/) and
  [an Education Week review from 1983](https://www.edweek.org/education/seymour-paperts-microworld-an-educational-utopia/1983/05).
- Papert and Harel, [Situating Constructionism](http://www.papert.org/articles/SituatingConstructionism.html) (1991).
  Access: abstract/secondary source.

## Cognitive load and worked examples

- Working memory is small. Material is hard when many elements must be held together at once (**element interactivity**), and
  presentation can add load that has nothing to do with the idea. Access: recalled, not verified (Sweller and colleagues).
- **Worked examples** work best in pairs: study a solution, then at once solve a similar problem.
- **Subgoal labels** name what each group of steps achieves. In programming the results are mixed and depend on the rest of
  the design.
- **Expertise reversal.** Techniques that help novices can stop helping, or do harm, as learners gain experience. Support must fade.

**For this course.** Our reader is an expert in JavaScript and a novice in parsing theory and continuations. Explaining closures at
length would get in the way. Leaving the traces of `fix` unsupported would overload. `fix` is the clearest case of high
interactivity: consumers, the in-progress mark, collected empty values and scopes all act on each other. So it is split across
chapters, one interaction at a time.

Sources:

- Kalyuga, Ayres, Chandler and Sweller, [The Expertise Reversal Effect](https://ro.uow.edu.au/edupapers/136), _Educational
  Psychologist_ 38(1), 23–31, 2003. Records differ on author order. Access: abstract/secondary source.
- Margulieux, Morrison and colleagues on subgoal-labelled worked examples in programming:
  [one of the papers found](https://par.nsf.gov/servlets/purl/10099373). The summary did not tie each finding to a URL, so match them
  before citing. Access: abstract/secondary source.

## Productive failure

Kapur's design has learners attempt a problem _before_ they are taught the concept that solves it, and then teaches it fully.

- Sinha and Kapur's meta-analysis covers 53 studies with 166 comparisons of problem solving followed by instruction against
  instruction followed by problem solving. The summary reports stronger effects, Hedges' g from 0.37 to 0.58, when the design
  followed productive-failure principles closely. It also reports the reverse pattern for younger learners (grades 2–5) and for
  domain-general skills.
- Loibl, Roll and Rummel propose mechanisms: activating prior knowledge, becoming aware of gaps, and recognising deep features.

**For this course.** "It failed" is not enough. The attempt must use what the learner already knows, the gap must be visible, and the
next section must teach the solution _by contrast with the attempt_.

Sources:

- Sinha and Kapur, When Problem Solving Followed by Instruction Works: Evidence for Productive Failure, _Review of
  Educational Research_ 91(5), 761–798, 2021. [doi:10.3102/00346543211019105](https://doi.org/10.3102/00346543211019105).
  Access: abstract/secondary source. One summary also gives a bias-corrected g of 0.87, seen only in a translated listing, so do not cite it
  without the paper.
- Loibl, Roll and Rummel, [Towards a Theory of When and How Problem Solving Followed by Instruction Supports
  Learning](https://link.springer.com/10.1007/s10648-016-9379-x), _Educational Psychology Review_ 29(4), 693–715.
  Access: abstract/secondary source.

## The central conflict: discover, or be told?

**Thesis: let them discover.** Papert's learners meet powerful ideas by building and debugging. Productive failure reports gains when problem
solving comes first.

**Antithesis: tell them.**

- Kirschner, Sweller and Clark (2006) argue that minimally guided instruction is less effective and less efficient than guided
  instruction, because it ignores how human memory works.
- Mayer (2004) reviewed three strands of research, one of them on teaching programming, and found no support for pure discovery. Guided
  discovery did better than pure discovery.
- Alfieri and colleagues (2011) report that unassisted discovery did worse than explicit instruction (d = −0.38).
- Ashman, Kalyuga and Sweller (2020) tested the order directly. Explicit instruction first was better on similar problems in
  both experiments (N = 64 and N = 71). When element interactivity was raised, it was better on transfer problems too.

**The dispute is partly about words.** Hmelo-Silver, Duncan and Chinn (2007) reply that problem-based and inquiry learning are heavily
scaffolded and were wrongly grouped with unguided discovery. Alfieri's second analysis agrees that _enhanced_ discovery did better than
other instruction (d = 0.30). Productive failure is not minimal guidance either: full instruction always follows.

**Synthesis.** Almost nobody defends _pure_ discovery, and it has the weakest record here. The live question is the _order_ of struggle
and explanation, and element interactivity looks like a good guide:

| Situation                                                          | Order                                                | Where in the course                                     |
| ------------------------------------------------------------------ | ---------------------------------------------------- | ------------------------------------------------------- |
| Few interacting parts, and the learner can make a sensible attempt | Fail first, then teach                               | Regex, ordered choice, streaming, left recursion        |
| Many interacting parts, and no sensible attempt is likely          | Show the failure, then a worked trace, then practise | Nullable rules, scopes, tail calls, defunctionalization |

In both rows the learner _sees_ the failure first. What changes is whether they are asked to _invent the fix_. Nobody should be asked to
invent `rec` and `tie` alone.

**What remains open.** We did not search specifically for studies of experienced programmers teaching themselves from a text, and we have not
checked who took part in the studies above. The table is a reasoned bet, to be tested on real readers.

Sources:

- Kirschner, Sweller and Clark, [Why Minimal Guidance During Instruction Does Not
  Work](https://research.ou.nl/en/publications/why-minimal-guidance-during-instruction-does-not-work-an-analysis/),
  _Educational Psychologist_ 41(2), 75–86, 2006. Access: abstract/secondary source.
- Hmelo-Silver, Duncan and Chinn, Scaffolding and Achievement in Problem-Based and Inquiry Learning, _Educational Psychologist_ 42(2),
  99–107, 2007. [doi:10.1080/00461520701263368](https://doi.org/10.1080/00461520701263368). Access: abstract/secondary source.
- Mayer, Should There Be a Three-Strikes Rule Against Pure Discovery Learning?, _American Psychologist_ 59(1), 14–19, 2004.
  [doi:10.1037/0003-066X.59.1.14](https://doi.org/10.1037/0003-066X.59.1.14). Access: abstract/secondary source. That the programming
  strand was about Logo is recalled, not verified.
- Alfieri, Brooks, Aldrich and Tenenbaum, [Does Discovery-Based Instruction Enhance
  Learning?](https://www.fisme.science.uu.nl/publicaties/literatuur/2011_alfieri_discovery_learning.pdf), _Journal of Educational
  Psychology_ 103(1), 1–18, 2011. Access: abstract/secondary source.
- Ashman, Kalyuga and Sweller, [Problem-solving or Explicit Instruction: Which Should Go First When Element Interactivity Is
  High?](https://link.springer.com/doi/10.1007/s10648-019-09500-5), _Educational Psychology Review_ 32(1), 229–247, 2020.
  Access: abstract/secondary source.

## Retrieval, spacing and prediction

- **Retrieval practice.** Being tested is itself a way to learn. In Roediger and Karpicke (2006), repeated study won when the final test
  came after five minutes. The authors conclude that testing improves long-term retention, so feeling fluent straight after
  reading is a poor guide.
- **Spacing.** Cepeda and colleagues (2006) reviewed 839 assessments in 317 experiments. The best gap between sessions grew with how long
  the material had to be remembered.
- **Which techniques.** Dunlosky and colleagues (2013) rated ten. Practice testing and distributed practice were rated high utility.
  Self-explanation and interleaving were moderate. Rereading and highlighting were low.
- **Prediction.** Crouch, Fagen, Callan and Mazur (2004) found that physics students who only watched a demonstration understood no better
  than those who never saw it. Students who predicted the outcome first understood significantly more.

**For this course.** Every run is preceded by a written prediction. Every chapter opens with questions on earlier chapters, answered from
memory.

**Limit.** Cepeda's review is about verbal recall. Applying it to building an engine is an extrapolation.

Sources:

- Roediger and Karpicke, [Test-Enhanced
  Learning](https://profiles.wustl.edu/en/publications/test-enhanced-learning-taking-memory-tests-improves-long-term-ret/),
  _Psychological Science_ 17(3), 249–255, 2006. Access: abstract/secondary source.
- Cepeda, Pashler, Vul, Wixted and Rohrer, [Distributed Practice in Verbal Recall Tasks](https://pubmed.ncbi.nlm.nih.gov/16719566/),
  _Psychological Bulletin_ 132(3), 354–380, 2006. Access: abstract/secondary source.
- Dunlosky, Rawson, Marsh, Nathan and Willingham, [Improving Students' Learning With Effective Learning
  Techniques](https://www.psychologicalscience.org/journals/pspi/1529100612453266/), _Psychological Science in the Public Interest_
  14(1), 4–58, 2013. Access: abstract/secondary source.
- Crouch, Fagen, Callan and Mazur, [Classroom Demonstrations: Learning Tools or
  Entertainment?](https://works.swarthmore.edu/fac-physics/203), _American Journal of Physics_ 72(6), 835–838, 2004.
  Access: abstract/secondary source.

## Notional machines and tracing

- A **notional machine** is the idealised computer implied by a language's constructs. Du Boulay, O'Shea and Monk (1981) argue that it should
  have few parts, interacting in ways that are easy to understand, and that learners should be able to see it working.
- Sorva (2013) argues that the notional machine should be an explicit learning objective.
- Lopez, Whalley, Robbins and Lister (2008) found that tracing and explaining code in plain English both correlated with writing code.
  Tracing alone was a weak predictor: a later paper discusses an R² of 0.15.
- Cunningham and colleagues (2017) replicated the finding that students who sketched traces did better on some code-reading problems.
  Across other tasks, sketching varied and did not always help.

**For this course.** We change the machine twice: from the call stack to continuations, then from closures to records. Each version
needs a named, drawable state. For most of the course it is just this:

```
position | results at this position | reads waiting | rules in progress
```

These correlations do not show that tracing _causes_ skill. So we pair each trace with a plain-English explanation and a change to the
code, rather than relying on tracing alone.

Sources:

- Du Boulay, O'Shea and Monk, The black box inside the glass box: presenting computing concepts to novices, _International Journal of
  Man-Machine Studies_ 14(3), 237–249, 1981. [Repository record](https://sro.sussex.ac.uk/id/eprint/1343/) (not confirmed to be the 1981
  text). Access: abstract/secondary source.
- Sorva, Notional Machines and Introductory Programming Education, _ACM Transactions on Computing Education_ 13(2), 8:1–8:31, 2013.
  [doi:10.1145/2483710.2483713](https://doi.org/10.1145/2483710.2483713). Access: abstract/secondary source.
- Lopez, Whalley, Robbins and Lister, [Relationships between reading, tracing and writing skills in introductory
  programming](https://bibbase.org/network/publication/lopez-whalley-robbins-lister-relationshipsbetweenreadingtracingandwritingskillsinintroductoryprogramming-2008),
  ICER 2008. Access: abstract/secondary source.
- Cunningham, Blanchard, Ericson and Guzdial, [Using Tracing and Sketching to Solve Programming
  Problems](https://experts.illinois.edu/en/publications/using-tracing-and-sketching-to-solve-programming-problems-replica/), ICER 2017,
  164–172. Access: abstract/secondary source.

## PRIMM

Predict, Run, Investigate, Modify, Make. Learners work with code that already runs before they write their own. Sentance, Waite and Kallia
(2019) studied 493 students aged 11–14 in 13 schools. PRIMM classes did better on the post-test than a control group. The authors stress
talk and working in pairs.

**For this course.** We keep the order and add a failure at the front. A lone reader has no partner, so written "explain it to a colleague"
prompts stand in for the talk. That substitute is our idea, not part of the study, and our readers are adults, not 11 to 14.

Source: Sentance, Waite and Kallia, Teaching computer programming with PRIMM: a sociocultural perspective, _Computer Science Education_
29(2–3), 136–176, 2019. [doi:10.1080/08993408.2019.1608781](https://doi.org/10.1080/08993408.2019.1608781).
Access: abstract/secondary source.

## Diátaxis: tutorial or explanation?

Diátaxis separates tutorials (learning by doing, with a guide) from explanation (understanding, away from the work). It advises keeping
explanation in tutorials to a minimum and linking to it, because it distracts from the doing.

**Thesis.** The course is a tutorial, so explanation belongs elsewhere.
**Antithesis.** The owner wants readers to understand _why_ the library is built this way. Steps without reasons would yield a working copy and
no mental model.
**Synthesis.** The course stays a tutorial, but the reasons are carried by _experience_: the failure is the argument for the mechanism. In a
chapter, explanation is limited to naming the one new idea and saying how it repairs that failure. History, theory, the papers, proofs and
alternatives go in explanation pages, linked at the end of the chapter. This is a deliberate, mild departure from strict Diátaxis.

Our search found no independent studies of the Diátaxis rule. Treat it as experienced advice, not evidence.

Sources: [Tutorials](https://diataxis.fr/tutorials/), [The difference between a tutorial and how-to
guide](https://diataxis.fr/tutorials-how-to/). Access: abstract/secondary source.

## Bret Victor: Learnable Programming

<https://worrydream.com/LearnableProgramming/>, 2012. Access: read. It's an essay which argues from principles and demonstrations, and reports no experiment. So it is a designer's argument, and not evidence that people learn more.

Its two premises: programming is "a way of thinking, not a rote skill", and "people understand what they can see". It ends with a checklist. The course and the library, measured against it:

| The learner should be able to…                             | Before we read it                                          | Now                                                                                                                                                                     |
| ---------------------------------------------------------- | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| read the vocabulary: meaning shown in context              | terms explained when they first appear, and a glossary     | the same                                                                                                                                                                |
| follow the flow: time is visible                           | printed states, one line for each token                    | [the machine](../tutorials/course/machine/index.html): one column for each position, side by side                                                                       |
| see the state: the data is shown, and hidden state is gone | only counts of waiting reads. Sheets existed on paper only | the machine shows every sheet, who signed, and which sheets are still alive. The engine itself keeps nothing hidden between tokens since entries became local to a step |
| create by reacting: something is there at once             | copy a snippet into a file, and run it                     | change a grammar or an input, and see the parse at once                                                                                                                 |
| create by abstracting: concrete first                      | every chapter starts from one failing input                | the same                                                                                                                                                                |
| find a metaphor to act out                                 | the office, with cards and desks                           | the machine uses its words                                                                                                                                              |
| take a problem apart, and put parts together               | the purpose of a combinator library                        | the same                                                                                                                                                                |

### Where it disagrees with us

**Playing the machine.** _Thesis:_ the course asks for traces by hand, and studies of novices found that tracing helps (see the section on notional machines). _Antithesis:_ Victor objects to making a person simulate a computer, and wants the computer to show what it does.
_Synthesis:_ both, in that order. The learner predicts one step, and then looks. The machine therefore covers the next column until it's asked for. The cover can be turned off, because after the first few steps an overview is worth more than another prediction.

**Interactive isn't enough.** Victor says that live coding, as a feature on its own, "misses the point". What he puts first is "to show the data". So the machine doesn't show a tree that grows. It shows what is normally invisible: the sheets, and where each value goes.

**Papert.** Victor urges the reader to read _Mindstorms_, and uses the Logo turtle as we do above: something that the learner can identify with. The clerk in the office is a weaker version. You can act it out, but you don't already know how it moves, as you do with your own body.

**The debt that is left.** Victor's test for a language is whether its state can be seen by those who use it. In the library, a parse state still prints as anonymous functions, unless rules are labelled as in chapter 13. That's an argument for labelled rules in the library itself. It's on the [roadmap](../project/roadmap.md).

## Awaiting access

### Other pages to open

- [ ] Diátaxis: `diataxis.fr`.
- [ ] _Mindstorms_: the chapters on debugging and microworlds.
- [ ] Ashman et al. (2020) and Sinha and Kapur (2021) in full. The central synthesis rests on them.
- [ ] Upgrade each `Access:` line only after opening the source.
