# Contributing

```sh
scripts/check               # syntax, sizes, the manifest and the tests, on Node 20 or newer
examples/replay backend     # a real search on your machine; also codec, compiler, engine, model
claude --plugin-dir .       # the working tree in a real session, without installing it
```

`AGENTS.md` has the words, the layout and the rules (R1 to R12) every change keeps; cite the rule a change
touches. A change to what the judge decides comes with a test that fails without it. A number in a field's
notes comes with where it was measured.
