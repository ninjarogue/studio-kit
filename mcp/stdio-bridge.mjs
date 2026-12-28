#!/usr/bin/env node
/**
 * Zero-dependency stdio MCP bridge for Studio Kit studios.
 * Connects any stdio-only MCP client (Claude Code, OpenCode, Antigravity, Cursor)
 * to your deployed Streamable HTTP MCP server at `STUDIO_MCP_URL`.
 *
 * Usage:
 *   STUDIO_MCP_URL=https://your-studio.workers.dev/mcp node mcp/stdio-bridge.mjs
 */
import { createInterface } from 'node:readline';

const MCP_URL = process.env.STUDIO_MCP_URL || 'http://127.0.0.1:8787/mcp';

const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });

rl.on('line', async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;

  let msg;
  try {
    msg = JSON.parse(trimmed);
  } catch {
    return;
  }

  const isNotification = msg.id === undefined || msg.id === null;

  try {
    const res = await fetch(MCP_URL, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify(msg),
    });
    const text = await res.text();
    if (!isNotification && text.trim()) {
      process.stdout.write(`${text.trim()}\n`);
    }
  } catch (err) {
    if (!isNotification) {
      const errorReply = {
        jsonrpc: '2.0',
        id: msg.id,
        error: {
          code: -32000,
          message: `Failed to reach ${MCP_URL}: ${err instanceof Error ? err.message : String(err)}`,
        },
      };
      process.stdout.write(`${JSON.stringify(errorReply)}\n`);
    }
  }
});
