const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const PORT = Number(process.env.PORT || 3000);
const PUBLIC = path.join(__dirname, "public");
const SUPABASE_URL = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
const SUPABASE_PUBLISHABLE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY || "";
const OWNER_COOKIE = "nova_owner_session";
const OWNER_SESSION_SECONDS = 30 * 24 * 60 * 60;
const claimAttempts = new Map();
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml"
};

function send(res, status, data, type = "application/json; charset=utf-8") {
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" });
  res.end(type.startsWith("application/json") ? JSON.stringify(data) : data);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", chunk => {
      raw += chunk;
      if (raw.length > 100_000) {
        reject(new Error("Request is too large"));
        req.destroy();
      }
    });
    req.on("end", () => {
      try { resolve(JSON.parse(raw || "{}")); } catch { reject(new Error("Invalid JSON")); }
    });
    req.on("error", reject);
  });
}
function getCookie(req, name) {
  const cookies = String(req.headers.cookie || "").split(";");
  for (const part of cookies) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    if (part.slice(0, index).trim() === name) return decodeURIComponent(part.slice(index + 1).trim());
  }
  return "";
}
function signOwnerSession(payload) {
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = crypto.createHmac("sha256", process.env.NOVA_SESSION_SECRET).update(encoded).digest("base64url");
  return encoded + "." + signature;
}
function verifyOwnerSession(req) {
  const secret = process.env.NOVA_SESSION_SECRET || "";
  if (secret.length < 32) return false;
  const token = getCookie(req, OWNER_COOKIE);
  const [encoded, signature, extra] = token.split(".");
  if (!encoded || !signature || extra) return false;
  const expected = crypto.createHmac("sha256", secret).update(encoded).digest();
  let supplied;
  try { supplied = Buffer.from(signature, "base64url"); } catch { return false; }
  if (supplied.length !== expected.length || !crypto.timingSafeEqual(supplied, expected)) return false;
  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    return payload.owner === true && Number(payload.exp) > Math.floor(Date.now() / 1000);
  } catch { return false; }
}
function setOwnerCookie(res, token) {
  res.setHeader("Set-Cookie", OWNER_COOKIE + "=" + encodeURIComponent(token) +
    "; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=" + OWNER_SESSION_SECONDS);
}
function clearOwnerCookie(res) {
  res.setHeader("Set-Cookie", OWNER_COOKIE + "=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0");
}
function checkClaimRate(req) {
  const key = req.socket.remoteAddress || "unknown";
  const now = Date.now();
  const entry = claimAttempts.get(key);
  if (!entry || now - entry.startedAt > 15 * 60 * 1000) {
    claimAttempts.set(key, { startedAt: now, count: 0 });
  }
  const current = claimAttempts.get(key);
  if (current.count >= 5) return false;
  current.count += 1;
  return true;
}
async function verifyUser(req) {
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
    throw new Error("Nova AI sign-in is not configured on the server yet.");
  }
  const authorization = req.headers.authorization || "";
  if (!authorization.startsWith("Bearer ")) throw new Error("Please sign in to Nova AI first.");
  const response = await fetch(SUPABASE_URL + "/auth/v1/user", {
    headers: {
      apikey: SUPABASE_PUBLISHABLE_KEY,
      Authorization: authorization
    }
  });
  if (!response.ok) throw new Error("Your session is invalid or expired. Please sign in again.");
  return response.json();
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);

  if (req.method === "GET" && url.pathname === "/api/status") {
    return send(res, 200, {
      provider: process.env.VIDEO_PROVIDER || "demo",
      configured: Boolean(process.env.VIDEO_API_KEY && process.env.VIDEO_API_URL),
      authConfigured: Boolean(SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY),
      ownerConfigured: Boolean(process.env.NOVA_OWNER_PASSCODE && (process.env.NOVA_SESSION_SECRET || "").length >= 32),
      isOwner: verifyOwnerSession(req),
      mode: (process.env.VIDEO_PROVIDER || "demo") === "demo" ? "demo" : "provider"
    });
  }

  if (req.method === "POST" && url.pathname === "/api/admin/claim") {
    let body;
    try { body = await readBody(req); }
    catch (err) { return send(res, 400, { error: err.message }); }
    const expectedPasscode = process.env.NOVA_OWNER_PASSCODE || "";
    const sessionSecret = process.env.NOVA_SESSION_SECRET || "";
    if (expectedPasscode.length < 20 || sessionSecret.length < 32) {
      return send(res, 503, { error: "Admin access is not configured yet. Add NOVA_OWNER_PASSCODE and NOVA_SESSION_SECRET in Render." });
    }
    if (!checkClaimRate(req)) return send(res, 429, { error: "Too many attempts. Please wait 15 minutes before trying again." });
    const submitted = String(body.passcode || "");
    const submittedHash = crypto.createHash("sha256").update(submitted).digest();
    const expectedHash = crypto.createHash("sha256").update(expectedPasscode).digest();
    if (!crypto.timingSafeEqual(submittedHash, expectedHash)) {
      return send(res, 401, { error: "That owner passcode is not correct." });
    }
    claimAttempts.delete(req.socket.remoteAddress || "unknown");
    const now = Math.floor(Date.now() / 1000);
    const token = signOwnerSession({ owner: true, iat: now, exp: now + OWNER_SESSION_SECONDS });
    setOwnerCookie(res, token);
    return send(res, 200, { success: true, isOwner: true, message: "Owner access is active on this browser for 30 days." });
  }

  if (req.method === "POST" && url.pathname === "/api/admin/logout") {
    clearOwnerCookie(res);
    return send(res, 200, { success: true });
  }

  if (req.method === "POST" && url.pathname === "/api/generate") {
    let body;
    try { body = await readBody(req); }
    catch (err) { return send(res, 400, { error: err.message }); }

    const prompt = String(body.prompt || "").trim();
    if (prompt.length < 8) return send(res, 400, { error: "Please write a more detailed prompt (at least 8 characters)." });
    if (prompt.length > 1500) return send(res, 400, { error: "Prompt must be 1,500 characters or fewer." });

    const isOwner = verifyOwnerSession(req);
    if (!isOwner) {
      try { await verifyUser(req); }
      catch (err) { return send(res, 401, { error: err.message }); }
    }

    // Demo requests do not consume daily credits. Real provider generation and
    // the daily-credit reservation flow still need to be integrated.
    if ((process.env.VIDEO_PROVIDER || "demo") !== "demo") {
      if (!process.env.VIDEO_API_KEY || !process.env.VIDEO_API_URL) {
        return send(res, 503, { error: "Video provider credentials are not configured on the server yet." });
      }
      return send(res, 501, {
        error: "Your provider credentials are present, but the provider-specific API adapter still needs to be added in server.js. See README.md."
      });
    }

    return send(res, 200, {
      mode: "demo",
      message: "Demo request received. Connect a video provider to render a real video. Demo requests do not use your daily credit.",
      job: {
        id: "demo-" + Date.now(),
        prompt,
        status: "demo",
        createdAt: new Date().toISOString()
      }
    });
  }

  if (req.method !== "GET" && req.method !== "HEAD") {
    return send(res, 405, { error: "Method not allowed" });
  }

  let requested;
  try { requested = url.pathname === "/" ? "/index.html" : decodeURIComponent(url.pathname); }
  catch { return send(res, 400, { error: "Invalid path" }); }
  const filePath = path.resolve(PUBLIC, "." + requested);
  if (!filePath.startsWith(PUBLIC + path.sep)) return send(res, 403, { error: "Forbidden" });

  fs.readFile(filePath, (err, data) => {
    if (err) return send(res, 404, "Not found", "text/plain; charset=utf-8");
    res.writeHead(200, { "Content-Type": MIME[path.extname(filePath)] || "application/octet-stream" });
    if (req.method === "HEAD") return res.end();
    res.end(data);
  });
});

server.listen(PORT, () => console.log(`Nova AI is running at http://localhost:${PORT}`));
