import { z } from "zod";
import OpenAI from "openai";
import postgres from "postgres";
import type { Build, SearchResult } from "../types/buildguidl";
import { getDb } from "../database/connection";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

async function selectBestBuilds(query: string, builds: Build[], limit: number): Promise<SearchResult[]> {
  const buildsContext = builds
    .map(
      (build, idx) =>
        `[${idx}] ${build.name}
Type: ${build.buildType} | Category: ${build.buildCategory}
Description: ${build.desc}
GitHub: ${build.githubUrl}
${build.demoUrl ? `Demo: ${build.demoUrl}` : ""}`,
    )
    .join("\n\n");

  const prompt = `You are helping a developer find the most relevant Scaffold-ETH 2 build examples for their project idea.

**User's Project Idea:**
"${query}"

**Available Builds:**
${buildsContext}

**Task:**
Select the top ${limit} most relevant builds that would be helpful for this developer. Consider:
- Technical similarity (does it solve similar problems?)
- Code reusability (can they learn from this codebase?)
- Feature overlap (does it have relevant features?)
- Category/type relevance

Respond in JSON format with an array of the selected builds:
{
  "selections": [
    {
      "index": 0,
      "relevanceScore": 95,
      "reasoning": "This build is highly relevant because..."
    }
  ]
}

Order by relevance (most relevant first). Only include the top ${limit} builds.`;

  try {
    const response = await openai.chat.completions.create({
      model: "gpt-5-mini",
      messages: [{ role: "user", content: prompt }],
      response_format: { type: "json_object" },
    });

    const result = JSON.parse(response.choices[0].message.content || "{}");
    const selections = result.selections || [];

    // Map AI selections back to builds with scores
    const searchResults: SearchResult[] = selections.map((selection: any) => {
      const build = builds[selection.index];
      return {
        ...build,
        score: selection.relevanceScore || 0,
        matchReason: selection.reasoning || "Selected by AI",
      };
    });

    return searchResults;
  } catch (error) {
    console.error("Error getting AI selections:", error);
    // Fallback: return first N builds
    return builds.slice(0, limit).map((build, idx) => ({
      ...build,
      score: 100 - idx * 10,
      matchReason: "Fallback selection due to AI error",
    }));
  }
}

export async function searchBuilds(db: postgres.Sql, query: string, limit: number = 5): Promise<SearchResult[]> {
  console.log(`🔍 Searching for: "${query}"`);

  const builds = await db<Build[]>`
    SELECT 
      id,
      name,
      desc,
      "buildType",
      "buildCategory",
      "githubUrl",
      "demoUrl",
      "videoUrl",
      "imageUrl",
      "submittedTimestamp"
    FROM builds
    WHERE "githubUrl" IS NOT NULL
    ORDER BY "submittedTimestamp" DESC
  `;

  console.log(`📊 Found ${builds.length} builds in database`);

  const selectedBuilds = await selectBestBuilds(query, builds, limit);

  console.log(`✅ AI selected ${selectedBuilds.length} relevant results`);
  return selectedBuilds;
}

export function formatSearchResults(results: SearchResult[], query: string): string {
  if (results.length === 0) {
    return `SpeedRunEthereum Build Search 
Query: ${query}
No builds found.`;
  }

  let output = `SpeedRunEthereum Build Search

Query: ${query}

Top ${results.length} Builds:\n\n`;

  results.forEach((build, index) => {
    output += `${index + 1}. ${build.name}\n`;
    output += `   Description: ${build.desc.trim()}\n`;
    output += `   GitHub: ${build.githubUrl}\n`;
    output += `   Why it matches: ${build.matchReason}\n\n`;
  });

  return output.trim();
}

export async function init(server: any, databaseUrl: string) {
  server.tool(
    "searchBuilds",
    "Search for Scaffold-ETH 2 builds on speedrunethereum.com similar to your project idea",
    {
      query: z
        .string()
        .min(1)
        .describe("Description of what you want to build (e.g., 'DeFi lending platform', 'NFT marketplace', 'DAO voting system')"),
      limit: z.number().optional().default(5).describe("Maximum number of builds to return (default: 5)"),
    },
    async ({ query, limit = 5 }) => {
      try {
        const db = getDb(databaseUrl);

        const results = await searchBuilds(db, query, limit);
        const formattedOutput = formatSearchResults(results, query);

        await db.end();

        return {
          content: [
            {
              type: "text",
              text: formattedOutput,
            },
          ],
        };
      } catch (error) {
        console.error("searchBuilds error:", error);
        return {
          content: [
            {
              type: "text",
              text: `❌ Error searching builds: ${error instanceof Error ? error.message : String(error)}`,
              isError: true,
            },
          ],
        };
      }
    },
  );

  console.log("✅ MCP Server initialized with searchBuilds tool");
}
