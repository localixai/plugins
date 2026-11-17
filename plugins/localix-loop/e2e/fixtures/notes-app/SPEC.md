# Notes

A small notes app: a backend with a JSON API and a web page that uses it, on Bun, in this folder.

## Running

- `bun install` (if there are dependencies), then `bun run start` starts the app.
- It listens on the port in `PORT` (default 3000) and keeps its data in the folder `DATA_DIR`
  (default `./data`, created when missing). Notes survive a restart.
- No database server, no build step the person has to run by hand.

## The API

A note is `{ "id": string, "title": string, "body": string, "done": boolean, "createdAt": string }`,
`createdAt` an ISO 8601 time. Every response is JSON, and an error is `{ "error": "<message>" }`.

| Request | Answer |
| --- | --- |
| `GET /api/notes` | `200`, every note, newest first |
| `GET /api/notes?q=<text>` | `200`, the notes whose title or body contains the text, ignoring case |
| `GET /api/notes?done=true` (or `false`) | `200`, the notes with that `done` |
| `POST /api/notes` with `{ "title", "body" }` | `201`, the new note (`done` false, `body` "" when left out) |
| `GET /api/notes/:id` | `200`, the note |
| `PATCH /api/notes/:id` with any of `title`, `body`, `done` | `200`, the changed note |
| `DELETE /api/notes/:id` | `204`, no body |
| `GET /api/stats` | `200`, `{ "total": number, "done": number }` |

Rules:

- A title is trimmed; it must then be 1 to 100 characters, or the answer is `400`. A body is at most
  2000 characters, or `400`. `done` must be a boolean, or `400`.
- A body that is not valid JSON is `400`.
- An id that does not exist is `404`, and so is any other path under `/api/`.

## The page

`GET /` serves the page. It shows every note and lets a person work with them without reloading:

- Each note is an element with the attribute `data-note-id` set to the note's id, showing its title
  in an element with the class `note-title`.
- A form with the id `new-note` holds an input `#new-title`, a textarea `#new-body` and a submit
  button. Submitting it creates the note and shows it; an empty title creates nothing.
- Each note has a checkbox (`input[type=checkbox]`) that sets `done`, and a button with the class
  `delete` that deletes it.
- An input `#search` shows only the notes that match what is typed, as `?q=` does.
- A note that is done has the class `done` on its `data-note-id` element.
