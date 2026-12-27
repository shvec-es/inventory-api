import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { ZodError, z } from "zod";
import { loadConfig } from "./config.js";
import { openDatabase } from "./db/client.js";
import { createAdmin } from "./services/employee.service.js";

/** Asks one question in the terminal. A hidden answer is not shown while typed. */
async function ask(question: string, { hidden = false } = {}): Promise<string> {
  // Readline echoes typed characters to its output, so a hidden answer gets an
  // output that discards everything, and the question is printed separately.
  const discard = new Writable({
    write: (_chunk, _encoding, done) => done(),
  });
  const terminal = createInterface({
    input: process.stdin,
    output: hidden ? discard : process.stdout,
    terminal: true,
  });
  // Ctrl+C and Ctrl+D close the interface but leave the question pending.
  const cancel = new AbortController();
  terminal.once("close", () => cancel.abort());
  try {
    if (hidden) {
      process.stdout.write(question);
    }
    return await terminal.question(hidden ? "" : question, {
      signal: cancel.signal,
    });
  } catch (error) {
    throw cancel.signal.aborted ? new Error("Cancelled") : error;
  } finally {
    // Readline did not print the line break in these cases.
    if (hidden || cancel.signal.aborted) {
      process.stdout.write("\n");
    }
    terminal.close();
  }
}

async function run(): Promise<void> {
  if (process.argv.length > 2) {
    throw new Error("This command takes no arguments; it asks for each value");
  }
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error("This command needs an interactive terminal");
  }
  const { databasePath } = loadConfig(process.env);

  const name = await ask("Name: ");
  const email = await ask("Email: ");
  const password = await ask("Password (hidden, 12 to 128 characters): ", {
    hidden: true,
  });

  const db = openDatabase(databasePath);
  try {
    const admin = await createAdmin(db, { name, email, password });
    console.log(`Admin ${admin.email} created in ${databasePath}`);
  } finally {
    db.$client.close();
  }
}

function describeError(error: unknown): string {
  if (error instanceof ZodError) {
    return z.prettifyError(error);
  }
  const message = error instanceof Error ? error.message : String(error);
  return message.includes("no such table")
    ? `${message}. Apply the migrations first: npm run db:migrate`
    : message;
}

try {
  await run();
} catch (error) {
  console.error(`No Admin was created.\n${describeError(error)}`);
  process.exitCode = 1;
}
