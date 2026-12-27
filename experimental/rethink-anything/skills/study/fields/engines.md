# Engines: games, graphics, physics, simulation

## What limits it

A frame takes as long as its slowest side, the CPU or the GPU, and then one stage of that side. Players
feel the worst frames: measure the 99th percentile of frame time, not frames per second. For a
simulation, find how the step grows with the number of bodies and of contacts.

## Moves

- **question**: what cannot be seen is not drawn, what did not move is not simulated; far things are
  updated less often and in less detail; shadows and light are kept until something changes.
- **algorithm**: neighbours by a grid when things are of one size, by sorted intervals when they move
  little, by a tree when sizes differ (refit it, rebuild it seldom). More small steps instead of more
  solver iterations. Lights and decals listed by region of the screen.
- **data**: components in arrays, the fields a loop reads apart from the rest; geometry in small
  clusters that are culled whole; vertices packed; the world in tiles that stream.
- **system**: a graph of jobs instead of a thread for each subsystem; a fixed step for the simulation and
  frames drawn between two states; the GPU decides what to draw, so the CPU never touches each object.
- **runtime**: resolution and detail follow the time that is left; pipelines compiled before they are
  needed, since compiling in a frame is the usual stutter; hot variants specialised.
- **hardware**: vectors for culling and skinning; work that overlaps on the GPU; on tiled GPUs, passes
  merged so that the picture stays in tile memory.

## Judging it

No screen, a fixed step, a scripted input, a set number of frames. The answer is a checksum of the
world every few steps, or pictures compared by a `check` with an allowed error per pixel. The score is
the 99th percentile the program prints; the average is a limit. Scenarios: an empty scene, the crowd,
the camera that turns quickly.

## Traps

- Threads change the order of additions, and floating point then changes the world. Decide first
  whether runs have to be identical: replays and network play need it.
- Vertical sync, a frame limiter and heat hide or invent gains.
- A gain in the average can come with worse stutter.
