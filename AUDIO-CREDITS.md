# Audio credits

Every sound in the 3D world is original. None is a recording or a downloaded file: the code makes each one in the
browser with the Web Audio API (oscillators and filtered noise), written on 25 December 2026.

| Sound | How it is made | File |
| --- | --- | --- |
| Surf, wind, birds, crickets, the star chime, the cat's purr | Looped noise through low-pass filters; short chirps from oscillators | `components/world/sound.tsx` |
| Footsteps (marble, stone, carpet, wood, concrete, asphalt, grass, sand, gravel) | A burst of noise through a band-pass, low-pass or high-pass filter and a short falling sine for weight; gravel is four grains. Pitch and loudness vary at random, left and right feet differ slightly, running is louder and brighter | `components/world/sound-synth.ts`, `sound-surface.ts` |
| Engine (idle, revs, start and stop) | Sawtooth and square oscillators, an octave apart, through a low-pass filter that opens with speed | `components/world/sound-synth.ts`, `sound-mix.ts` |
| Electric motor | Sine and triangle whine that rises with speed, plus low-pass noise as road rumble; no idle | `components/world/sound-synth.ts` |
| Tyres, wind, brake squeal | Band-pass and high-pass noise growing with speed; a narrow resonant band plus a sine for the squeal | `components/world/sound-synth.ts` |
| Doors, kerb and crash thuds | Low-pass noise burst and a falling sine | `components/world/sound-synth.ts` |
| Horn | Two sawtooth tones (415 and 523 Hz) through a low-pass filter | `components/world/sound-synth.ts` |
| Passing traffic | A sawtooth hum with hiss, placed in space with a panner | `components/world/sound-synth.ts`, `sound-world.ts` |

If recorded samples are ever added, record here for each: its source, author, licence and URL.
