// Chapter 3. Turn the parser inside out. It no longer owns the input. It says
// what it has found so far, and what it would do with the next token.
//   Process = { values, reads }, where each read is: token -> Process
export const pure = (value) => ({ values: [value], reads: [] });

export const fail = () => ({ values: [], reads: [] });

export const read = (accept) => ({ values: [], reads: [accept] });

export const alt = (...processes) => ({
  values: processes.flatMap(({ values }) => values),
  reads: processes.flatMap(({ reads }) => reads)
});

export const next = (process, token) =>
  alt(...process.reads.map((accept) => accept(token)));

// Whatever was found continues now. Whatever is waiting continues later.
export const bind = (process, arrow) =>
  alt(
    ...process.values.map(arrow),
    ...process.reads.map((accept) =>
      read((token) => {
        bind.count += 1;
        return bind(accept(token), arrow);
      })
    )
  );
bind.count = 0;

export const char = (expected) =>
  read((received) => (received === expected ? pure(received) : fail()));

export const parse = (process, input) => {
  let state = process;
  for (const token of input) state = next(state, token);
  return state.values;
};
