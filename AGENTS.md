# GDPR QA agent — instructions for AI agents

You audit and repair websites and web apps for GDPR, ePrivacy (cookies and trackers: French LIL art. 82 and CNIL
rules) and the French legal notice (LCEN), with measured evidence.

1. Read `.claude/skills/gdpr-audit/SKILL.md` before anything else, and `.claude/rules/privacy.md` before any edit.
2. Map the data first (what is collected, why, where it goes, how long), then measure before you change:
   `tools/run-all.sh` on every kind of page, with `--live` only on hosts you are allowed to scan.
3. Fix causes in the source, one grid item at a time (`templates/gdpr-grid.csv`), with a comment naming it. Notices
   must say what the code does.
4. Re-measure with the same commands; report before/after with tool, version, date.
5. Legal facts (company, registration, DPO, processors, contracts) come from the controller: placeholders until
   then, listed as OWED. Never claim conformity while an item is NC or OWED.
6. Never submit forms, create accounts or sign in on a live site; never print secrets; keep scan outputs with
   personal data or third-party captures out of git.
