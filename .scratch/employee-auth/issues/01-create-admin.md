# 01: Create an Admin from the command line

**What to build:** The operator runs `npm run admin:create`, enters a name, email and hidden password, and gets an active Admin in the database. This is how a new installation gets its first Admin and how it gets another one later. See the [spec](../spec.md), sections "Data model", "Passwords and input" and "Command line".

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] The project's first generated migration creates the Employees table with the fields in the spec, and email is unique.
- [ ] The command creates an Employee who is an Admin and is active.
- [ ] The password does not appear on screen while it is typed, and it cannot be passed as a command argument.
- [ ] The database contains a salted `scrypt` hash with its cost parameters, and never the raw password.
- [ ] The email is stored trimmed and lowercased; the name is stored trimmed.
- [ ] A taken email, in any letter case, makes the command exit with an error and change nothing.
- [ ] An invalid name, email or password length makes the command exit with an error and change nothing.
- [ ] Tests run the real migrations on an in-memory database and call the same function that the command uses.
- [ ] The hidden prompt is checked by hand, and the result is reported.
- [ ] No new packages are added.
- [ ] The README describes the command and the first-run order: migrations first, then the first Admin.
