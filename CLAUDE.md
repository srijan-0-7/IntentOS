# Standing instruction from the user

**The bible library is the source of truth for every command, task, plan, fix and execution of game, film and scene work.**
Library: `C:\scene-test\library\The-Last-Metre\` (read `START.md` first). Ask it with `python C:\scene-test\jets\devlog.py ask "words"`, open records with `devlog.py open ID`.

1. Before making or changing anything, look it up and open the full record or chapter. Do this before the first version, not after a complaint.
2. Follow the row: its test, its fix, its fallback, its last resort. Do not invent numbers or make own decisions.
3. If the library has no answer, use its own fallback (START.md step 6: open a case, research, test, `learn`). Tell the user about every assumption.
4. Log each change with its record: `devlog.py note what= why= record= before= after= verdict= evidence=`.
5. The user should never have to repeat this. Aim past the last passed version, at finished studio quality; do not just return to it.

## Context & Session Hygiene

Prevent context rot and bloat proactively during long sessions:

1. **Delegate heavy exploration:** Do not dump large file searches, full logs, or broad codebase audits into the main thread. Use subagents/helper tasks for noisy exploration and return only concise findings, exact file paths, and line numbers.
2. **Keep tool outputs lean:** Read targeted line ranges instead of entire large files. Summarize verbose test or build outputs down to the root error and failing test names.
3. **Checkpoint before rot sets in:** Watch for signs of context bloat—long multi-step debug loops, repeated file re-reads, or shifting to a new task/subtask. When this happens, pause and proactively warn me before continuing.
4. **Write a handoff before resets:** When suggesting a reset (`/clear`) or compaction (`/compact`), first offer to write or update a concise `HANDOFF.md` (under 150 lines) containing:
   - **Goal & Current Status:** What is completed and verified.
   - **Active State:** Exact modified files, current branch/commit, and any failing tests or errors.
   - **Key Decisions & Dead Ends:** What was ruled out so it is not repeated.
   - **Immediate Next Step:** The exact first action to take in the fresh session.
5. **Verify against ground truth:** After a reset or compaction, trust current files, `git diff`, and fresh test runs over earlier summaries.
