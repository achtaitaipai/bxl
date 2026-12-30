# @repo/search

What lets the gallery be searched by what the drawings _show_: a small service
that turns words and drawings into vectors, so that « flag » finds a flag nobody
titled one.

It is the one part of this repository that is optional. `@repo/api` asks it when
`SEARCH_SERVICE_URL` is set, and searches titles alone when it is not, when the
service is down, and when it takes more than two seconds. Nothing else of the
site knows it exists.

## What it answers

Plain JSON over HTTP, on `SEARCH_PORT` (3002). It publishes no port in
production and checks no credentials: it is reachable by the API and by nothing
else.

| Request         | Takes                                                   | Answers                                 |
| --------------- | ------------------------------------------------------- | --------------------------------------- |
| `GET /health`   |                                                         | the model's version, or 503 without one |
| `POST /query`   | the query, the words of every title, whether to correct | the query as corrected, and its vector  |
| `POST /sprites` | up to 64 drawings and their titles                      | one vector and one bias for each        |

**It stores nothing.** Vectors are kept by `@repo/api` in `sprite_embedding`,
and so are the titles that keep a name from being corrected. Killing this process
loses nothing.

## How it works

- **The model** is [SigLIP 2](https://huggingface.co/google/siglip2-base-patch16-224),
  Apache 2.0, trained to put a picture and the words for it at the same place.
  It reads French and English alike.
- **A drawing is enlarged smoothly** before it is shown to the model, eight hard
  squares a side being recognised less often than the blur they make. See
  `src/picture.ts`.
- **Its title counts too.** Both are measured against a sample of ordinary words,
  so that a drawing a little like everything does not head every search, and
  added into one vector, the title for half as much. See `src/calibration.ts`.
- **A misspelt word is put back** into the nearest one that exists before the
  model sees it. See `src/spelling.ts`.

Memory shaped the rest, production having 1 GB for everything. The table of
200 MB the text half opens on is read from the disk one row at a time; the
tokenizer is written out by hand; and drawings are read in a process of their own
that exits after each batch, because only an exit gives the memory back.

## The model folder

About 390 MB, neither committed nor in the image. Written once, by:

```sh
uv run apps/search/scripts/export_model.py data/search-model
```

`data/search-model` is where this app looks in a checkout, and
`SEARCH_MODEL_DIR` says otherwise. To search by meaning locally, set
`SEARCH_SERVICE_URL="http://localhost:3002"` in `.env` and run `pnpm dev`: the
API reads every sprite on its first pass, a minute or two for a full gallery.
Putting it on the droplet is in `deploy/README.md`.

`words.json` in it is drawn from [wordfreq](https://github.com/rspeer/wordfreq)
by Robyn Speer, whose data is under CC BY-SA 4.0. It stays in that folder and out
of this repository; whoever hands the folder around hands that licence along.

**A changed export needs a new `VERSION`** in the script. It is stored with every
vector, and it is what makes the API read the whole gallery again rather than
compare numbers two models wrote. `TITLE_WEIGHT` is part of that name already.
