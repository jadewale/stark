# Stark

Built from scratch, step by step.

Planned stack:
- **Web:** Next.js
- **API:** NestJS with Swagger, WebSockets and Google sign-in
- **Data:** Postgres (Neon) with Drizzle
- **Jobs:** Inngest
- **Images:** Cloudinary
- **Email:** Resend
- **Hosting:** Fly.io

## MCP server

The API serves an [MCP](https://modelcontextprotocol.io) server at `/api/mcp` (Streamable HTTP, stateless). What it offers depends on who connects:

| Credential | Header | Tools |
|---|---|---|
| Admin key (`ADMIN_API_KEY`) | `x-admin-key: <key>` | `list_games`, `get_game`, `create_game`, `delete_game`, `list_players` |
| Player token | `Authorization: Bearer <token>` | `list_upcoming_games`, `join_team`, `leave_team`, `my_games`, `my_profile` |

A connection sees only its own tools and can call only those. A request without valid credentials gets `401`.

### Admins

Claude Code:

```sh
claude mcp add --transport http stark https://stark-test-api.fly.dev/api/mcp --header "x-admin-key: <your admin key>"
```

Claude Desktop's custom connectors can't send a header yet, so bridge through [`mcp-remote`](https://www.npmjs.com/package/mcp-remote) in `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "stark": {
      "command": "npx",
      "args": ["mcp-remote", "https://stark-test-api.fly.dev/api/mcp", "--header", "x-admin-key:${STARK_ADMIN_KEY}"],
      "env": { "STARK_ADMIN_KEY": "<your admin key>" }
    }
  }
}
```

### Players

Players connect with a personal access token:

1. Sign in on the web app, then open `/api/docs` on the same site.
2. Under **me: MCP tokens**, call `POST /api/me/mcp-tokens` with a name such as `Claude Desktop`. The response holds the token (`stark_mcp_…`). It is shown once. Stark stores only its hash.
3. Connect with it:

   ```sh
   claude mcp add --transport http stark https://stark-test-api.fly.dev/api/mcp --header "Authorization: Bearer <your token>"
   ```

   For Claude Desktop, use the `mcp-remote` config above with `"--header", "Authorization:Bearer ${STARK_TOKEN}"`.

`GET /api/me/mcp-tokens` lists your tokens and when each was last used. `DELETE /api/me/mcp-tokens/{id}` revokes one.

OAuth sign-in from the MCP client, through Better Auth's `@better-auth/mcp` plugin, is not set up yet. Until it is, use a token.

### Local

Run the API (`pnpm --filter api dev`), then point a client at `http://localhost:3001/api/mcp` with the same headers. The MCP Inspector works too: `npx @modelcontextprotocol/inspector`, transport "Streamable HTTP", with the header added under Authentication.
