# Unpick

Build a cipher. Watch it come apart.

Open `index.html`. Tick some parts, put a key on each, and the page runs the
oldest attacks in cryptanalysis against whatever you just made and tells you,
in sentences, what it gives away.

There is no build, no dependency and no server. It is a folder of files, and
double clicking one of them is the whole setup.

## Why

Everybody who works with computers eventually has the same thought, and it is
a good thought: *what if I made my own encryption?*

Reading that it is a bad idea does not teach you anything. Watching your own
design fall apart in front of you does. So this lets you build the cipher, and
then it breaks it.

## What it does

You stack any of these, in any order, each with its own key:

| Stage | What it does |
| --- | --- |
| Shift every byte | Adds the same number to everything. The oldest idea there is. |
| Swap each byte for another | One fixed table. Every A becomes the same letter. |
| XOR with a repeating key | The key runs out and starts again, which is the problem. |
| Shuffle positions in each block | Moves bytes around without changing any of them. |
| Chain each block into the next | Mixes every block with the one before it. |

Then five attacks run on the result:

- **Index of coincidence.** How often two bytes match. Swapping every A for a
  Q does not change that, so this sees straight through any fixed table.
- **Commonest byte.** Whether one value takes far more than its share.
- **Repeated blocks.** Whether the same input block came out the same.
- **Key length.** Whether the repeats line up on a spacing, which splits the
  whole thing into that many small puzzles.
- **Change one bit.** Whether a single flipped bit of ciphertext moves a
  single bit of plaintext, which lets somebody edit your message without the
  key.

And a picture, which is the one you do not need a number to understand. Your
cipher is run over the pixels of an image. If you can still see what it was,
your cipher is drawing it for anybody who looks.

## The thing worth knowing

Nothing you can build here is safe, and that is not a limit of the page.

Every stage is a real idea that real ciphers use, and every one falls to an
attack older than anybody reading this. A cipher that holds up is one that
thousands of people have spent years failing to break. AES and ChaCha20 are
those, your browser already has both, and they cost nothing to use.

Build a cipher to learn how they fail. Use one somebody else has failed to
break for anything real.

## The tests

`tests/test.html` opens in a browser and runs everything. `tests/run.js`
runs the same list without one, which is what the workflow does. They load
the same `tests/tests.js`, so the two cannot drift apart.

Some of them exist to pin down things that surprised me. Chaining, for one,
hides repeats in ordinary text but still cycles every four blocks on strictly
alternating input, because each block is the running XOR of everything before
it. Real CBC survives that because there is a block cipher between the
chaining steps. There is none here, and the test says so.

The workflow also checks the two promises this README makes: that nothing in
the project reaches outside itself, and that there are no dependencies. Both
fail the build rather than the README quietly becoming untrue.

## Licence

MIT.
