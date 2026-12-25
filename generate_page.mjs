import dotenv from "dotenv";
dotenv.config({ override: true });

import fs from "fs";
import path from "path";
import crypto from "crypto";
import { ProxyAgent, setGlobalDispatcher } from "undici";
import { GoogleGenAI, Type } from "@google/genai";

// پروکسی فقط از متغیر محیطی خوانده می‌شود؛ هیچ آدرسی در کد عمومی هاردکد نیست.
const proxyUrl = process.env.HTTPS_PROXY || process.env.HTTP_PROXY;
if (proxyUrl && !process.env.GITHUB_ACTIONS) {
  setGlobalDispatcher(new ProxyAgent(proxyUrl));
}

const BRAND = {
  name: "Shervin AI",
  creator: "Shervin Azimi",
  siteUrl: "https://shervinai.com/",
  logoUrl: "https://shervinai.com/assets/logo.png",
  githubUrl: "https://github.com/shervinazimi",
  repoUrl: "https://github.com/shervinazimi/ai-landing-agent",
  xUrl: "https://x.com/aiwithshervin",
  linkedinUrl: "https://www.linkedin.com/in/shervin-azimi-793a19177",
};

// مدل قوی اول؛ جایگزین فقط هنگام خطای سهمیه/دسترسی/موقت.
const AGENT1_MODELS = ["gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];
const AGENT2_MODELS = ["gemini-4-hydrogen", "gemini-3.8-flash", "gemini-3.5-flash-lite"];

const LAYOUTS = {
  "split-hero": "Split editorial hero: copy on one side, large photo panel on the other; alternating feature rows below.",
  "bento": "Centered hero over a full-width photo, then a bento grid of feature cards with one wide photo tile.",
  "minimal-light": "Bright minimal layout, generous white space, one wide photo band, simple stacked sections.",
  "dark-neon": "Dark neon layout, glowing gradient accents, photo cards with hover tilt, glass surfaces.",
  "magazine": "Magazine layout: oversized headline, photo strip, numbered sections with strong rules/dividers.",
};

// اگر ربات متن کامل را در topic بفرستد («موضوع - تم روشن - رنگ سبز»)،
// بخش‌های بعد از خط تیره به‌عنوان سبک جدا می‌شوند تا تم و رنگ گم نشوند.
const rawTopic = (process.env.SITE_TOPIC || process.env.SITE_PROMPT || "").trim();
const topicParts = rawTopic.split(/\s+[-–—]\s+/).map((s) => s.trim()).filter(Boolean);
const topic = topicParts[0] ||
  "Autonomous AI agent pipeline that designs and deploys custom business landing pages in minutes";
const style = [(process.env.SITE_STYLE || "").trim(), ...topicParts.slice(1)].filter(Boolean).join(" - ");
const requestedLang = (process.env.SITE_LANG || "").trim().toLowerCase(); // fa | en | ""
const visibility = (process.env.SITE_VISIBILITY || "public").trim().toLowerCase() === "private" ? "private" : "public";
const rebuild = process.env.SITE_REBUILD === "1";
const dryRun = process.env.DRY_RUN === "1";

const ai = dryRun ? null : new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const usedModels = {};

function isRetryable(err) {
  const s = Number(err?.status || err?.code || 0);
  if ([408, 409, 425, 429, 500, 502, 503, 504].includes(s)) return true;
  if (s === 404) return true; // مدل در دسترس نیست -> جایگزین
  const msg = String(err?.message || "");
  return /quota|rate|overload|unavailable|timeout|network|fetch failed|ECONN|ETIMEDOUT/i.test(msg);
}

async function generate(models, label, paramsBuilder) {
  // خطای 503 «ترافیک بالا» موقتی است: چند دور با مکث فزاینده روی همه مدل‌ها تلاش می‌شود.
  const waits = [8000, 20000, 45000];
  let lastErr;
  for (let round = 0; round <= waits.length; round++) {
    for (const model of models) {
      try {
        console.log(`⏳ [${label}] مدل: ${model}${round ? ` (دور ${round + 1})` : ""}`);
        const res = await ai.models.generateContent(paramsBuilder(model));
        usedModels[label] = model;
        return res;
      } catch (err) {
        lastErr = err;
        console.warn(`⚠️ [${label}] خطا در ${model}: ${err.status || err.code || err.message}`);
        if (!isRetryable(err)) throw err;
      }
    }
    if (round < waits.length) {
      console.log(`🕐 همه مدل‌ها موقتاً در دسترس نیستند؛ ${waits[round] / 1000} ثانیه صبر و تلاش دوباره...`);
      await new Promise((r) => setTimeout(r, waits[round]));
    }
  }
  throw lastErr || new Error(`${label}: همه مدل‌ها ناموفق بودند`);
}

function slugify(text) {
  const latin = text.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return latin.split("-").filter(Boolean).slice(0, 6).join("-").slice(0, 48);
}

function pickSlug(title) {
  const requested = slugify(process.env.SITE_SLUG || "");
  // شناسه‌های بی‌معنا مثل «ai» (از عنوان فارسیِ حاوی AI) قبول نمی‌شوند.
  const generic = new Set(["ai", "shervin", "shervin-ai", "site", "page", "landing"]);
  const fromTitle = slugify(title);
  const usable = fromTitle && fromTitle.length >= 4 && !generic.has(fromTitle) ? fromTitle : "";
  const base = requested || usable || slugify(topic) ||
    `site-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${crypto.randomBytes(2).toString("hex")}`;
  if (rebuild) return base;
  let slug = base, n = 2;
  while (fs.existsSync(path.join("sites", slug))) slug = `${base}-${n++}`;
  return slug;
}

function pickLayout(seedText) {
  const keys = Object.keys(LAYOUTS);
  const h = crypto.createHash("sha1").update(seedText).digest()[0];
  return keys[h % keys.length];
}

// ---------- Agent 1: blueprint ----------
async function runAgent1() {
  if (dryRun) return dryBlueprint();
  const langRule = requestedLang === "fa"
    ? "Write all copy in natural Persian and set direction to rtl."
    : requestedLang === "en"
      ? "Write all copy in English and set direction to ltr."
      : "Match the copy language to the topic language (Persian topic -> Persian copy, rtl; otherwise English, ltr).";
  const prompt = `
You are an elite conversion copywriter and UX architect for "${BRAND.name}" (by ${BRAND.creator}).
Design the blueprint for a landing page about the topic below. Do NOT write HTML.

Rules:
1. brandName MUST be "${BRAND.name}".
2. ${langRule}
3. theme.mode: "light" if the topic/style asks for a light look (تم روشن / light), "dark" if it asks for dark (تم تیره / dark); otherwise choose what fits the topic. If the style names a color (e.g. سبز/green, آبی/blue), primaryColor and accentColor MUST be shades of that color.
4. imageQueries: 3 short English photo search phrases (2-4 words each) naming concrete visible scenes/objects of this exact business, e.g. "children clothing rack", "kids fashion store". Never abstract words like "innovation" or "success".
5. layout: choose exactly one of ${Object.keys(LAYOUTS).join(", ")} — the one that best fits the topic and style.
6. Copy must be specific to the topic, never generic filler. No invented statistics presented as facts; metrics are illustrative labels.

Topic: ${topic}
${style ? `Visual style: ${style}` : ""}
`;
  const response = await generate(AGENT1_MODELS, "agent1", (model) => ({
    model,
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          brandName: { type: Type.STRING },
          title: { type: Type.STRING, description: "Short page title in the copy language" },
          direction: { type: Type.STRING, description: "'ltr' or 'rtl'" },
          layout: { type: Type.STRING },
          imageQueries: { type: Type.ARRAY, items: { type: Type.STRING } },
          theme: {
            type: Type.OBJECT,
            properties: {
              mode: { type: Type.STRING }, style: { type: Type.STRING },
              backgroundColor: { type: Type.STRING }, surfaceColor: { type: Type.STRING },
              textColor: { type: Type.STRING }, primaryColor: { type: Type.STRING },
              accentColor: { type: Type.STRING }, animationPlan: { type: Type.STRING },
            },
            required: ["mode", "style", "backgroundColor", "surfaceColor", "textColor", "primaryColor", "accentColor", "animationPlan"],
          },
          hero: {
            type: Type.OBJECT,
            properties: {
              badge: { type: Type.STRING }, headline: { type: Type.STRING },
              subheadline: { type: Type.STRING }, primaryCta: { type: Type.STRING },
              secondaryCta: { type: Type.STRING },
            },
            required: ["badge", "headline", "subheadline", "primaryCta", "secondaryCta"],
          },
          features: {
            type: Type.ARRAY,
            items: { type: Type.OBJECT, properties: { title: { type: Type.STRING }, description: { type: Type.STRING }, metric: { type: Type.STRING } }, required: ["title", "description", "metric"] },
          },
          workflowSteps: {
            type: Type.ARRAY,
            items: { type: Type.OBJECT, properties: { stepNumber: { type: Type.STRING }, title: { type: Type.STRING }, detail: { type: Type.STRING } }, required: ["stepNumber", "title", "detail"] },
          },
          faq: {
            type: Type.ARRAY,
            items: { type: Type.OBJECT, properties: { question: { type: Type.STRING }, answer: { type: Type.STRING } }, required: ["question", "answer"] },
          },
        },
        required: ["brandName", "title", "direction", "layout", "imageQueries", "theme", "hero", "features", "workflowSteps", "faq"],
      },
    },
  }));
  const blueprint = JSON.parse(response.text);
  blueprint.brandName = BRAND.name;
  if (!LAYOUTS[blueprint.layout]) blueprint.layout = pickLayout(topic);
  return blueprint;
}

// ---------- Images: Pexels (with key) -> Openverse (no key) ----------
async function fetchImages(queries) {
  if (dryRun) return [];
  const images = [];
  for (const q of (queries || []).slice(0, 3)) {
    try {
      if (process.env.UNSPLASH_ACCESS_KEY) {
        const r = await fetch(`https://api.unsplash.com/search/photos?query=${encodeURIComponent(q)}&per_page=2&orientation=landscape&content_filter=high`,
          { headers: { Authorization: `Client-ID ${process.env.UNSPLASH_ACCESS_KEY}` } });
        if (r.ok) {
          const data = await r.json();
          for (const p of data.results || []) images.push({ url: p.urls.regular, alt: p.alt_description || q, credit: `Photo by ${p.user.name} on Unsplash`, source: p.links.html });
          if (data.results?.length) continue;
        }
      }
      if (process.env.PEXELS_API_KEY) {
        const r = await fetch(`https://api.pexels.com/v1/search?query=${encodeURIComponent(q)}&per_page=2&orientation=landscape`,
          { headers: { Authorization: process.env.PEXELS_API_KEY } });
        if (r.ok) {
          const data = await r.json();
          for (const p of data.photos || []) images.push({ url: p.src.large, alt: p.alt || q, credit: `Photo by ${p.photographer} on Pexels`, source: p.url });
          continue;
        }
      }
      const r = await fetch(`https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}&license_type=commercial&size=large&page_size=6&filter_dead=false`);
      if (r.ok) {
        const data = await r.json();
        // فیلتر ربط: عنوان عکس باید دست‌کم یک واژه‌ی معنادار از جست‌وجو را داشته باشد؛
        // عکس بی‌ربط از نبودن عکس بدتر است.
        const words = q.toLowerCase().split(/\s+/).filter((w) => w.length > 3);
        let taken = 0;
        for (const p of data.results || []) {
          if (taken >= 2) break;
          const title = String(p.title || "").toLowerCase();
          if (!p.url?.startsWith("https://")) continue;
          if (words.length && !words.some((w) => title.includes(w))) continue;
          images.push({ url: p.url, alt: p.title || q, credit: p.attribution || "", source: p.foreign_landing_url || "" });
          taken++;
        }
      }
    } catch (e) {
      console.warn(`⚠️ عکس برای «${q}» گرفته نشد: ${e.message}`);
    }
    if (images.length >= 4) break;
  }
  const seen = new Set();
  return images.filter((i) => !seen.has(i.url) && seen.add(i.url)).slice(0, 4);
}

// ---------- Agent 2: HTML ----------
async function runAgent2(blueprint, images) {
  if (dryRun) return dryHtml(blueprint);
  const rtl = blueprint.direction === "rtl";
  const imageBlock = images.length
    ? `Use ONLY these real photo URLs (exact, do not invent others). Put the first in the hero, the rest in feature/showcase areas, with loading="lazy" and meaningful alt text:\n${images.map((i) => `- ${i.url} (alt: ${i.alt})`).join("\n")}`
    : "No photos are available; use CSS gradients and inline SVG illustration instead. Do not invent image URLs.";
  const prompt = `
You are an award-winning frontend engineer. Build a complete single-file responsive HTML5 landing page from the JSON blueprint.
Layout concept (follow it strictly): ${LAYOUTS[blueprint.layout]}
Theme mode: ${blueprint.theme.mode} — respect it 100%. Use the blueprint palette exactly: background ${blueprint.theme.backgroundColor}, surface ${blueprint.theme.surfaceColor}, text ${blueprint.theme.textColor}, primary ${blueprint.theme.primaryColor}, accent ${blueprint.theme.accentColor}. Primary/accent must visibly dominate buttons, headings accents and highlights; do not substitute your own colors.
${imageBlock}

Requirements:
- Tailwind via CDN, custom <style> with keyframe animations from theme.animationPlan, IntersectionObserver reveal-on-scroll, hover micro-interactions.
- <html lang="${rtl ? "fa" : "en"}" dir="${blueprint.direction}">. ${rtl ? "Load Google Font Vazirmatn." : "Load Inter and JetBrains Mono."}
- <title>${BRAND.name} | ${blueprint.title}</title>
- Sections: sticky nav (brand "${BRAND.name}" + topic-specific inline SVG logo, anchors #features #workflow #faq, primary CTA), hero, features, workflow, FAQ accordion, quick-start modal on CTA.
- Do NOT add a site-wide top bar. End the page with ONE compact footer only: brand name, one short line, and the anchor links, in a single row/block with small padding. No multi-column footer, no about text, no contact columns, no copyright block, no social links; the system injects its own slim branding bar after generation.
- Return ONLY raw HTML starting with <!DOCTYPE html>. No markdown fences.

Blueprint:
${JSON.stringify(blueprint, null, 2)}
`;
  const response = await generate(AGENT2_MODELS, "agent2", (model) => ({ model, contents: prompt }));
  return response.text.trim().replace(/^```html\s*/i, "").replace(/```\s*$/i, "").trim();
}

function validateHtml(html) {
  const problems = [];
  if (!/^<!DOCTYPE html>/i.test(html)) problems.push("doctype missing");
  if (!/<\/html>\s*$/i.test(html)) problems.push("closing </html> missing (truncated?)");
  if (html.length < 4000) problems.push(`suspiciously short (${html.length} chars)`);
  if (!/<title>.+<\/title>/i.test(html)) problems.push("title missing");
  return problems;
}

// هدر/فوتر برند را سیستم تزریق می‌کند، نه مدل؛ پایه‌ی مدل «رایگان با برند، پولی بدون برند».
function injectBranding(html, blueprint, images) {
  const rtl = blueprint.direction === "rtl";
  const credits = images.filter((i) => i.credit).map((i) => i.credit).join(" · ");
  const bar = `<div dir="ltr" style="position:fixed;inset:0 0 auto 0;z-index:9999;display:flex;justify-content:space-between;align-items:center;padding:6px 14px;font:600 12px/1.4 Inter,system-ui,sans-serif;color:#e5e7eb;background:rgba(10,14,28,.88);backdrop-filter:blur(8px)">
<a href="${BRAND.siteUrl}" style="color:#fff;text-decoration:none;display:flex;align-items:center;gap:8px"><img src="${BRAND.logoUrl}" alt="${BRAND.name} logo" style="width:24px;height:24px;border-radius:7px"> ${BRAND.name}</a>
<span style="opacity:.75">Generated by the ${BRAND.name} pipeline</span></div>
<div style="height:30px"></div>`;
  const footer = `<div dir="ltr" style="padding:12px 16px;text-align:center;font:400 12px/1.6 Inter,system-ui,sans-serif;color:#9ca3af;background:#070b16">
<span style="font-weight:700;color:#e5e7eb"><img src="${BRAND.logoUrl}" alt="${BRAND.name} logo" style="width:20px;height:20px;border-radius:6px;vertical-align:-5px"> ${BRAND.name}</span> · by ${BRAND.creator} ·
<a href="${BRAND.githubUrl}" target="_blank" rel="noopener noreferrer" style="color:#c7d2fe">GitHub</a> ·
<a href="${BRAND.xUrl}" target="_blank" rel="noopener noreferrer" style="color:#c7d2fe">X</a> ·
<a href="${BRAND.linkedinUrl}" target="_blank" rel="noopener noreferrer" style="color:#c7d2fe">LinkedIn</a>${credits ? `<div style="font-size:10px;opacity:.65;margin-top:4px">${credits}</div>` : ""}
</div>`;
  let out = html.replace(/<body([^>]*)>/i, `<body$1>\n${bar}`);
  out = out.replace(/<\/body>/i, `${footer}\n</body>`);
  if (out === html) throw new Error("تزریق برند ناموفق بود: تگ body پیدا نشد");
  return out;
}

function updateGallery() {
  const entries = [];
  if (fs.existsSync("sites")) {
    for (const slug of fs.readdirSync("sites")) {
      const metaPath = path.join("sites", slug, "meta.json");
      if (!fs.existsSync(metaPath)) continue;
      const meta = JSON.parse(fs.readFileSync(metaPath, "utf-8"));
      if (meta.visibility !== "public") continue;
      entries.push({ slug, title: meta.title, lang: meta.lang, layout: meta.layout, createdAt: meta.createdAt, url: `sites/${slug}/` });
    }
  }
  entries.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  fs.writeFileSync("gallery.json", JSON.stringify(entries, null, 2) + "\n", "utf-8");
  return entries;
}

async function main() {
  if (!dryRun && !process.env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY تنظیم نشده است");
  console.log(`📌 موضوع: ${topic.slice(0, 100)}`);
  const blueprint = await runAgent1();
  console.log(`✅ بلوپرینت: «${blueprint.title}» | ${blueprint.direction} | قالب ${blueprint.layout} | تم ${blueprint.theme.mode}`);
  const images = await fetchImages(blueprint.imageQueries);
  console.log(`🖼️ ${images.length} عکس مرتبط گرفته شد`);
  let html = await runAgent2(blueprint, images);
  const problems = validateHtml(html);
  if (problems.length) throw new Error(`خروجی نامعتبر، منتشر نشد: ${problems.join("; ")}`);
  html = injectBranding(html, blueprint, images);

  const slug = pickSlug(blueprint.title);
  const dir = path.join("sites", slug);
  fs.mkdirSync(dir, { recursive: true });
  const meta = {
    slug, title: blueprint.title, topic, style: style || null,
    lang: blueprint.direction === "rtl" ? "fa" : "en",
    layout: blueprint.layout, visibility,
    models: dryRun ? { agent1: "dry-run", agent2: "dry-run" } : usedModels,
    images: images.map(({ url, alt, credit, source }) => ({ url, alt, credit, source })),
    branding: true,
    createdAt: new Date().toISOString(),
  };
  fs.writeFileSync(path.join(dir, "index.html"), html, "utf-8");
  fs.writeFileSync(path.join(dir, "blueprint.json"), JSON.stringify(blueprint, null, 2) + "\n", "utf-8");
  fs.writeFileSync(path.join(dir, "meta.json"), JSON.stringify(meta, null, 2) + "\n", "utf-8");
  updateGallery();

  const result = { slug, title: blueprint.title, lang: meta.lang, visibility, models: meta.models, url: `${BRAND.siteUrl}sites/${slug}/` };
  fs.writeFileSync(".result.json", JSON.stringify(result, null, 2) + "\n", "utf-8");
  console.log(`🚀 ساخته شد: sites/${slug}/  →  ${result.url}`);
}

function dryBlueprint() {
  return {
    brandName: BRAND.name, title: "Dry Run Sample", direction: "ltr", layout: pickLayout(topic),
    imageQueries: ["modern office"],
    theme: { mode: "dark", style: "dry", backgroundColor: "#0a0e1c", surfaceColor: "#111827", textColor: "#f9fafb", primaryColor: "#7c3aed", accentColor: "#06b6d4", animationPlan: "fade-up" },
    hero: { badge: "Dry run", headline: "Pipeline test page", subheadline: "Generated without an API key to verify slug, branding injection, gallery and validation.", primaryCta: "Start", secondaryCta: "Learn more" },
    features: [{ title: "Slug folders", description: "Each request gets its own folder.", metric: "1 request = 1 site" }],
    workflowSteps: [{ stepNumber: "1", title: "Brief", detail: "Topic arrives from Telegram." }],
    faq: [{ question: "Is this real?", answer: "No, it is a dry-run sample." }],
  };
}
function dryHtml(bp) {
  const filler = "<p>Pipeline verification content. ".repeat(120) + "</p>";
  return `<!DOCTYPE html>\n<html lang="en" dir="ltr"><head><meta charset="utf-8"><title>${BRAND.name} | ${bp.title}</title></head>\n<body><main><h1>${bp.hero.headline}</h1>${filler}</main></body></html>`;
}

main().catch((err) => { console.error("❌", err.message); process.exit(1); });
