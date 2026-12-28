title One map, two ways to search it
intro Breadth-first and depth-first search look at the same places. They differ in one thing: which place they take next from the list of those still to visit.
hook Change one line, and the search goes another way.
mark github.com/localixai/plugins
bends A small map without loops. A real search also remembers what it has seen, so that it visits nothing twice.
links a-b a-c b-d b-e c-f

plan
  . b . . d queue queue
  a . . e . queue queue
  . c f . . . pile

things
  a: cube "A" | Start. The search knows only this place at first.
  b: cube "B"
  c: cube "C"
  d: cube "D"
  e: cube "E" | A place. You reach it by a line from another one.
  f: cube "F"
  queue: row 4 | A queue. The first one in is the first one out.
  pile: pile 4 | A stack. The last one in is the first one out.

step Start | Both searches begin at A, and note the places next to it. | Two places to visit
  mark a 1
  put b in queue
  put c in queue
  look a b c queue
  tell a queue
step Wide | Breadth-first takes the oldest note, so it finishes B and C first. | Near places first
  take queue to b
  mark b 2
  put d in queue
  + put e in queue
  take queue to c
  mark c 3
  put f in queue
  look a b c queue
  tell queue
step Turn back | Now the same map, with a stack in place of the queue.
  clear b c
  + take queue
  take queue
  + put c in pile
  take queue
  + put b in pile
  look pile a b c
  tell pile
step Deep | Depth-first takes the newest note, so it goes down past B at once. | One way to its end
  take pile to b
  mark b 2
  put e in pile
  + put d in pile
  take pile to d
  mark d 3
  take pile to e
  mark e 4
  look a b d e pile
  tell pile e
step Last | C has waited at the bottom of the stack all this time. | The oldest note comes last
  take pile to c
  mark c 5
  put f in pile
  take pile to f
  mark f 6
  look a c f pile
  tell pile
