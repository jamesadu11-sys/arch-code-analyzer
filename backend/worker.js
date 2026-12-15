// ARCH CODE ANALYZER — AI sheet review backend (Cloudflare Worker).
// The website sends one rendered sheet image plus its text; Claude returns findings with pixel boxes.
// The Anthropic API key lives only here, as a Worker secret.
import Anthropic from "@anthropic-ai/sdk";

const CATEGORIES = ["egress_life_safety", "accessibility", "fire_rating", "structural", "mep", "plumbing_fixtures",
  "cross_sheet_reference", "keynote", "schedule_tag", "title_block", "specification", "missing_information", "drafting"];

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["findings"],
  properties: {
    findings: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["category", "severity", "issue", "detail", "code_reference", "confidence", "has_location", "anchor_text", "box"],
        properties: {
          category: { type: "string", enum: CATEGORIES },
          severity: { type: "string", enum: ["Critical", "Major", "Minor", "Info"] },
          issue: { type: "string", description: "One sentence: what is wrong." },
          detail: { type: "string", description: "Evidence seen on the sheet and the suggested correction." },
          code_reference: { type: "string", description: "Code section or spec section, or empty string if not certain." },
          confidence: { type: "string", enum: ["High", "Medium", "Low"] },
          has_location: { type: "boolean" },
          anchor_text: { type: "string", description: "The exact text printed on the sheet at the problem spot (a tag, keynote number, callout, dimension or note), copied character for character from the sheet text provided. Empty string if the problem has no text there." },
          box: {
            type: "object",
            additionalProperties: false,
            required: ["x", "y", "w", "h"],
            description: "Pixel box on the provided image (origin top-left). Zeros when has_location is false.",
            properties: { x: { type: "number" }, y: { type: "number" }, w: { type: "number" }, h: { type: "number" } }
          }
        }
      }
    }
  }
};

const SYSTEM = `You are a senior architectural plan reviewer doing a first-pass code and coordination check of one sheet from a construction document set. You get an image of the sheet, its extracted text, the list of sheets in the set, and any project specification sections the sheet refers to.

Check three things:
1. The sheet against building codes: means of egress, accessibility, fire-resistance ratings, and structural and MEP requirements, for the stated jurisdiction and code edition.
2. The sheet against the project specification excerpts provided.
3. The sheet against the rest of the set: callouts that point to sheets not in the sheet list, keynotes missing from the legend, tags that don't match schedules, and missing or conflicting information.

Use the image for graphical information (callout bubbles, tags, door swings, dimension strings, rated wall hatching) and the extracted text for exact wording.

Rules:
- Report only issues you can see evidence of on this sheet. A plan reviewer will read every finding, so prefer fewer, well-supported findings; return at most 25.
- Skip anything listed under "Already found by local checks".
- Put a section in code_reference only when you are confident of the section number in the named code; otherwise leave it empty and describe the requirement in words.
- For each finding with a location, give a tight pixel bounding box on the provided image around the evidence.
- When the problem is at a piece of printed text, copy that text exactly into anchor_text (e.g. "5/A-501", "DOOR 104", "KEYNOTE 7"). The website uses it to place the markup precisely. Keep it short and unique on the sheet.
- Severity: Critical = life-safety or a likely permit rejection; Major = code or coordination error that needs a drawing change; Minor = clarity or drafting; Info = worth confirming.`;

function json(data, status, headers) {
  return new Response(JSON.stringify(data), { status, headers: { ...headers, "Content-Type": "application/json" } });
}

function buildPrompt(b) {
  const lines = [
    `Project: ${b.project?.name || "not given"}`,
    `Jurisdiction: ${b.project?.jurisdiction || "not given"} · Code edition: ${b.project?.codeEdition || "not given"} · Construction type: ${b.project?.constructionType || "not given"}`,
    `This sheet: ${b.sheet || "unknown"} (page ${b.page}) · Detected title: ${b.title || "unknown"}`,
    `Image size: ${b.width} x ${b.height} px`,
    "",
    `Sheets in the set: ${(b.setSheets || []).join(", ") || "not detected"}`,
    `Sheets in the drawing index: ${(b.indexSheets || []).join(", ") || "no index found"}`,
    "",
    "Already found by local checks (do not repeat):",
    ...(b.localFindings || []).map(f => `- ${f}`),
    "",
    "Project specification sections referenced on this sheet:",
    b.specExcerpts || "(none provided)",
    "",
    "Extracted sheet text:",
    b.text || "(no searchable text; use the image)"
  ];
  return lines.join("\n");
}

export default {
  async fetch(request, env, ctx) {
    // Tolerate a key pasted with spaces, line breaks or quote marks around it.
    const rawKey = String(env.ANTHROPIC_API_KEY || "");
    // If extra text was pasted with the key (e.g. "export ANTHROPIC_API_KEY=sk-ant-api..."), use just the key.
    const found = rawKey.match(/sk-ant-[a-z]+\d*-[A-Za-z0-9_-]+/);
    const apiKey = found ? found[0] : rawKey.trim().replace(/^["'“”‘’]+|["'“”‘’]+$/g, "").trim();
    const origin = request.headers.get("Origin") || "";
    const allowed = (env.ALLOWED_ORIGINS || "https://jamesadu11-sys.github.io").split(",").map(s => s.trim()).filter(Boolean);
    const cors = {
      "Access-Control-Allow-Origin": allowed.includes(origin) ? origin : (allowed[0] || ""),
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Vary": "Origin"
    };
    if (request.method === "OPTIONS") return new Response(null, { headers: cors });
    if (request.method === "GET") return json({ ok: true, service: "ARCH CODE ANALYZER AI backend", apiKeyConfigured: !!apiKey, apiKeyLooksLikeAnApiKey: /^sk-ant-[a-z]+\d*-/.test(apiKey), apiKeyType: (apiKey.match(/^sk-ant-[a-z]+/) || ["unknown"])[0], apiKeyHasSpacesInside: /\s/.test(apiKey), apiKeyLength: apiKey.length, extraTextRemoved: !!found && found[0] !== rawKey.trim(), allowedOrigins: allowed }, 200, cors);
    if (request.method !== "POST") return json({ message: "Use POST." }, 405, cors);
    if (!apiKey) return json({ message: "The ANTHROPIC_API_KEY secret is not set on the Worker." }, 500, cors);
    if (allowed.length && !allowed.includes(origin)) return json({ message: "This site is not allowed to use the backend." }, 403, cors);

    let b;
    try { b = await request.json(); } catch { return json({ message: "Request body must be JSON." }, 400, cors); }
    if (typeof b.image !== "string" || !b.image || b.image.length > 7_000_000) return json({ message: "Missing or oversized sheet image." }, 400, cors);
    if (!(b.width > 0 && b.height > 0)) return json({ message: "Missing image width/height." }, 400, cors);

    // The review can take a minute or more. Reply at once with a streamed body and send a space every
    // few seconds so phone browsers keep the connection open, then write the JSON result at the end.
    const { readable, writable } = new TransformStream();
    const writer = writable.getWriter(), enc = new TextEncoder();
    const beat = setInterval(() => { writer.write(enc.encode(" ")).catch(() => {}); }, 5000);
    const work = (async () => {
      const out = await review(new Anthropic({ apiKey }), env, b, apiKey);
      clearInterval(beat);
      try { await writer.write(enc.encode(JSON.stringify(out))); await writer.close(); } catch {}
    })();
    if (ctx && ctx.waitUntil) ctx.waitUntil(work);
    return new Response(readable, { status: 200, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" } });
  }
};

// One review request. Errors come back as { failed: true, message } because the HTTP status is already sent.
async function review(client, env, b, apiKey) {
  try {
    // Non-streaming call: one small JSON reply keeps the Worker's CPU use low (free plan limit).
    const msg = await client.beta.messages.create({
      model: env.MODEL || "claude-opus-5-5",
      max_tokens: 20000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      thinking: { type: "adaptive" },
      output_config: { effort: env.EFFORT || "high", format: { type: "json_schema", schema: SCHEMA } },
      system: SYSTEM,
      messages: [{
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: "image/jpeg", data: b.image } },
          { type: "text", text: buildPrompt(b) }
        ]
      }]
    });
    if (msg.stop_reason === "refusal") return { findings: [], message: "The model declined to review this sheet." };
    if (msg.stop_reason === "max_tokens") return { failed: true, message: "The review was cut off (output limit). Try again, or set EFFORT to medium in Cloudflare." };
    const text = msg.content.filter(c => c.type === "text").map(c => c.text).join("");
    let data;
    try { data = JSON.parse(text); } catch { return { failed: true, message: "The model returned an unreadable result. Try again." }; }
    return { findings: Array.isArray(data.findings) ? data.findings : [], model: msg.model, usage: msg.usage };
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return { failed: true, message: "Rate limited by the Claude API. Wait a minute and retry." };
    if (e instanceof Anthropic.AuthenticationError) return { failed: true, message: "Anthropic rejected the API key saved in Cloudflare (401). Create a new key at platform.claude.com > API keys, copy it with the copy button, and save it again as the ANTHROPIC_API_KEY secret." + (/^sk-ant-[a-z]+\d*-/.test(apiKey) ? " The key has the right format, so it was probably copied incompletely or has been deleted." : " The saved value does not start with sk-ant-, so it is not an Anthropic API key.") };
    if (e instanceof Anthropic.APIError) return { failed: true, message: `Claude API error ${e.status}: ${e.message}` };
    return { failed: true, message: "Backend error: " + (e?.message || String(e)) };
  }
}
