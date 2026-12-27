// Minimaler MCP-Client (Streamable HTTP): ruft genau ein Tool auf und gibt dessen Daten zurück.

const PROTOCOL_VERSION = "2025-06-18";

/** Der Server hat das Access-Token abgelehnt. */
export class McpUnauthorized extends Error {}
/** Das Tool selbst hat einen Fehler gemeldet; message ist dessen Text. */
export class McpToolError extends Error {}

type RpcMessage = { id?: unknown; result?: unknown; error?: { message?: string } };
type ToolResult = {
  isError?: boolean;
  structuredContent?: unknown;
  content?: { type: string; text?: string }[];
};

export async function callTool(url: string, token: string, name: string, args: object): Promise<unknown> {
  const call = { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } };

  // Zustandslose Server beantworten den Aufruf direkt; sonst zuerst eine MCP-Sitzung eröffnen.
  let res = await post(url, token, call);
  if (res.status === 400 || res.status === 404) {
    const init = await post(url, token, {
      jsonrpc: "2.0",
      id: 0,
      method: "initialize",
      params: { protocolVersion: PROTOCOL_VERSION, capabilities: {}, clientInfo: { name: "Home", version: "1.0" } },
    });
    await readMessage(init, 0);
    const session = init.headers.get("Mcp-Session-Id") ?? undefined;
    await post(url, token, { jsonrpc: "2.0", method: "notifications/initialized" }, session);
    res = await post(url, token, call, session);
  }

  const result = (await readMessage(res, 1)) as ToolResult;
  const texts = (result.content ?? []).flatMap((c) => (c.type === "text" && c.text ? [c.text] : []));
  if (result.isError) throw new McpToolError(texts.join("\n"));
  if (result.structuredContent) return result.structuredContent;
  for (const text of texts) {
    try {
      return JSON.parse(text);
    } catch {
      // kein JSON, nächster Block
    }
  }
  throw new Error(`MCP ${name}: no data in result`);
}

async function post(url: string, token: string, body: object, session?: string) {
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "MCP-Protocol-Version": PROTOCOL_VERSION,
      ...(session ? { "Mcp-Session-Id": session } : {}),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  if (res.status === 401) throw new McpUnauthorized();
  return res;
}

/** Die Antwort kommt als JSON oder als Event-Stream; gesucht ist die Nachricht mit unserer ID. */
async function readMessage(res: Response, id: number) {
  const text = await res.text();
  if (!res.ok) throw new Error(`MCP HTTP ${res.status}`);
  const messages: RpcMessage[] = res.headers.get("Content-Type")?.includes("text/event-stream")
    ? text
        .split(/\r?\n\r?\n/)
        .map((event) =>
          event
            .split(/\r?\n/)
            .filter((line) => line.startsWith("data:"))
            .map((line) => line.slice(5).trimStart())
            .join("\n"),
        )
        .filter(Boolean)
        .map((data) => JSON.parse(data))
    : [JSON.parse(text)];
  const message = messages.find((m) => m.id === id);
  if (!message) throw new Error("MCP: no response");
  if (message.error) throw new Error(`MCP: ${message.error.message}`);
  return message.result;
}
