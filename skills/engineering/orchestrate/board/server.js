// The orchestration board: a tab per orchestrator session, its items kept as markdown
// files and shown live. The owner's answer on a card goes into the item's T3 Code
// thread, and the reply comes back onto the card.
//
//   ~/.orchestration-board/<board>/_board.md   the session's title and thread
//   ~/.orchestration-board/<board>/<item>.md   one item: frontmatter (Obsidian properties), detail, ## Conversation
//   ~/.orchestration-board/.secrets/           the T3 Code sign-in, readable by this user only
import { Hono } from "hono";
import { serve } from "@hono/node-server";
import { streamSSE } from "hono/streaming";
import matter from "gray-matter";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkBreaks from "remark-breaks";
import remarkRehype from "remark-rehype";
import rehypeSanitize from "rehype-sanitize";
import rehypeShiki from "@shikijs/rehype";
import rehypeStringify from "rehype-stringify";
import { visit } from "unist-util-visit";
import fs from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { createT3 } from "./t3.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const DATA = process.env.BOARD_DIR ?? join(process.env.HOME, ".orchestration-board");
const t3 = createT3({
  url: process.env.T3_MCP_URL,
  credentials: join(DATA, ".secrets", "t3-oauth.json"),
  environmentId: fs.readFileSync(`${process.env.HOME}/.t3/userdata/environment-id`, "utf8").trim(),
});
const now = () => new Date().toISOString();

// ---- the item format agreed with the orchestrate skill ----
const KINDS = ["merge", "decide", "plan", "design", "verify", "access", "fyi"];
const FIELDS = ["kind", "title", "status", "recommendation", "blocks", "answer", "thread", "ticket", "pr", "created", "opened", "updated"];
const line = (s) => s.replace(/\s+/g, " ").trim();
const cut = (s, n, name) => (s.length > n ? [s.slice(0, n - 1).trimEnd() + "…", `${name} cut to ${n} characters`] : [s]);
const LIMITS = {
  title: (s) => cut(line(s), 80, "title"),
  recommendation: (s) => cut(line(s), 160, "recommendation"),
  blocks: (s) => cut(line(s), 160, "blocks"),
  detail: (s) => {
    const words = s.trim().split(/\s+/);
    return words.length > 100 ? [words.slice(0, 100).join(" ") + " …", "detail cut to 100 words"] : [s.trim()];
  },
};

// ---- markdown as T3 Code renders chat: GFM, sanitized, code by shiki; user text keeps line breaks ----
const links = (fix) => () => (tree) => visit(tree, "element", (n) => n.tagName === "a" && fix(n.properties));
const markdown = (user) =>
  unified()
    .use(remarkParse)
    .use(remarkGfm, user ? { singleTilde: false } : {})
    .use(user ? [remarkBreaks] : [])
    .use(remarkRehype)
    .use(links((p) => { // t3-thread:// links only work inside T3 Code
      const m = /^t3-thread:\/\/v2\/[^/]+\/(.+)$/.exec(p.href ?? "");
      if (m) p.href = t3.link(m[1]);
    }))
    .use(rehypeSanitize)
    .use(links((p) => /^https?:/.test(p.href ?? "") && Object.assign(p, { target: "_blank", rel: "noopener noreferrer" })))
    .use(rehypeShiki, { themes: { light: "github-light", dark: "github-dark" }, lazy: true, fallbackLanguage: "text", onError() {} })
    .use(rehypeStringify);
const renderers = [markdown(false), markdown(true)];
const rendered = new Map();
const render = (text, user) => {
  const key = +user + text;
  if (!rendered.has(key)) rendered.set(key, renderers[+user].process(text).then(String));
  return rendered.get(key);
};

// ---- one item file <-> one item ----
const MARK = /<!-- board-(message|reply|note) (\{.*?\}) -->\n/g;
const CONVO = "\n## Conversation\n";
const stamp = (t) => t.slice(0, 16).replace("T", " ");

function parse(path) {
  const { data, content } = matter(fs.readFileSync(path, "utf8"));
  const it = { id: String(data.id ?? path.split(/[\\/]/).pop().slice(0, -3)), messages: [] };
  for (const f of FIELDS) if (data[f] != null) it[f] = data[f] instanceof Date ? data[f].toISOString() : String(data[f]);
  it.status = it.status === "settled" ? "settled" : "open";
  it.created ??= fs.statSync(path).birthtime.toISOString();
  it.opened ??= it.created;
  const at = content.indexOf(CONVO);
  it.detail = (at < 0 ? content : content.slice(0, at)).trim() || undefined;
  const parts = at < 0 ? [] : content.slice(at + CONVO.length).split(MARK); // [before, kind, json, text, kind, json, text, …]
  for (let i = 1; i + 2 < parts.length; i += 3) {
    const meta = JSON.parse(parts[i + 1]);
    const text = parts[i + 2].replace(/^\*\*[^*]+\*\*[^\n]*\n\n?/, "").trim();
    if (parts[i] === "message") it.messages.push({ ...meta, text });
    else if (parts[i] === "note") it.messages.push({ ...meta, text, note: true });
    else Object.assign(it.messages.find((m) => m.id === meta.for) ?? {}, { reply: text, repliedAt: meta.at });
  }
  return it;
}

function format(it) {
  const data = { id: it.id };
  for (const f of FIELDS) if (it[f]) data[f] = it[f];
  let body = it.detail ? `${it.detail}\n` : "";
  if (it.messages.length) body += CONVO;
  for (const { text, reply, repliedAt, note, ...meta } of it.messages) {
    if (note) { body += `\n<!-- board-note ${JSON.stringify(meta)} -->\n**Orchestrator** · ${stamp(meta.at)}\n\n${text}\n`; continue; }
    body += `\n<!-- board-message ${JSON.stringify(meta)} -->\n**You** · ${stamp(meta.at)}\n\n${text}\n`;
    if (reply != null) body += `\n<!-- board-reply ${JSON.stringify({ for: meta.id, at: repliedAt })} -->\n**Reply** · ${stamp(repliedAt ?? meta.at)}\n\n${reply}\n`;
  }
  return matter.stringify(body, data);
}

const write = (path, text) => {
  fs.mkdirSync(dirname(path), { recursive: true });
  fs.writeFileSync(`${path}.tmp`, text);
  fs.renameSync(`${path}.tmp`, path);
};

// ---- the boards, read from disk ----
const boards = new Map(); // folder -> { id, title, thread, items: Map }
function load(folder) {
  const dir = join(DATA, folder);
  if (!fs.existsSync(dir)) return boards.delete(folder);
  let meta = {};
  try { meta = matter(fs.readFileSync(join(dir, "_board.md"), "utf8")).data; } catch {}
  const items = new Map();
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".md") && f !== "_board.md"))
    try { const it = parse(join(dir, f)); items.set(it.id, it); } catch (err) { console.error(`skipped ${folder}/${f}: ${err.message}`); }
  boards.set(folder, { id: folder, title: String(meta.title ?? folder), thread: meta.thread ? String(meta.thread) : null, created: meta.created, unregistered: !!meta.unregistered, items });
}
fs.mkdirSync(DATA, { recursive: true });
for (const d of fs.readdirSync(DATA, { withFileTypes: true })) if (d.isDirectory() && !d.name.startsWith(".")) load(d.name);

// Edits from outside (Obsidian, an editor) show up live. Hidden folders such as .obsidian are skipped.
const settling = new Map();
fs.watch(DATA, { recursive: true }, (_event, name) => {
  const folder = name?.split(/[\\/]/)[0];
  if (!folder || folder.startsWith(".") || name.endsWith(".tmp")) return;
  if (fs.statSync(join(DATA, folder), { throwIfNoEntry: false })?.isFile()) return; // board.log and other files
  clearTimeout(settling.get(folder));
  settling.set(folder, setTimeout(() => { load(folder); broadcast(folder); }, 150));
});

// Changes one item under a fresh read of its file, so an edit made meanwhile is kept.
// Changes to one file run in order. change() returns the item, null to delete, or nothing.
const queues = new Map();
function edit(folder, id, change) {
  const path = join(DATA, folder, `${String(id).replace(/[^\w.-]/g, "_")}.md`);
  const run = (queues.get(path) ?? Promise.resolve()).then(() => {
    const next = change(fs.existsSync(path) ? parse(path) : null);
    if (next === null) fs.rmSync(path, { force: true });
    else if (next) write(path, format(next));
    load(folder);
    broadcast(folder);
    return next;
  });
  queues.set(path, run.catch(() => {}));
  return run;
}

// A board's own file: its title, its orchestrator's thread, and whether it is unregistered.
function saveBoard(folder, meta) {
  write(join(DATA, folder, "_board.md"), matter.stringify("", Object.fromEntries(Object.entries(meta).filter(([, v]) => v))));
  load(folder);
  broadcast(folder);
  return boards.get(folder);
}

// A board is found by its folder or by its orchestrator's thread (registered or not), else made, named after that thread.
const making = new Map();
function boardFor(ref) {
  if (!ref) return null;
  const found = boards.get(ref) ?? [...boards.values()].find((b) => b.thread === ref);
  if (found) return found;
  if (!making.has(ref)) making.set(ref, (async () => {
    const title = (await t3.title(ref).catch(() => null)) ?? ref;
    const slug = title.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "board";
    let folder = slug;
    for (let n = 2; fs.existsSync(join(DATA, folder)); n++) folder = `${slug}-${n}`;
    making.delete(ref);
    return saveBoard(folder, { title, thread: ref, created: now() });
  })());
  return making.get(ref);
}

// ---- live updates ----
const listeners = new Set();
const view = async (b) => ({
  id: b.id,
  title: b.title,
  threadLink: b.thread && t3.link(b.thread),
  items: await Promise.all([...b.items.values()].map(async (it) => ({
    ...it,
    threadLink: it.thread && t3.link(it.thread),
    messages: await Promise.all(it.messages.map(async (m) => ({
      ...m,
      html: await render(m.text, !m.note),
      replyHtml: m.reply == null ? undefined : await render(m.reply, false),
    }))),
  }))),
});
async function broadcast(folder) {
  const b = boards.get(folder);
  const data = JSON.stringify(b && !b.unregistered ? await view(b) : { id: folder, removed: true });
  for (const send of listeners) send(data);
}

// ---- the owner's words go into the item's thread; the reply comes back to the card ----
const setMessage = (folder, id, msgId, patch) =>
  edit(folder, id, (it) => {
    const m = it?.messages.find((x) => x.id === msgId);
    if (m) return Object.assign(it, { updated: now() }, { messages: it.messages.map((x) => (x === m ? { ...m, ...patch } : x)) });
  });
async function deliver(folder, id, msgId) {
  const it = boards.get(folder)?.items.get(id);
  const m = it?.messages.find((x) => x.id === msgId);
  if (!m) return;
  try {
    const sent = m.sent ?? (await t3.send(it.thread, `[Orchestration board · ${id}]\n${m.text}`, m.id));
    if (!m.sent) await setMessage(folder, id, msgId, { sent, status: "waiting" });
    const reply = await t3.reply(it.thread, sent);
    await setMessage(folder, id, msgId, { reply: reply ?? "", repliedAt: now(), status: "replied" });
  } catch (err) {
    await setMessage(folder, id, msgId, { status: "failed", error: err.message });
  }
}

const PORT = Number(process.env.BOARD_PORT ?? 8792);
const app = new Hono();
// Writes must be JSON. A page of another site, open in the user's browser, cannot send JSON here,
// so it cannot post a card or answer one as the user.
app.post("*", (c, next) => (c.req.header("content-type")?.startsWith("application/json") ? next() : c.text("failed: send JSON\n", 415)));
app.get("/", (c) => c.html(fs.readFileSync(join(HERE, "page.html"), "utf8")));
app.get("/api/boards", async (c) => c.json(await Promise.all([...boards.values()].filter((b) => !b.unregistered).map(view))));
app.get("/events", (c) =>
  streamSSE(c, async (stream) => {
    const send = (data) => stream.writeSSE({ event: "board", data });
    listeners.add(send);
    stream.onAbort(() => listeners.delete(send));
    while (!stream.aborted) {
      await stream.writeSSE({ event: "ping", data: "" });
      await stream.sleep(25_000);
    }
  }),
);

// put, settle or drop one item, from the orchestrator's command or the page. Answers in one line.
app.post("/api/command", async (c) => {
  const { verb, board: ref, id: rawId, defaultThread, answer, ...fields } = await c.req.json();
  const id = String(rawId ?? "");
  const fail = (why, code = 400) => c.text(`failed: ${why}\n`, code);
  if (!["put", "settle", "say", "drop", "register", "unregister", "list"].includes(verb)) return fail("unknown command");
  // After a compaction: one line per open card, with the owner's last words on it.
  if (verb === "list") {
    const b = boards.get(ref) ?? [...boards.values()].find((x) => x.thread === ref);
    const open = [...(b?.items.values() ?? [])].filter((it) => it.status === "open").sort((x, y) => x.opened.localeCompare(y.opened));
    return c.text(open.length ? open.map((it) => [
      `${it.id} · ${it.kind} · ${it.title ?? ""}`,
      it.blocks && `blocks: ${it.blocks}`,
      it.messages.some((m) => !m.note) && `owner wrote: "${line(it.messages.findLast((m) => !m.note).text).slice(0, 120)}"`,
    ].filter(Boolean).join(" · ")).join("\n") + "\n" : "no open cards\n");
  }
  const found = await boardFor(ref);
  if (!found) return fail("no board; run it in a T3 Code thread or pass --board");
  const keep = { title: found.title, thread: found.thread, created: found.created };
  // A session's board leaves the page when it unregisters and comes back as it was when it registers or posts again.
  if (verb === "unregister") {
    saveBoard(found.id, { ...keep, unregistered: now() });
    return c.text(`unregistered ${found.title}\n`);
  }
  const b = found.unregistered || (verb === "register" && fields.title) ? saveBoard(found.id, { ...keep, ...(fields.title && { title: line(fields.title) }) }) : found;
  if (verb === "register") return c.text(`registered ${b.title}, on http://127.0.0.1:${PORT}\n`);
  if (!id) return fail("no item id");
  const old = b.items.get(id);
  if (!old && verb !== "put") return fail(`no item ${id}`, 404);
  if (verb === "drop") {
    await edit(b.id, id, () => null);
    return c.text(`dropped ${id}\n`);
  }
  // The orchestrator's own message on the card: what changed and why. The card's fields stay as they are.
  if (verb === "say") {
    if (typeof fields.text !== "string" || !fields.text.trim()) return fail("nothing to say");
    const [text, note] = cut(line(fields.text), 400, "message");
    await edit(b.id, id, (it) => Object.assign(it, { updated: now(), messages: [...it.messages, { id: randomUUID(), at: now(), note: true, text }] }));
    return c.text(`ok ${id}${note ? ` (${note})` : ""}\n`);
  }
  const kind = fields.kind?.trim().toLowerCase();
  if (kind && !KINDS.includes(kind)) return fail(`unknown kind "${fields.kind}", use one of ${KINDS.join(", ")}`);
  if (!old && !kind) return fail(`a new item needs --kind, one of ${KINDS.join(", ")}`);
  if (kind && old?.kind && old.kind !== kind) return fail(`${id} is a ${old.kind}; a card never changes kind, post a new id`);
  const patch = kind ? { kind } : {};
  const notes = [];
  for (const f of ["title", "detail", "recommendation", "blocks", "thread", "ticket", "pr"]) {
    if (typeof fields[f] !== "string") continue;
    const [value, note] = LIMITS[f]?.(fields[f]) ?? [fields[f]];
    patch[f] = value;
    if (note) notes.push(note);
  }
  if (verb === "settle" && typeof answer === "string") patch.answer = line(answer);
  await edit(b.id, id, (it) => {
    const t = now(), status = verb === "settle" ? "settled" : "open";
    it ??= { id, created: t, messages: [] };
    Object.assign(it, patch);
    it.thread ??= defaultThread ?? b.thread ?? undefined;
    if (status === "open" && it.status !== "open") it.opened = t; // a reopened item counts as new
    return Object.assign(it, { status, updated: t });
  });
  return c.text(`ok ${id}${notes.length ? ` (${notes.join("; ")})` : ""}\n`);
});

// From the page: send the owner's words into the item's thread.
app.post("/api/boards/:board/items/:id/messages", async (c) => {
  const { board, id } = c.req.param();
  const { text } = await c.req.json();
  if (typeof text !== "string" || !text.trim()) return c.text("failed: nothing to send\n", 400);
  const msg = { id: randomUUID(), at: now(), status: "sending", text: text.trim() };
  const it = await edit(board, id, (it) => it?.thread && Object.assign(it, { updated: msg.at, messages: [...it.messages, msg] }));
  if (!it) return c.text("failed: no such item, or it has no thread\n", 400);
  deliver(board, id, msg.id);
  return c.text("ok\n");
});

// Replies still owed when the board stopped.
for (const b of boards.values())
  for (const it of b.items.values())
    for (const m of it.messages) if (m.status === "sending" || m.status === "waiting") deliver(b.id, it.id, m.id);

serve({ fetch: app.fetch, hostname: "127.0.0.1", port: PORT }, () => console.log(`Orchestration board on http://127.0.0.1:${PORT}, items in ${DATA}`));
t3.ready().catch((err) => console.error(`T3 Code sign-in failed: ${err.message}`));
