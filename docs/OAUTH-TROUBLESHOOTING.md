# TIMOZA MCP OAuth callback diagnosis

Diagnosed 28 November 2026. No database objects or data were modified during OAuth troubleshooting.

## Verified cause and checks

The earlier official CLI login exited with an OAuth callback deadline timeout. At diagnosis, callback port 65122 had no listening socket. The same IPv4 loopback port could be bound successfully, so no competing listener blocked it. This establishes why an old callback URL returned connection refused; it does not imply a firewall or Supabase database problem.

A new official CLI session used a process-only callback-port override and exactly the approved three scopes:

```powershell
codex -c mcp_oauth_callback_port=65122 mcp login timoza_supabase --scopes projects:read,database:read,database:write
```

Before sharing its URL, Get-NetTCPConnection verified LISTEN on 127.0.0.1:65122, owned by the official codex.exe, and a TcpClient handshake succeeded. The matching URL used that same callback port. The CLI remained alive and subsequently reported successful login. No OAuth code/token/callback URL was copied into source or chat. Persistent configuration and other MCP entries were unchanged.

After successful exit, process 24408 no longer existed, no socket was bound to port 65122, and it owned no alternative listener. No separate CLI log file was available; the captured process output is the evidence for successful exit, with no observed callback error. A later callback-page retry would meet a closed listener; the exact browser-request sequence was not recorded.

The running MCP tool connection then reported authentication required, indicating it still needed reconnection after credential renewal. Do not start another consent session for that cached-connection state. Restart/reconnect the approved MCP connection, then verify get_project_url before database preflight.

## Official alternative

The installed CLI help and [official MCP guide](https://learn.chatgpt.com/docs/extend/mcp?surface=cli) support:

```powershell
codex mcp login timoza_supabase --no-browser --scopes projects:read,database:read,database:write
```

In that interactive flow, open the printed official URL, sign in yourself, and paste the complete resulting redirect directly into the waiting local terminal, even if the browser cannot load the callback page. The callback contains an authorization code and must never be pasted into chat, a Git file or a log. This alternative is available if loopback delivery is unsupported; this machine's verified listener successfully completed the automatic callback, so it was not needed.

Keep the MCP URL scoped to project sbgltlkcubgwfsxrdeln and preserve the exact approved tool allowlist. No secrets:read scope, other project, service key, password, billing change or database write is part of this repair.

Settings navigation was interrupted by manual input. The user was asked to restart/reconnect only timoza_supabase and preserve its URL/allowlist. No further authorization URL was generated after the user requested diagnosis only, and no database writes/migrations were performed during this follow-up.

## Resolution verified

After tools reloaded, get_project_url returned exactly https://sbgltlkcubgwfsxrdeln.supabase.co and list_extensions returned 78 catalog entries. The configured eight tools/read_only=false URL remain unchanged. No further OAuth flow is needed. Read-only schema/history/function preflight matched the reviewed baseline. No database writes were made during diagnosis. Afterward, the user explicitly resumed migration and verification; the reviewed sticky-desk migration was applied successfully. Its results are in VALIDATION.md.

Process 24408 no longer exists and owns no alternative listener. No separate CLI log file was found; captured output records successful login and exit code 0. A later callback-page retry would meet the closed listener. The exact browser-request sequence was not recorded, so that sequence is an inference rather than an HTTP trace.
