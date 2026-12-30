# The one-line box's model

A small model that says what each word in a line is: title, day, time, place, who, or the start of a second event. It runs on the phone (`src/lib/tagger.js`). Plain code turns its answer into a date (`src/lib/understand.js`). When it isn't sure, the older rules in `src/lib/quick.js` decide.

It learns only from made-up sentences. To teach it something new, add the wording to `make-data.mjs`, then:

    pip install jax optax numpy wordfreq
    python3 model/words.py /tmp/words.json
    node model/make-data.mjs 160000 /tmp/data.jsonl /tmp/words.json
    python3 model/train.py /tmp/data.jsonl src/lib/weights.js 5 57
    npm test

Training takes about 6 minutes on an ordinary computer. The last number is `SHAPES` from `src/lib/tokens.js`. Lines it gets wrong belong in `lines.mjs`, so they stay fixed.
