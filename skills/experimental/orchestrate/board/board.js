#!/usr/bin/env node
// The orchestrator's one command. It writes to the board and never reads it.
//   board put <id> --kind merge|decide|plan|design|verify|access|fyi
//                  [--title --detail --recommendation --blocks --ticket URL --pr URL --thread ID]
//   board settle <id> [--answer "…"]     (a later put opens it again)
//   board say <id> "…"                   (a message on the card: what changed and why)
//   board drop <id>
//   board register [--title "…"]         (gives this session its tab; the title defaults to the thread's)
//   board unregister                     (removes the tab and keeps its cards; register or put brings it back)
//   board list                           (one line per open card; for after a compaction)
//   board serve                          (starts the board; the other commands start it when it is not running)
// The board is the one of the thread the command runs in; --board names another.
// The owner's answers go to --thread, which defaults to that thread too.
import { parseArgs } from "node:util";
import { spawn } from "node:child_process";
import { openSync, mkdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const usage =
  "usage: board put <id> --kind merge|decide|plan|design|verify|access|fyi [--title --detail --recommendation --blocks --ticket --pr --thread --board] | board settle <id> [--answer] | board say <id> '…' | board drop <id> | board register [--title] | board unregister | board list | board serve";
const options = ["kind", "title", "detail", "recommendation", "blocks", "ticket", "pr", "thread", "board", "answer"];
let args;
try {
  args = parseArgs({ allowPositionals: true, options: Object.fromEntries(options.map((k) => [k, { type: "string" }])) });
} catch (err) {
  console.error(`${err.message}\n${usage}`);
  process.exit(2);
}
const [verb, id, text] = args.positionals;
const folder = dirname(fileURLToPath(import.meta.url));
if (!existsSync(join(folder, "node_modules"))) {
  console.error(`failed: the board is not installed; run \`npm ci\` in ${folder}`);
  process.exit(1);
}
if (verb === "serve") await import("./server.js");
else if (!["put", "settle", "say", "drop", "register", "unregister", "list"].includes(verb) || (!id && ["put", "settle", "say", "drop"].includes(verb)) || (verb === "say" && !text)) {
  console.error(usage);
  process.exit(2);
} else {
  const here = process.env.T3CODE_THREAD_ID;
  const { board = here, answer, ...fields } = args.values;
  const body = { verb, id, board, defaultThread: here, ...(verb === "put" && fields), ...(verb === "register" && fields.title && { title: fields.title }), ...(verb === "settle" && answer && { answer }), ...(verb === "say" && { text }) };
  const send = () => fetch(`${process.env.BOARD_URL ?? "http://127.0.0.1:8792"}/api/command`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  let res = await send().catch(() => null);
  if (!res) {
    // Not running: start it in the background, logging to the data folder, and try again.
    const data = process.env.BOARD_DIR ?? join(process.env.HOME, ".orchestration-board");
    mkdirSync(data, { recursive: true });
    const log = openSync(join(data, "board.log"), "a");
    spawn(process.execPath, [fileURLToPath(import.meta.url), "serve"], { detached: true, stdio: ["ignore", log, log] }).unref();
    for (let i = 0; i < 40 && !res; i++) res = await new Promise((r) => setTimeout(r, 250)).then(send).catch(() => null);
  }
  process.stdout.write(res ? await res.text() : "failed: the board did not start; see ~/.orchestration-board/board.log\n");
  process.exit(res?.ok ? 0 : 1);
}
