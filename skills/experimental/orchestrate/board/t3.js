// The board's only link to T3 Code: sign in to /mcp the way T3 Code documents for
// outside agents (OAuth), then link to, read and message threads. Another harness
// would provide the same five functions.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { UnauthorizedError } from "@modelcontextprotocol/sdk/client/auth.js";
import { createServer } from "node:http";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { execFile } from "node:child_process";

export function createT3({ url = "http://127.0.0.1:3773/mcp", credentials, environmentId }) {
  const redirect = "http://127.0.0.1:8791/callback";
  const load = () => { try { return JSON.parse(readFileSync(credentials, "utf8")); } catch { return {}; } };
  const save = (patch) => {
    mkdirSync(dirname(credentials), { recursive: true, mode: 0o700 });
    writeFileSync(credentials, JSON.stringify({ ...load(), ...patch }), { mode: 0o600 });
  };
  const authProvider = {
    redirectUrl: redirect,
    clientMetadata: { client_name: "Orchestration board", redirect_uris: [redirect], grant_types: ["authorization_code"], response_types: ["code"], token_endpoint_auth_method: "none" },
    clientInformation: () => load().client,
    saveClientInformation: (client) => save({ client }),
    tokens: () => load().tokens,
    saveTokens: (tokens) => save({ tokens }),
    codeVerifier: () => load().verifier,
    saveCodeVerifier: (verifier) => save({ verifier }),
    redirectToAuthorization: (u) => {
      console.log("Approve 'Orchestration board' in the T3 Code tab that just opened.");
      execFile("open", [u.href]);
    },
  };
  const callbackCode = () => new Promise((resolve, reject) => {
    const server = createServer((req, res) => {
      const q = new URL(req.url, redirect).searchParams;
      res.end(q.get("code") ? "Signed in. You can close this tab." : `Sign-in failed: ${q.get("error")}`);
      server.close();
      q.get("code") ? resolve(q.get("code")) : reject(new Error(`sign-in failed: ${q.get("error")}`));
    }).listen(8791, "127.0.0.1");
  });
  async function connect() {
    const client = new Client({ name: "orchestration-board", version: "1" });
    const transport = () => new StreamableHTTPClientTransport(new URL(url), { authProvider });
    const first = transport();
    try {
      await client.connect(first);
    } catch (err) {
      if (!(err instanceof UnauthorizedError)) throw err;
      await first.finishAuth(await callbackCode());
      await client.connect(transport());
    }
    return client;
  }

  let client;
  async function call(name, args, retry = true) {
    let result;
    try {
      result = await (await (client ??= connect())).callTool({ name, arguments: args });
    } catch (err) {
      client = undefined; // T3 Code restarted or the session dropped: connect again once.
      if (retry) return call(name, args, false);
      throw err;
    }
    const text = result.content?.[0]?.text;
    if (result.isError) {
      let message = text;
      try { message = JSON.parse(text).message ?? text; } catch {}
      throw new Error(`T3 Code refused: ${message}`);
    }
    return result.structuredContent ?? JSON.parse(text);
  }

  // T3 Code's shareable thread link, escaped as T3 Code does: opens the app on desktop or phone.
  const seg = (id) => encodeURIComponent(id).replace(/[.!~*'()]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return {
    ready: () => (client ??= connect()),
    link: (threadId) => `https://app.t3.codes/threads/${seg(environmentId)}/${seg(threadId)}`,
    title: async (threadId) => (await call("t3_thread_read", { threadId, limit: 1, maxCharsPerItem: 1 })).thread?.title,
    async send(threadId, message, clientRequestId) {
      const r = await call("t3_thread_send", { threadId, message, clientRequestId });
      return { messageId: r.messageId, runId: r.runId };
    },
    // Waits for the run the message started or joined; returns the last thing the agent said after it.
    async reply(threadId, { messageId, runId }) {
      while ((await call("t3_thread_wait", { threadId, ...(runId && { runId }), timeoutMs: 60_000 })).timedOut);
      const { items } = await call("t3_thread_read", { threadId, limit: 50, maxCharsPerItem: 8000 });
      const after = items.find((i) => i.messageId === messageId)?.position ?? -1;
      return items
        .filter((i) => i.type === "assistant_message" && i.position > after && (!runId || i.runId === runId))
        .sort((a, b) => a.position - b.position)
        .at(-1)?.text ?? null;
    },
  };
}
