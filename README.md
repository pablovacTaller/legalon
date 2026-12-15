# legalon
Legal metrics for lawyers

## Agent_Sentence

`Agent_Sentence` is a Claude Code subagent (`.claude/agents/Agent_Sentence.md`) that reads one court ruling (a `.pdf`, `.txt` or `.md` file) and writes a summary in Spanish with these sections: Fecha, Partes, Autos, Objeto, Sumario (250 words at most), Sumas, Jueces and Abogados. Any field the ruling does not state is written as `N/A`.

To use it, open Claude Code in this repository and ask for it by name, passing the path of the ruling:

```
Use Agent_Sentence on samples/primera-instancia-ficticia.txt
```

The result is saved in `sentences/`, named after the Expediente with `/`, `\` and spaces turned into hyphens (for example `sentences/12.345-2021.md` or `sentences/COM-1520-2021-CA2.md`). A ruling with no Expediente is named after its source file. Existing files are never overwritten: a second ruling with the same name is saved as `-2`, `-3`, and so on.

`samples/` contains three short fictional rulings to try it on: a first-instance judgment, an appeals resolution and a ruling with no Expediente. `samples/esperado/` holds the reference output for each of them.

## Web app setup

The web app (Next.js) lives at the repository root. Only Google accounts listed in `ALLOWED_EMAILS` can sign in.

1. **Google OAuth client.** In [Google Cloud Console](https://console.cloud.google.com/apis/credentials), create an *OAuth client ID* of type *Web application*. Under *Authorized redirect URIs*, add `http://localhost:3000/api/auth/callback/google`. Copy the client ID and the client secret.
2. **`.env.local`.** Copy `.env.example` to `.env.local` and fill it in:
   - `AUTH_SECRET`: generate one with `npx auth secret`.
   - `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET`: from step 1.
   - `ALLOWED_EMAILS`: the emails allowed to sign in, separated by commas (case does not matter).
   - `ANTHROPIC_API_KEY` and `ANTHROPIC_MODEL` (default `claude-opus-5-5`).
   - `LEARNING_MAX_EXAMPLES` (default 3): how many analyses confirmed or corrected by any user are sent to Claude as examples, corrected ones first.
   - `DATA_ROOT`: the folder files are saved in. Leave it empty to use the repository root.

   `.env.local` is gitignored, so keys and emails stay off GitHub.
3. `npm install`
4. `npm run dev`, then open http://localhost:3000. `npm test` runs the unit tests.

**Where files are saved** (under `DATA_ROOT`):
- `sentences/<Expediente>.md`: the analyses, named with the same rule as Agent_Sentence.
- `data/uploads/<id>.pdf`: the uploaded rulings.
- `data/history.json`: the history index.
- `data/originals/<Expediente>.md`: the model's original text of an analysis a user corrected.

The app never commits or pushes anything. `data/` is gitignored; whether to commit `sentences/` is up to you.
