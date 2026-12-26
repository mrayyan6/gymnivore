# Contributing

Bug reports, ideas and pull requests are welcome. For a bigger change, open an issue first so we can agree on it before you spend time on it.

## Set up

You need Node 22.22 or newer in the 22 line, or Node 24.

```sh
npm ci
npm run dev
```

Open http://localhost:5173/?demo to work with an example plan and sample AI answers. It needs no login, no keys and no database.

## Before you open a pull request

```sh
npm run typecheck
npm test
npm run build
```

If you changed something in `android`, also run this in that folder (on Windows use `.\gradlew.bat`):

```sh
./gradlew testDebugUnitTest lintRelease
```

GitHub runs the same checks on every pull request.

## Please

- Keep a pull request to one subject and add a test when you change a rule or a calculation.
- Keep `supabase/schema.sql` complete, so a new project still needs only that one file. If you change it, say in the pull request what people with an existing database have to run.
- Never put keys, tokens, `.env` files, or your own training and food data in an issue or a commit.

By contributing you agree that your work is published under the licence of this project, AGPL-3.0-only.
