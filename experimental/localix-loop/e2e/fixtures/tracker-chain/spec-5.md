# Tracker

A small issue tracker for a team: a backend with a JSON API and a web page that uses it, on Bun,
in this folder.

## Running

- `bun install` (if there are dependencies), then `bun run start` starts the app.
- It listens on the port in `PORT` (default 3000) and keeps its data in the folder `DATA_DIR`
  (default `./data`, created when missing). Everything survives a restart.
- No database server, no build step the person has to run by hand.

## Conventions

- Every request and response body is JSON, except `DELETE` answers (`204`, no body), the CSV
  export and the CSV import's request body. An error is `{ "error": "<message>" }` with the status below.
- A body that is not valid JSON is `400`. A field of the wrong type is `400`.
- Any path under `/api/` that is not listed here is `404`.
- Times are ISO 8601 strings.

## Accounts and sessions

| Request | Answer |
| --- | --- |
| `POST /api/signup` `{ "email", "password", "name" }` | `201`, the user `{ "id", "email", "name" }`, and signed in (as login) |
| `POST /api/login` `{ "email", "password" }` | `200`, the user, and a cookie `session` (HttpOnly) |
| `POST /api/logout` | `204`; the session no longer works |
| `GET /api/me` | `200`, the user signed in |

- An email is valid when it has one `@` with text on both sides and a `.` after it; it is stored in
  lower case, and a second account with the same email is `409`. A password has at least 8
  characters. A name is trimmed and is 1 to 60 characters. Otherwise `400`.
- A wrong email or password is `401`.
- Every other route needs a session: without one it is `401`.
- A password is never returned, and never stored as it was typed: store a hash
  (`Bun.password` will do).

## Projects

A project is `{ "id", "name", "key", "ownerId", "members": [userId, ...], "archived": false }`;
the owner is a member.

| Request | Answer |
| --- | --- |
| `POST /api/projects` `{ "name", "key" }` | `201`, the project, owned by the user |
| `GET /api/projects` | `200`, the projects the user is a member of |
| `POST /api/projects/:id/members` `{ "email" }` | `200`, the project with that user added |
| `POST /api/projects/:id/archive`, `POST /api/projects/:id/unarchive` | `200`, the project with `archived` set |
| `GET /api/projects/:id/stats` | `200`, `{ "todo", "doing", "review", "done", "byPriority": { "low", "medium", "high" } }`, counts of its issues |
| `GET /api/projects/:id/export.csv` | `200`, `text/csv`, every issue of the project |
| `POST /api/projects/:id/import` with a CSV body (`text/csv`) | `201`, `{ "created": n, "keys": [...] }` |

- A name is 1 to 80 characters. A key is 2 to 5 capital letters (`A` to `Z`), unique across the
  tracker (`409`). Otherwise `400`.
- Only the owner adds members (`403`); an email without an account is `404`; adding a member twice
  changes nothing.
- Only the owner archives or unarchives (`403`). An archived project is read-only: every change
  under it is `409`, making, changing or deleting an issue, a comment, a member, while everything
  that reads still works, the export too. `GET /api/projects` leaves archived projects out, and
  `GET /api/projects?archived=true` lists only the archived ones.
- A project the user is not a member of is `404`, for every route under it and for its issues:
  nobody learns it exists.
- The export's first line is `key,title,status,priority,assignee,labels,due`, then one line per
  issue in the order of their numbers; `assignee` is the assignee's email or empty, `labels` are
  joined with `;`, `due` is the due date or empty. A field with a comma, a quote or a line break is
  quoted, with quotes doubled.
- The import reads the export's format without `key`: its first line is exactly
  `title,status,priority,assignee,labels,due`, then one issue per line, quoted as the export
  quotes. `assignee` is a member's email or empty, `labels` are joined with `;` (empty for none),
  `due` is a date or empty, `status` is any of the four. The issues are made in the order of the
  lines, numbered on from the project's last number, by the user who imports, each with one
  `created` activity entry. It is all or nothing: when any line would not make a valid issue, or
  the first line is not the header, the answer is `400` with `{ "error", "line" }` (the number of
  the first bad line; the header is line 1) and no issue is made. Any member may import, and an
  archived project's import is `409`.

## Issues

An issue is `{ "id", "key", "number", "projectId", "title", "description", "status", "priority",
"labels", "assigneeId", "dueDate", "reporterId", "createdAt", "updatedAt" }`.

| Request | Answer |
| --- | --- |
| `POST /api/projects/:id/issues` `{ "title", "description"?, "priority"?, "labels"?, "assigneeId"?, "dueDate"? }` | `201`, the issue |
| `GET /api/projects/:id/issues` | `200`, `{ "items": [...], "total": n }` |
| `GET /api/issues/:key` | `200`, the issue |
| `PATCH /api/issues/:key` with any of `title`, `description`, `priority`, `labels`, `assigneeId`, `dueDate`, `status` | `200`, the changed issue |
| `DELETE /api/issues/:key` | `204` |

- Issues of a project are numbered 1, 2, 3 … in the order they are made, and never reused; the
  key is the project's key, a hyphen and the number: `WEB-3`.
- A title is trimmed and is 1 to 120 characters; a description is at most 5000 (default `""`);
  `priority` is `low`, `medium` (the default) or `high`; `labels` is a list of up to 10 distinct
  strings of 1 to 20 characters (default `[]`); `assigneeId` is a member of the project or `null`
  (the default); `dueDate` is a real calendar date written `YYYY-MM-DD` (`2026-02-30` is not one)
  or `null` (the default). Otherwise `400`.
- `status` is `todo`, `doing`, `review` or `done`; a new issue's is `todo`. Status moves only
  `todo → doing`, `doing → review`, `review → done`, `review → doing`, `doing → todo` and
  `done → review`; any other change of status is `409`, and a status not in that list is `400`.
- `updatedAt` changes on every successful `PATCH`.
- Only the issue's reporter or the project's owner deletes it (`403` for other members).
- The list takes these query parameters, all optional and combined:
  - `status`: one status; `label`: issues with that label; `assignee`: `me` or a user's id;
  - `q`: text found in the title or the description, ignoring case;
  - `overdue=true`: issues whose `dueDate` is before today and whose status is not `done`. Today
    is the date in the request header `X-Today` (`YYYY-MM-DD`) when there is one, otherwise the
    server's local date;
  - `sort`: `-created` (newest first, the default), `created`, `priority` (high, then medium,
    then low; newest first within one priority), or `due` (the earliest due date first, issues
    without one last; newest first within one date);
  - `limit` (default 20, at most 100) and `offset` (default 0). `total` counts every match, not
    only the page.

## Comments and activity

| Request | Answer |
| --- | --- |
| `POST /api/issues/:key/comments` `{ "body" }` | `201`, `{ "id", "issueId", "authorId", "body", "createdAt" }` |
| `GET /api/issues/:key/comments` | `200`, the comments, oldest first |
| `GET /api/issues/:key/activity` | `200`, what happened to the issue, oldest first |

- A body is trimmed and is 1 to 2000 characters, otherwise `400`.
- Activity entries are `{ "type", "userId", "at", ... }`: `created` when it is made; `status` with
  `from` and `to` on a change of status; `assigned` with `to` (a user's id or `null`) on a change
  of assignee; `commented` on a new comment.

## The page

`GET /` serves the page. It works without reloading:

- Signed out, it shows a form `#login` (inputs `#login-email`, `#login-password`) and a form
  `#signup` (inputs `#signup-name`, `#signup-email`, `#signup-password`). Submitting either signs
  in and shows the app.
- Signed in, it shows the user's name in `#user-name` and a button `#logout` that signs out and
  shows the forms again.
- A `<select id="project">` lists the user's projects (option values are project ids); a form
  `#new-project` (inputs `#project-name`, `#project-key`) makes a project and selects it.
- The selected project's board has four columns, elements with `data-status="todo"`,
  `data-status="doing"`, `data-status="review"` and `data-status="done"`. Each issue is an element with the attribute
  `data-issue-key` set to its key, inside its status's column, showing its title in an element
  with the class `issue-title`.
- A form `#new-issue` (input `#issue-title`) adds an issue to `todo`.
- Each issue has a button `.move-next` (`todo → doing → review → done`) and a button `.move-back`
  (`done → review → doing → todo`); a move that is not allowed does nothing.
- Clicking an issue's `.issue-title` opens `#issue-detail`, which shows the issue's comments, each
  an element with the class `comment`, and a form `#comment-form` (textarea `#comment-body`) that
  adds one.
- An input `#filter` shows only the issues whose title contains what is typed, ignoring case.
- Everything people typed is shown as text, never as HTML: a title such as `<b>x</b>` shows those
  characters. Comments alone have three marks: `**bold**` shows as bold (`<strong>`), `` `code` ``
  as code (`<code>`), and `[text](url)` as a link (`<a>`) to that url, but only when the url
  starts with `http://` or `https://`; any other link is shown as the text it was. The API keeps
  and returns comment bodies exactly as written.
