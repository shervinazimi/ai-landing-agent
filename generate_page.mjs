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
    "🧠 [Agent 1: Architect & Copywriter] در حال تحلیل درخواست، تم و طراحی ساختار اختصاصی...",
  );

  const prompt = `
You are an elite Conversion Copywriter, Creative Director, and UX Architect working exclusively for "${BRAND_CONFIG.name}" (founded by ${BRAND_CONFIG.creator}).
Analyze the user's topic/brief carefully—including any explicit instructions about light/dark theme, colors, animations, layout style, or language (e.g. Persian/RTL or English/LTR).

STRICT RULES:
1. The brandName MUST be "${BRAND_CONFIG.name}". Never invent a fictional company name.
2. Detect requested visual mode: If the user asks for light theme (تم روشن / light mode / minimalist white / Apple style), set mode to "light" with crisp light background colors (#FFFFFF or #F8FAFC) and dark text. Otherwise default to "dark".
3. Detect requested animations & layout vibe: Specify rich CSS/JS animations (e.g., floating hero elements, gradient shimmer, scroll-reveal fade-up, interactive hover tilt/glow) and tailor the section structure uniquely to the industry/topic so no two sites look identical.
4. Match the copy language to the user's topic (if the topic is in Persian, write natural, persuasive Persian copy and set direction to "rtl"; otherwise write sharp English copy and set direction to "ltr").
5. Do NOT write any HTML or CSS.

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
          direction: { type: Type.STRING, description: "'ltr' or 'rtl'" },
          theme: {
            type: Type.OBJECT,
            properties: {
              mode: { type: Type.STRING, description: "'light' or 'dark'" },
              style: { type: Type.STRING },
              backgroundColor: { type: Type.STRING },
              surfaceColor: { type: Type.STRING },
              textColor: { type: Type.STRING },
              primaryColor: { type: Type.STRING },
              accentColor: { type: Type.STRING },
              animationPlan: { type: Type.STRING },
              layoutConcept: { type: Type.STRING },
            },
            required: [
              "mode",
              "style",
              "backgroundColor",
              "surfaceColor",
              "textColor",
              "primaryColor",
              "accentColor",
              "animationPlan",
              "layoutConcept",
            ],
          },
          hero: {
            type: Type.OBJECT,
            properties: {
              badge: { type: Type.STRING },
              headline: { type: Type.STRING },
              subheadline: { type: Type.STRING },
              primaryCta: { type: Type.STRING },
              secondaryCta: { type: Type.STRING },
              showcaseContent: {
                type: Type.STRING,
                description:
                  "Interactive demo snippet, key stats, or visual showcase tailored to the topic (not necessarily code unless technical)",
              },
            },
            required: [
              "badge",
              "headline",
              "subheadline",
              "primaryCta",
              "secondaryCta",
              "showcaseContent",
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
          "direction",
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
  blueprint.brandName = BRAND_CONFIG.name;

  fs.writeFileSync(
    "blueprint.json",
    JSON.stringify(blueprint, null, 2),
    "utf-8",
  );
  console.log(
    `✅ [Agent 1] بلوپرینت با تم [${blueprint.theme.mode}] و چیدمان [${blueprint.theme.layoutConcept}] ساخته شد.`,
  );
  return blueprint;
}

async function runAgent2Frontend(blueprint) {
  console.log(
    "🎨 [Agent 2: Frontend UI Engineer] در حال کدنویسی HTML + Tailwind + انیمیشن‌های اختصاصی...",
  );

  const prompt = `
You are an Award-Winning Creative Frontend Engineer (Awwwards level) specializing in Tailwind CSS, custom CSS keyframe animations, and bespoke landing pages.
Build a complete, single-file, responsive, interactive HTML5 landing page strictly adhering to the provided JSON blueprint—especially its "theme.mode" (LIGHT vs DARK), colors, direction ("ltr" or "rtl"), "layoutConcept", and "animationPlan".

CRITICAL DESIGN & ANIMATION RULES:
1. Respect Theme Mode 100%:
   - If theme.mode is "light", build a bright, airy, high-contrast LIGHT-MODE interface (e.g., pure white / soft slate backgrounds, crisp shadows, dark readable typography). Do NOT make it dark!
   - If theme.mode is "dark", build a sleek dark-mode interface using the blueprint's dark palette.
2. Unique Layout Per Project:
   - Adapt the visual structure and hero layout to match "theme.layoutConcept" (e.g., split editorial hero, bento-grid showcase, centered glass card, floating interactive preview) instead of repeating a generic template.
3. Rich Custom Animations (CSS + JS):
   - Include a <style> block with custom @keyframes (e.g., float, pulseGlow, gradientShift, slideUpFade) and smooth transitions.
   - Add an IntersectionObserver script in vanilla JS that animates elements smoothly as the user scrolls down the page (reveal-on-scroll).
   - Add tactile hover micro-interactions on cards, buttons, and icons.
4. Technical Requirements:
   - Include Tailwind CSS via CDN: <script src="https://cdn.tailwindcss.com"></script>
   - Set <html lang="${blueprint.direction === "rtl" ? "fa" : "en"}" dir="${blueprint.direction}">. If dir="rtl", load Google Font 'Vazirmatn'; if 'ltr', load 'Inter' and 'JetBrains Mono'.
   - Sticky Navbar with "${BRAND_CONFIG.name}" + unique custom inline SVG logo tailored to the topic, working anchor links (#features, #workflow, #faq), and primary CTA.
   - Hero Section tailored to the topic with interactive showcase card ("hero.showcaseContent") and working interactive button/copy action.
   - Features section (e.g., Bento grid or asymmetric cards), Workflow steps, interactive FAQ Accordion, and interactive Quick-Start Modal on CTA click.
   - Footer with "Autonomous Pipeline by ${BRAND_CONFIG.name}" and working external links (target="_blank" rel="noopener noreferrer") to GitHub (${BRAND_CONFIG.githubUrl}) and X (${BRAND_CONFIG.xUrl} / ${BRAND_CONFIG.xHandle}).
   - Return ONLY raw valid HTML code starting with <!DOCTYPE html>. Do NOT wrap in markdown code blocks.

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
