import dotenv from "dotenv";
dotenv.config({ override: true });

import fs from "fs";
import { ProxyAgent, setGlobalDispatcher } from "undici";
import { GoogleGenAI, Type } from "@google/genai";

// فعال‌سازی پروکسی فقط زمانی که روی سیستم محلی اجرا می‌شود (نه در سرورهای GitHub Actions)
if (!process.env.GITHUB_ACTIONS) {
  const proxyAgent = new ProxyAgent("http://127.0.0.1:10808");
  setGlobalDispatcher(proxyAgent);
}

const defaultBrief = `
Brand Name: Shervin AI
Core Offering: Autonomous AI Agent pipeline that designs, codes, and deploys custom, high-converting business websites and manages social media automation in minutes instead of weeks.
Target Audience: Startup founders, indie hackers, and modern businesses looking for fast, code-first web automation without bloated agency fees.
Tone: Sharp, technical, modern, confident, developer-first.
Call to Action: "Deploy Your AI Site" or "Explore the Pipeline".
`;

// اگر از گیت‌هاب اکشن پرامپت فرستاده شد همان را بگیر، وگرنه متن پیش‌فرض را استفاده کن
const activeBrief = process.env.SITE_PROMPT?.trim() || defaultBrief;

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const MODELS = [
  "gemini-3.1-flash-lite",
  "gemini-3.5-flash-lite",
  "gemini-3.6-flash",
  "gemini-3.7-flash",
  "gemma-4-31b-it",
];

async function generateWithRetry(paramsBuilder) {
  for (let attempt = 0; attempt < MODELS.length; attempt++) {
    const currentModel = MODELS[attempt];
    try {
      console.log(`   ⏳ ارسال درخواست به مدل: ${currentModel}...`);
      return await ai.models.generateContent(paramsBuilder(currentModel));
    } catch (err) {
      console.warn(
        `   ⚠️ خطا در ${currentModel} (${err.status || err.code || err.message}). ۵ ثانیه صبر و تلاش بعدی...`,
      );
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
  throw new Error(
    "تمام تلاش‌ها با خطا مواجه شد. یک دقیقه دیگر دوباره اجرا کنید.",
  );
}

async function runAgent1Architect(brief) {
  console.log(
    "🧠 [Agent 1: Architect & Copywriter] در حال طراحی ساختار و متن‌ها برای پرامپت جدید...",
  );

  const prompt = `
You are an elite Conversion Copywriter and UX Architect.
Analyze the business brief or topic below and create a high-converting landing page blueprint in JSON format.
Do NOT write any HTML or CSS. Focus strictly on sharp copywriting, clear value proposition, brand name, and visual design tokens.

Business Brief / Topic:
${brief}
`;

  const response = await generateWithRetry((model) => ({
    model,
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          brandName: { type: Type.STRING },
          theme: {
            type: Type.OBJECT,
            properties: {
              style: { type: Type.STRING },
              primaryColor: { type: Type.STRING },
              accentColor: { type: Type.STRING },
            },
            required: ["style", "primaryColor", "accentColor"],
          },
          hero: {
            type: Type.OBJECT,
            properties: {
              badge: { type: Type.STRING },
              headline: { type: Type.STRING },
              subheadline: { type: Type.STRING },
              primaryCta: { type: Type.STRING },
              secondaryCta: { type: Type.STRING },
            },
            required: [
              "badge",
              "headline",
              "subheadline",
              "primaryCta",
              "secondaryCta",
            ],
          },
          features: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                description: { type: Type.STRING },
                metric: { type: Type.STRING },
              },
              required: ["title", "description", "metric"],
            },
          },
          workflowSteps: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                stepNumber: { type: Type.STRING },
                title: { type: Type.STRING },
                detail: { type: Type.STRING },
              },
              required: ["stepNumber", "title", "detail"],
            },
          },
          faq: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                question: { type: Type.STRING },
                answer: { type: Type.STRING },
              },
              required: ["question", "answer"],
            },
          },
        },
        required: [
          "brandName",
          "theme",
          "hero",
          "features",
          "workflowSteps",
          "faq",
        ],
      },
    },
  }));

  const blueprint = JSON.parse(response.text);
  fs.writeFileSync(
    "blueprint.json",
    JSON.stringify(blueprint, null, 2),
    "utf-8",
  );
  console.log("✅ [Agent 1] فایل blueprint.json با موفقیت ساخته شد.");
  return blueprint;
}

async function runAgent2Frontend(blueprint) {
  console.log(
    "🎨 [Agent 2: Frontend UI Engineer] در حال کدنویسی HTML + Tailwind CSS...",
  );

  const prompt = `
You are a Senior Frontend UI Engineer specializing in Tailwind CSS and modern SaaS landing pages (inspired by Linear, Vercel, and Raycast).
Build a complete, single-file, responsive HTML5 landing page strictly using the provided JSON blueprint.

Technical Requirements:
1. Include Tailwind CSS via CDN: <script src="https://cdn.tailwindcss.com"></script>
2. Use clean Google Fonts ('Inter' and 'JetBrains Mono').
3. Sleek modern aesthetic matching the blueprint theme (defaulting to dark-mode #09090B background, subtle zinc borders, crisp typography, generous whitespace, subtle glassmorphism/glow effects).
4. Include a sticky minimalist navbar with the brand name from the blueprint ("${blueprint.brandName}"), navigation links, and a CTA button.
5. Render all sections from the blueprint: Hero (with a sleek UI/code preview mockup on the side or below), Features grid, 3-Step Workflow, Interactive/Clean FAQ section, and a crisp Footer with "Generated by Shervin AI Pipeline" and X (@aiwithshervin) / GitHub links.
6. Use crisp inline SVG icons (no broken external image URLs).
7. Return ONLY raw valid HTML code starting with <!DOCTYPE html>. Do NOT wrap in markdown code blocks (\`\`\`html).

JSON Blueprint:
${JSON.stringify(blueprint, null, 2)}
`;

  const response = await generateWithRetry((model) => ({
    model,
    contents: prompt,
  }));

  let htmlCode = response.text.trim();
  htmlCode = htmlCode
    .replace(/^```html\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();

  fs.writeFileSync("index.html", htmlCode, "utf-8");
  console.log("🚀 [Agent 2] فایل نهایی index.html با موفقیت تولید شد!");
}

async function main() {
  try {
    console.log(`📌 پرامپت فعال: ${activeBrief.slice(0, 80)}...`);
    const blueprint = await runAgent1Architect(activeBrief);
    await runAgent2Frontend(blueprint);
    console.log("\n🎉 پایپ‌لاین دو ایجنته با موفقیت کامل شد!");
  } catch (error) {
    console.error("❌ خطا در اجرای پایپ‌لاین:", error.message);
    process.exit(1);
  }
}

main();
