# Installing Creator Toolkit MCP (for AI assistants such as Cline)

Creator Toolkit is a pre-publish QA gate for short-form video (Reels / Shorts / TikTok): ten deterministic MCP tools — media QC, caption-file QC, subtitle safe zones, hook scoring, and a one-call `pre_publish_qc` verdict. It needs no API keys, no environment variables, and makes no network calls in local mode.

## Option A — Local install (stdio, recommended for Cline)

Requirements: Node.js 18 or newer, git.

1. Clone and build:

   ```bash
   git clone https://github.com/youngrae-debug/creator-toolkit-mcp.git
   cd creator-toolkit-mcp
   npm ci
   npm run build
   ```

2. Add the server to the MCP settings file (for Cline: `cline_mcp_settings.json`, opened via the MCP Servers icon → Configure). Replace `/absolute/path/to` with the real clone path:

   ```json
   {
     "mcpServers": {
       "creator-toolkit": {
         "command": "node",
         "args": ["/absolute/path/to/creator-toolkit-mcp/dist/index.js"],
         "disabled": false,
         "autoApprove": []
       }
     }
   }
   ```

3. Restart/reconnect the MCP server in the client. Verify by listing tools — you should see 10 tools, including `pre_publish_qc`, `media_qc_check`, and `safe_zone_check`. A quick smoke test: call `hook_score` with `{"hook": "The secret to doubling your sales in under a week."}` and expect a score with per-check fixes.

Notes:
- The server runs over stdio when `PORT` is not set. Do not set `PORT` for local stdio use.
- No environment variables are required. All tools are read-only and deterministic.

### Docker alternative

```bash
docker build -t creator-toolkit-mcp .
```

Then use this MCP settings entry instead:

```json
{
  "mcpServers": {
    "creator-toolkit": {
      "command": "docker",
      "args": ["run", "-i", "--rm", "creator-toolkit-mcp"],
      "disabled": false,
      "autoApprove": []
    }
  }
}
```

## Option B — Hosted remote (no local install)

The hosted version runs on MCPize: https://mcpize.com/mcp/creator-toolkit (Free 100 calls/mo, Pro $5/mo).

1. Sign up on the MCPize page above and get an API key.
2. Configure the MCP client with the remote endpoint and your key as a Bearer token:

   ```json
   {
     "mcpServers": {
       "creator-toolkit": {
         "url": "https://creator-toolkit.mcpize.run/mcp",
         "headers": { "Authorization": "Bearer YOUR_MCPIZE_API_KEY" }
       }
     }
   }
   ```

   Replace `YOUR_MCPIZE_API_KEY` with the key from MCPize. Never commit a real key to a repository.

Discovery requests (`initialize`, `tools/list`) work without a key; tool calls require the Bearer key.
