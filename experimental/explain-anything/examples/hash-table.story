title How a hash table finds a value fast
intro A hash table does not search for your key. It works out from the key which place to open, and looks only there.
hook The key itself says where to look.
bends Real tables have far more places and grow as they fill. A list in one place is one way to settle a collision.
mark github.com/localixai/plugins

plan
  . . table table
  . hash . .
  cat . dog .

things
  cat: cube "cat" | A key. The name you ask for.
  dog: cube "dog" silver later | Another key. It ends up in the same place.
  hash: chip "hash" | The hash function. It turns a key into a number.
  table: row 6 numbered | The table. Every place has a number, so any one opens at once.

step Compute | The hash function turns the key cat into a number: 2. | A key becomes a number
  send cat -> hash
  mark hash 2
  look cat hash
step Store | The number is the place. The key goes there with its value. | Kept together
  put "cat: 9" in table 2
  look table hash
step Find | To find cat, compute 2 again and open only that place. | No other place is opened
  send cat -> hash "cat"
  send hash -> table
  light table 2
step Collide | The key dog gives 2 as well, so both share the place. | A collision
  clear hash
  show dog
  send dog -> hash
  mark hash 2
  put "dog: 4" in table 2
  warn table 2
step Compare | Now a lookup compares the keys in that one place. | Two to compare, not all
  send cat -> hash
  light table 2
  look table
