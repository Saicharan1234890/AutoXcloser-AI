/**
 * AutoXcloser — MCP Client Configuration Helper
 * Generates ready-to-use configuration snippets for external AI bots & MCP clients
 * (Claude Desktop, Cursor, Claude Code, Gemini CLI, Google Antigravity, Codex, GrokBot)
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
  const scriptPath = (serverScriptPath || "<PATH_TO_AUTOXCLOSER>/mcp-server/index.js").replace(
    /[\r\n]/g,
    ""
  );
  const escapedShellPath = scriptPath.replace(/\\/g, "/").replace(/"/g, '\\"');

  return [
    {
      clientId: "claude-desktop",
      clientName: "Claude Desktop",
      configFilePath: "%APPDATA%\\Claude\\claude_desktop_config.json",
      format: "json",
      snippet: JSON.stringify(
        {
          mcpServers: {
            autoxcloser: {
              command: "node",
              args: [scriptPath.replace(/\\/g, "/")],
            },
          },
        },
        null,
        2
      ),
      instructions:
        "Open Claude Desktop Settings > Developer > Edit Config, paste this JSON block, and restart Claude.",
    },
    {
      clientId: "cursor",
      clientName: "Cursor AI",
      configFilePath: ".cursor/mcp.json (or Cursor Settings > Features > MCP)",
      format: "json",
      snippet: JSON.stringify(
        {
          mcpServers: {
            autoxcloser: {
              command: "node",
              args: [scriptPath.replace(/\\/g, "/")],
            },
          },
        },
        null,
        2
      ),
      instructions:
        "In Cursor, press Ctrl+Shift+J > Features > MCP > Add New MCP Server. Name: autoxcloser, Command: node, Args: path to index.js.",
    },
    {
      clientId: "claude-code",
      clientName: "Claude Code CLI",
      configFilePath: "Terminal Command",
      format: "cli",
      snippet: `claude mcp add autoxcloser node "${escapedShellPath}"`,
      instructions:
        "Run this command directly in your shell or terminal. Claude Code will instantly connect to AutoXcloser CRM.",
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
              args: [scriptPath.replace(/\\/g, "/")],
            },
          },
        },
        null,
        2
      ),
      instructions:
        "Add this entry to your local Antigravity/Gemini CLI mcp.json configuration.",
    },
    {
      clientId: "chatgpt-codex-grok",
      clientName: "ChatGPT / Codex / GrokBot",
      configFilePath: "Generic Stdio JSON-RPC Configuration",
      format: "json",
      snippet: JSON.stringify(
        {
          server_name: "autoxcloser-mcp",
          transport: "stdio",
          command: "node",
          args: [scriptPath.replace(/\\/g, "/")],
          capabilities: ["list_clients", "create_client", "list_invoices", "get_financial_reports", "record_expense_voucher"],
        },
        null,
        2
      ),
      instructions:
        "Provide this stdio configuration to any custom agentic runtime or Codex/Grok runner.",
    },
  ];
}
