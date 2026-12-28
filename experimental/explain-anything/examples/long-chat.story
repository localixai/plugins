title Why a long chat costs more
intro A model keeps nothing between two requests. So each time you write, the whole conversation is sent again, and every answer makes it longer.
hook Every new answer reads the whole chat again.
mark github.com/localixai/plugins
bends The sizes are only for the picture. Text read from the cache costs less, but it is still read each time.

plan
  chat board
  chat model

things
  chat: stack rules ask tool:30 answer ask tool:46 answer ask tool:72 answer | The chat. Rules, your messages, answers and tool output, sent every time.
  board: screen bars big "Read for each answer" 0.16 0.3 0.46 0.6 0.78 1! 0.17* 0.2* | Reading. One bar for each answer: all that was read first.
  model: chip "model" | The model. It starts from nothing each time, so it reads it all.

step Ask | Your new message goes on top of everything said before. | One thin sheet more
  bars board 1
  + add chat
  look chat
step Read | To answer, the model reads the whole stack from the start. | From the bottom to the top
  scan chat
  + send chat -> model x4
  bars board 2
  look chat
  tell model
step Grow | Results pile up, and each answer has more to read. | The stack near its limit
  add chat 5
  + bars board 6
  + send chat -> model x7
  look chat
step Sum up | At the limit, all of it is pressed into one short summary. | One sheet instead of nine
  squash chat
step Go on | The next answers have little to read, until the stack grows again. | The bars start low again
  add chat
  send chat -> model x3
  + bars board 8
  look board
  tell board model
