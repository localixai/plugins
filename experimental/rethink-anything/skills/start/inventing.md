# A method that does not exist yet

A search can look for something new: a way to compress, a heuristic, a data structure, a way to run a
model. What changes is what counts as right, what it is compared with, and how ideas are found.

## Set it up

- **The original is the simplest method that works**, a page of code. It has to be right, not good.
- **The answer is a property** that any right method has: the file unpacks to itself, the route visits
  every town once, the products are equal in exact arithmetic. Check it in a protected script. Parts that
  could conspire run as separate processes and leave each other nothing. `examples/codec` in this plugin
  does all of that.
- **The score is the quality**: bytes, the length of the route, operations, misses. Limit the time and the
  memory, or the search will buy quality with them.
- **Rivals** are the best known tools at their strongest settings. Without them "six times better" only
  says how poor the start was.
- **Inputs of several kinds**, one of them real and none of your making. A method that wins on data from
  your own generator has learned the generator.

## Find ideas

1. **Know the field.** The `scout` brings the best known methods and what each of them assumes.
2. **Write down what they all assume.** Then ask of each assumption whether it holds here: that the order
   matters, that every item is alike, that the data does not fit, that the answer is needed exactly, that
   both sides know nothing of each other.
3. **Break one.** Most new methods are an old one without an assumption that nobody noticed. Other sources:
   a method from a neighbouring field; two known methods whose weak spots do not overlap; the same problem
   from the side of its answer; the bound that a proof uses, turned into an algorithm.
4. **Look at where the best method is worst.** Take the inputs it does poorly on and find out what they
   have that it does not see.
5. **Try it on paper and in a page of code** on a few small cases. When the core idea does not show there,
   no engineering will save it.
6. **Open a line for each core idea**, unlike each other, with a `builder` for each. Join two when each is
   better on other inputs.
7. **Keep what you learn**, also from what failed: `rethink learned`. After ten tries that list is worth
   more than the code.

## Say what it is

- "Better than what we began with" is what the judge proves. "Better than the known tools" needs rivals
  at their best on data the search never saw. Say on what it is worse.
- "New" needs the `scout` once more, with a description of what the method does and not the name you gave
  it. Most ideas have a name already. That is no loss: the literature then tells you how to go on.
- A bound, a complexity or "always" is a claim for a proof, not for a race.
