import { z } from "zod";

export const BuildTypeEnum = z.enum(["Dapp", "Infrastructure", "Challenge submission", "Content", "Design", "Other"]);

export const BuildCategoryEnum = z.enum([
  "DeFi",
  "Gaming",
  "NFTs",
  "Social",
  "DAOs & Governance",
  "Dev Tooling",
  "Identity & Reputation",
  "RWA & Supply Chain",
  "AI Agents",
  "Prediction Markets",
]);

export const BuildQuerySchema = z.object({
  categories: z.array(BuildCategoryEnum).default([]),
  types: z.array(BuildTypeEnum).default([]),
  keywords: z.array(z.string().trim()).max(6).default([]),
  searchFields: z
    .array(z.enum(["desc", "category", "type"]))
    .min(1)
    .default(["desc", "category", "type"]),
});
export type BuildQuery = z.infer<typeof BuildQuerySchema>;
