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
