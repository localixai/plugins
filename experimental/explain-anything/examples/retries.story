title Why retries wait longer each time
intro A busy server fails some requests. If every client retries at once, the same crowd comes straight back. Waiting longer, by a random amount, lets the server recover.
hook Everybody retries at once, and the server drowns again.
mark github.com/localixai/plugins
bends Real servers take many more clients. The waits and the load are drawn only to compare.

plan
  waits . load arrivals
  a . . .
  b . server .
  c . . .

things
  a: cube "A" | Client A. It wants one answer.
  b: cube "B" | Client B. It asks too.
  c: cube "C" | Client C. It asks too.
  server: rack 3 | The server. It can serve only so much.
  load: tank 0.3 | Load. Full means requests fail.
  waits: screen bars "Wait before retry" 0.12 0.25 0.5 1 | Backoff. Each wait doubles the last.
  arrivals: screen bars big "Requests arriving together" 1! 1! 1! 1! 0.34* 0.34* 0.34* | Arrivals. One bar for each wave.

step Crowd | All clients ask at once, and the server cannot keep up. | Too many at once
  send a -> server
  + send b -> server
  + send c -> server
  fill load 1
  + bars arrivals 1
  warn server keep
step Hammer | They all retry immediately, so the same crowd hits again. | The same crowd again
  send a -> server warn x2
  + send b -> server warn x2
  + send c -> server warn x2
  bars arrivals 3
  + look server load arrivals
step Back-off | Each failure doubles the wait, giving the server a longer break. | Longer breaks
  bars waits 1
  bars waits 2
  bars waits 3
  bars waits 4
  + fill load 0.3
  + calm server
step Together | But equal waits end together, so the crowd comes back together. | Still one crowd
  send a -> server warn
  + send b -> server warn
  + send c -> server warn
  fill load 1
  + bars arrivals 4
  warn server keep
step Jitter | So each client waits a random time, and retries arrive apart. | Spread out
  calm server
  fill load 0.3
  mark a "1st"
  + mark b "3rd"
  + mark c "2nd"
  send a -> server
  + bars arrivals 5
  send c -> server
  + bars arrivals 6
  send b -> server
  + bars arrivals 7
  + look arrivals load
