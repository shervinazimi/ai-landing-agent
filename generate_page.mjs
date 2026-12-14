import dotenv from "dotenv";
dotenv.config({ override: true });

import fs from "fs";
import { ProxyAgent, setGlobalDispatcher } from "undici";
import { GoogleGenAI, Type } from "@google/genai";

// فعال‌سازی پروکسی فقط زمانی که روی سیستم محلی اجرا می‌شود
if (!process.env.GITHUB_ACTIONS) {
  const proxyAgent = new ProxyAgent("http://127.0.0.1:10808");
  setGlobalDispatcher(proxyAgent);
}

const BRAND_CONFIG = {
  name: "Shervin AI",
  creator: "Shervin Azimi",
  githubUrl: "https://github.com/shervinazimi/ai-landing-agent",
  xUrl: "https://x.com/aiwithshervin",
  xHandle: "@aiwithshervin",
};

const defaultBrief = `
Core Offering: Autonomous AI Agent pipeline that designs, codes, and deploys custom, high-converting business websites and manages social media automation in minutes instead of weeks.
Target Audience: Startup founders, indie hackers, and modern businesses looking for fast, code-first web automation without bloated agency fees.
Tone: Sharp, technical, modern, confident, developer-first.
Call to Action: "Deploy Your AI Site" or "Explore the Pipeline".
`;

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
    "🧠 [Agent 1: Architect & Copywriter] در حال طراحی ساختار و محتوا برای Shervin AI...",
  );

  const prompt = `
You are an elite Conversion Copywriter and UX Architect working exclusively for "${BRAND_CONFIG.name}" (founded by ${BRAND_CONFIG.creator}).
Analyze the topic/brief below and create a high-converting landing page blueprint in JSON format.

STRICT RULES:
1. The brandName MUST be "${BRAND_CONFIG.name}". Never invent a fictional company name.
2. Focus strictly on sharp, developer-first copywriting, clear value proposition, realistic metrics, and modern visual design tokens.
3. Do NOT write any HTML or CSS.

Topic / Brief:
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
              codePreviewSnippet: { type: Type.STRING },
            },
            required: [
              "badge",
              "headline",
              "subheadline",
              "primaryCta",
              "secondaryCta",
              "codePreviewSnippet",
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
  // اطمینان قطعی از حفظ نام برند حتی در صورت خطای مدل
  blueprint.brandName = BRAND_CONFIG.name;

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
    "🎨 [Agent 2: Frontend UI Engineer] در حال کدنویسی HTML + Tailwind + Interactive JS...",
  );

  const prompt = `
You are a Senior Frontend UI Engineer specializing in Tailwind CSS and high-craft SaaS landing pages (inspired by Linear, Vercel, and Raycast).
Build a complete, single-file, responsive, interactive HTML5 landing page strictly using the provided JSON blueprint.

Technical & Interactive Requirements:
1. Include Tailwind CSS via CDN: <script src="https://cdn.tailwindcss.com"></script>
2. Use Google Fonts ('Inter' and 'JetBrains Mono') and smooth scrolling (html { scroll-behavior: smooth; }).
3. Aesthetic: Ultra-clean modern dark-mode (#09090B background, subtle zinc-800/60 borders, glassmorphism navbar, crisp typography, subtle radial gradient glow).
4. Sticky Navbar: Display "${BRAND_CONFIG.name}" with a crisp inline SVG logo mark, working anchor links (#features, #workflow, #faq), and a primary CTA button.
5. Hero Section: Render badge, headline, subheadline, primary & secondary CTA buttons, AND an interactive terminal/code preview card showing the "codePreviewSnippet" from the blueprint with a working "Copy" button.
6. Features Grid: Render all features with bold metrics and inline SVG icons.
7. 3-Step Workflow: Clean horizontal or vertical connected timeline/cards.
8. Interactive FAQ Accordion: Use clean vanilla JavaScript so clicking any question smoothly toggles its answer and rotates a "+" / chevron icon.
9. Interactive Quick-Start Modal: Clicking any primary CTA button opens a sleek modal dialog showing how to clone/run the Shervin AI pipeline (with GitHub link) and a close button (ESC or click outside to close).
10. Footer: Include "Autonomous Pipeline by ${BRAND_CONFIG.name}" and working external links (target="_blank" rel="noopener noreferrer") to:
    - GitHub: ${BRAND_CONFIG.githubUrl}
    - X (Twitter): ${BRAND_CONFIG.xUrl} (${BRAND_CONFIG.xHandle})
11. Return ONLY raw valid HTML code starting with <!DOCTYPE html>. Do NOT wrap in markdown code blocks (\`\`\`html).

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

  // ذخیره فایل اصلی سایت
  fs.writeFileSync("index.html", htmlCode, "utf-8");

  // ذخیره نسخه آرشیو با تاریخ روز برای نگهداری تاریخچه طراحی‌ها
  if (!fs.existsSync("archive")) {
    fs.mkdirSync("archive");
  }
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 16);
  fs.writeFileSync(`archive/landing-${timestamp}.html`, htmlCode, "utf-8");

  console.log(
    `🚀 [Agent 2] فایل index.html و نسخه آرشیو archive/landing-${timestamp}.html تولید شدند!`,
  );
}

async function main() {
  try {
    console.log(`📌 موضوع فعال: ${activeBrief.slice(0, 80)}...`);
    const blueprint = await runAgent1Architect(activeBrief);
    await runAgent2Frontend(blueprint);
    console.log("\n🎉 پایپ‌لاین ارتقایافته Shervin AI با موفقیت کامل شد!");
  } catch (error) {
    console.error("❌ خطا در اجرای پایپ‌لاین:", error.message);
    process.exit(1);
  }
}

main();
