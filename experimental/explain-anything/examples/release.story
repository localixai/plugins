title How a change reaches your users
intro You push a change, and a pipeline checks it before anybody sees it. A bad one never gets past the tests, and nobody has to remember to run them.
hook What stands between your mistake and your users?
mark github.com/localixai/plugins
bends One test stands for all of them. A real pipeline also builds, scans and can take a release back.

plan
  .   line line gate live
  dev line line gate live
  .   old  new  .    back
plan line
  tests bench

things
  dev: terminal "$ git push" "$ git push" | You. One command starts all of it.
  old: cube "v2" | A change. It leaves your desk as it is, mistakes and all.
  new: cube "v3" later | The fix
  line: case | The pipeline. The same checks for every change, every time.
  tests: screen equal | The tests. What came out, beside what should have.
  bench: stand
  gate: gate | The gate. It opens only when every test passes.
  live: screen app big "Your app" "Buy" | Live. What people use, and never notice changing.
  back: tray | Sent back

step Push | You push a change, and the pipeline takes it in. | One command
  type dev
  move old to bench
  look dev line old
  tell dev old
step Test | The tests compare what it does with what it should do. | They do not match
  differ tests
  + warn tests
  look tests bench old
  tell tests
step Stop | It fails, so the gate stays shut and the change goes back. | Nobody saw it
  warn gate
  + move old to back
  look gate back old
  tell gate
step Fix | You push the fix, and the same tests pass. | Now they match
  type dev
  show new
  move new to bench
  match tests
  + light tests
  look tests bench new
  tell tests line
step Live | The gate opens, and your users have the new version. | Out, with no one watching
  open gate
  + light gate
  send bench -> live x2
  click live
  look gate live
  tell live gate
