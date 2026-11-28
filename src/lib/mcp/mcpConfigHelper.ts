/**
 * AutoXcloser — MCP Client Configuration Helper
 * Generates ready-to-use configuration snippets for external AI bots & MCP clients
 * (Claude Desktop, Cursor, Claude Code, Gemini CLI, Google Antigravity, Codex, ChatGPT Remote HTTP, GrokBot)
 */

export interface ClientMCPTemplate {
  clientId: string;
  clientName: string;
  configFilePath: string;
  format: "json" | "cli";
  snippet: string;
  instructions: string;
}

export function getMCPClientTemplates(serverScriptPath?: string): ClientMCPTemplate[] {
  const scriptPath = (serverScriptPath || "%LOCALAPPDATA%\\AutoXcloser\\mcp-server\\index.js").replace(
    /[\r\n]/g,
    ""
  );
  const unixStylePath = scriptPath.replace(/\\/g, "/");
  const escapedShellPath = unixStylePath.replace(/"/g, '\\"');

  return [
    {
      clientId: "claude-desktop",
      clientName: "Claude Desktop (Local Stdio)",
      configFilePath: "%APPDATA%\\Claude\\claude_desktop_config.json",
      format: "json",
      snippet: JSON.stringify(
        {
          mcpServers: {
            autoxcloser: {
              command: "node",
              args: [unixStylePath],
            },
          },
        },
        null,
        2
      ),
      instructions:
        "Open Claude Desktop → Settings → Developer → Edit Config, paste this JSON block, save, and restart Claude Desktop.",
    },
    {
      clientId: "cursor",
      clientName: "Cursor AI (Local Stdio)",
      configFilePath: ".cursor/mcp.json (or Cursor Settings → Features → MCP)",
      format: "json",
      snippet: JSON.stringify(
        {
          mcpServers: {
            autoxcloser: {
              command: "node",
              args: [unixStylePath],
            },
          },
        },
        null,
        2
      ),
      instructions:
        "In Cursor, open Settings → Features → MCP → Add New MCP Server. Set command: node and args to the script path above.",
    },
    {
      clientId: "claude-code",
      clientName: "Claude Code CLI",
      configFilePath: "Terminal Command",
      format: "cli",
      snippet: `claude mcp add autoxcloser -- node "${escapedShellPath}"`,
      instructions:
        "Run this command in PowerShell / Terminal. Claude Code will connect live to your local SQLite database.",
    },
    {
      clientId: "antigravity-gemini",
      clientName: "Google Antigravity & Gemini CLI",
      configFilePath: "%USERPROFILE%\\.gemini\\mcp.json",
      format: "json",
      snippet: JSON.stringify(
        {
          mcpServers: {
            autoxcloser: {
              command: "node",
              args: [unixStylePath],
            },
          },
        },
        null,
        2
      ),
      instructions:
        "Add this server entry to your local Antigravity / Gemini CLI mcp.json configuration.",
    },
    {
      clientId: "chatgpt-remote-http",
      clientName: "ChatGPT Web / Cloud MCP (Streamable HTTP)",
      configFilePath: "Local HTTP Bridge + HTTPS Tunnel",
      format: "cli",
      snippet: `# Step 1: Start AutoXcloser MCP Server in HTTP/SSE mode\nnode "${escapedShellPath}" --http --port 8765\n\n# Step 2: Expose over HTTPS for ChatGPT Cloud Connector (in a 2nd terminal)\ncloudflared tunnel --url http://127.0.0.1:8765\n\n# Step 3: Paste the generated https://<random>.trycloudflare.com/mcp URL into ChatGPT Apps/Connectors`,
      instructions:
        "ChatGPT runs in the cloud and cannot execute a local Node file path directly. Start AutoXcloser MCP with --http --port 8765 and connect via an HTTPS tunnel URL ending in /mcp.",
    },
    {
      clientId: "codex-grok",
      clientName: "Codex CLI / GrokBot (Stdio JSON-RPC)",
      configFilePath: "Codex (~/.codex/config.toml or JSON) / Custom Agent Runner",
      format: "json",
      snippet: JSON.stringify(
        {
          server_name: "autoxcloser-mcp",
          transport: "stdio",
          command: "node",
          args: [unixStylePath],
          tools: [
            "get_dashboard_summary",
            "list_clients",
            "create_client",
            "update_client_stage",
            "list_projects",
            "list_invoices",
            "get_invoice_details",
            "create_invoice",
            "list_ledger_entries",
            "get_financial_reports",
            "record_expense_voucher",
          ],
        },
        null,
        2
      ),
      instructions:
        "Configure Codex CLI or your agentic runner with node + the bundled script path above.",
    },
  ];
}
