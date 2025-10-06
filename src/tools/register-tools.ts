import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerScaffoldEthTools } from "./search-tools";

export function registerAllTools(server: McpServer, env: Env) {
  registerScaffoldEthTools(server, env);
}

