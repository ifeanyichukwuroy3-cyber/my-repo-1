const $ = id => document.getElementById(id);
const promptBox = $("prompt");
const SUPABASE_URL = "https://rmmvgfmqnfpbbajgvwpv.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_x6H3NENYemso83aqDjE_dA_q9HK3LbB";
let mode = "text";
let selectedFile = null;
let accessToken = localStorage.getItem("novaAccessToken") || "";
let currentUser = null;
let isOwner = false;

function showNotice(message, error = false) {
  const box = $("notice");
  box.textContent = message;
  box.classList.remove("hidden", "error");
  if (error) box.classList.add("error");
}
function hideNotice() { $("notice").classList.add("hidden"); }
function authMessage(message, error = false) {
  const box = $("authNotice");
  box.textContent = message;
  box.classList.remove("hidden", "error");
  if (error) box.classList.add("error");
}
function ownerMessage(message, error = false) {
  const box = $("ownerNotice");
  box.textContent = message;
  box.classList.remove("hidden", "error");
  if (error) box.classList.add("error");
}
function setOwnerActive() {
  isOwner = true;
  $("ownerSignedOut").classList.add("hidden");
  $("ownerSignedIn").classList.remove("hidden");
  $("account").classList.add("hidden");
  $("generate").disabled = false;
  $("modeLabel").textContent = "Admin · Video studio";
}
function setOwnerInactive() {
  isOwner = false;
  $("ownerSignedOut").classList.remove("hidden");
  $("ownerSignedIn").classList.add("hidden");
  $("account").classList.remove("hidden");
}
function setSignedIn(user, token) {
  currentUser = user;
  accessToken = token || accessToken;
  if (accessToken) localStorage.setItem("novaAccessToken", accessToken);
  $("authSignedOut").classList.add("hidden");
  $("authSignedIn").classList.remove("hidden");
  $("signedInEmail").textContent = user.email || "Signed in";
  $("generate").disabled = false;
}
function setSignedOut() {
  currentUser = null;
  accessToken = "";
  localStorage.removeItem("novaAccessToken");
  $("authSignedIn").classList.add("hidden");
  $("authSignedOut").classList.remove("hidden");
  $("generate").disabled = !isOwner;
}
async function supabaseAuth(path, body) {
  const response = await fetch(SUPABASE_URL + "/auth/v1/" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: SUPABASE_PUBLISHABLE_KEY },
    body: JSON.stringify(body)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.msg || data.message || data.error_description || data.error || "Authentication failed.");
  return data;
}
async function restoreSession() {
  if (!accessToken) return setSignedOut();
  try {
    const response = await fetch(SUPABASE_URL + "/auth/v1/user", {
      headers: { apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: "Bearer " + accessToken }
    });
    if (!response.ok) throw new Error("Session expired");
    setSignedIn(await response.json(), accessToken);
  } catch {
    setSignedOut();
    authMessage("Please sign in to continue.");
  }
}
async function restoreOwnerSession() {
  try {
    const response = await fetch("/api/status");
    const data = await response.json();
    if (data.isOwner) {
      setOwnerActive();
      return true;
    }
  } catch {}
  setOwnerInactive();
  await restoreSession();
  return false;
}
$("ownerForm").addEventListener("submit", async event => {
  event.preventDefault();
  const button = $("ownerSubmit");
  button.disabled = true;
  try {
    const response = await fetch("/api/admin/claim", {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({passcode: $("ownerPasscode").value})
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "Could not unlock Admin access.");
    $("ownerPasscode").value = "";
    setOwnerActive();
    ownerMessage("Owner access is active on this browser for up to 30 days.");
  } catch (err) {
    ownerMessage(err.message, true);
  } finally {
    button.disabled = false;
  }
});
$("ownerSignOut").addEventListener("click", async () => {
  try { await fetch("/api/admin/logout", {method: "POST"}); }
  finally {
    setOwnerInactive();
    setSignedOut();
    ownerMessage("Admin session ended.");
  }
});
$("authForm").addEventListener("submit", async event => {
  event.preventDefault();
  const email = $("authEmail").value.trim();
  const password = $("authPassword").value;
  const action = $("authAction").value;
  $("authSubmit").disabled = true;
  try {
    if (action === "signup") {
      const result = await supabaseAuth("signup", { email, password });
      if (!result.access_token) {
        authMessage("Account created. Check your email for a confirmation link, then sign in.");
      } else {
        setSignedIn(result.user, result.access_token);
        authMessage("Your Nova AI account is ready.");
      }
    } else {
      const result = await supabaseAuth("token?grant_type=password", { email, password });
      setSignedIn(result.user, result.access_token);
      authMessage("You're signed in to Nova AI.");
    }
  } catch (err) {
    authMessage(err.message, true);
  } finally {
    $("authSubmit").disabled = false;
  }
});
$("authMode").addEventListener("click", () => {
  const signup = $("authAction").value !== "signup";
  $("authAction").value = signup ? "signup" : "login";
  $("authSubmit").textContent = signup ? "Create account" : "Sign in";
  $("authMode").textContent = signup ? "Already have an account? Sign in" : "New to Nova AI? Create an account";
});
$("signOut").addEventListener("click", async () => {
  try {
    if (accessToken) {
      await fetch(SUPABASE_URL + "/auth/v1/logout", {
        method: "POST",
        headers: { apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: "Bearer " + accessToken }
      });
    }
  } finally {
    setSignedOut();
    authMessage("You have signed out.");
  }
});

promptBox.addEventListener("input", () => $("charCount").textContent = `${promptBox.value.length} / 1,500`);
document.querySelectorAll(".tab").forEach(tab => tab.addEventListener("click", () => {
  document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
  tab.classList.add("active");
  mode = tab.dataset.tab;
  $("imageUpload").classList.toggle("hidden", mode !== "image");
  hideNotice();
}));
$("imageFile").addEventListener("change", e => {
  selectedFile = e.target.files[0] || null;
  $("fileName").textContent = selectedFile ? selectedFile.name : "";
  if (selectedFile && selectedFile.size > 3.5 * 1024 * 1024) {
    showNotice("Please choose an image smaller than 3.5 MB.", true);
    selectedFile = null;
    e.target.value = "";
    $("fileName").textContent = "";
  }
  if (selectedFile && !["image/png", "image/jpeg", "image/webp"].includes(selectedFile.type)) {
    showNotice("Please choose a PNG, JPG, or WEBP image.", true);
    selectedFile = null;
    e.target.value = "";
    $("fileName").textContent = "";
  }
});
$("ratio").addEventListener("change", () => {
  const value = $("ratio").value;
  $("previewRatio").textContent = `${value} · ${value === "9:16" ? "Portrait" : value === "1:1" ? "Square" : "Landscape"}`;
});
$("duration").addEventListener("change", () => $("previewDuration").textContent = `${$("duration").value} seconds`);
$("surprise").addEventListener("click", () => {
  const ideas = [
    "A tiny robot discovers a field of glowing flowers at sunrise, gentle camera push-in, dreamy cinematic lighting.",
    "A futuristic city floating above the clouds, airships drifting between glass towers, wide cinematic shot.",
    "A curious fox walking through an enchanted forest filled with fireflies, soft mist, magical atmosphere.",
    "An underwater train gliding past a coral city, shafts of sunlight, smooth tracking camera movement."
  ];
  promptBox.value = ideas[Math.floor(Math.random() * ideas.length)];
  promptBox.dispatchEvent(new Event("input"));
});
function getHistory() {
  try { return JSON.parse(localStorage.getItem("novaHistory") || "[]"); } catch { return []; }
}
function renderHistory() {
  const list = getHistory();
  const el = $("historyList");
  if (!list.length) {
    el.innerHTML = '<div class="empty-history"><span>✧</span><p>Your creations will show up here.</p></div>';
    return;
  }
  el.innerHTML = list.map(item => `<article class="history-item"><strong title="${escapeHtml(item.prompt)}">${escapeHtml(item.prompt)}</strong><small>${escapeHtml(item.date)} · ${escapeHtml(item.ratio)} · ${escapeHtml(item.duration)}s</small><span class="demo-tag">${item.real ? "VIDEO CREATED" : "DEMO REQUEST"}</span></article>`).join("");
}
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
$("clearHistory").addEventListener("click", () => {
  localStorage.removeItem("novaHistory");
  renderHistory();
});
function fileAsDataUri(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read the selected image."));
    reader.readAsDataURL(file);
  });
}
function wait(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }
async function waitForVideo(taskId) {
  for (let attempt = 0; attempt < 48; attempt += 1) {
    await wait(5000);
    const response = await fetch("/api/tasks/" + encodeURIComponent(taskId));
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "Could not check video progress.");
    if (result.status === "succeeded" && result.videoUrl) return result.videoUrl;
    if (result.status === "failed") throw new Error(result.error || "Video generation failed.");
  }
  throw new Error("This video is taking longer than expected. Your task may still be processing; try again later.");
}
function showGeneratedVideo(videoUrl) {
  const video = $("generatedVideo");
  video.src = videoUrl;
  video.classList.remove("hidden");
  $("previewVisual").classList.add("hidden");
  $("previewOverlay").classList.add("hidden");
  const downloadLink = $("downloadVideo");
  downloadLink.href = videoUrl;
  downloadLink.classList.remove("hidden");
}
$("generate").addEventListener("click", async () => {
  hideNotice();
  if (!isOwner && (!accessToken || !currentUser)) return showNotice("Unlock Admin access or sign in first.", true);
  if (!isOwner) return showNotice("Real provider generation is temporarily limited to the owner until daily credit protection is finished.", true);
  const prompt = promptBox.value.trim();
  if (prompt.length < 8) return showNotice("Add a little more detail to your prompt before generating.", true);
  if (mode === "image" && !selectedFile) return showNotice("Choose an image to use as your starting frame.", true);

  const button = $("generate");
  button.disabled = true;
  button.innerHTML = '<span>✦</span> Sending request…';
  try {
    const body = {
      prompt,
      ratio: $("ratio").value,
      duration: $("duration").value,
      style: $("style").value
    };
    if (mode === "image") body.imageData = await fileAsDataUri(selectedFile);
    const headers = {"Content-Type": "application/json"};
    if (accessToken && currentUser) headers.Authorization = "Bearer " + accessToken;
    const response = await fetch("/api/generate", { method: "POST", headers, body: JSON.stringify(body) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Something went wrong.");

    if (result.mode === "provider" && result.job && result.job.id) {
      button.innerHTML = '<span>✦</span> Generating video…';
      showNotice("Your video is generating. Please keep this page open; this can take a few minutes.");
      const videoUrl = await waitForVideo(result.job.id);
      showGeneratedVideo(videoUrl);
      const history = getHistory();
      history.unshift({
        prompt, ratio: body.ratio, duration: body.duration,
        date: new Date().toLocaleString(), id: result.job.id, real: true
      });
      localStorage.setItem("novaHistory", JSON.stringify(history.slice(0, 12)));
      renderHistory();
      showNotice("Your video is ready. You can play it or download it to your PC.");
    } else {
      const history = getHistory();
      history.unshift({
        prompt, ratio: body.ratio, duration: body.duration,
        date: new Date().toLocaleString(), id: result.job && result.job.id, real: false
      });
      localStorage.setItem("novaHistory", JSON.stringify(history.slice(0, 12)));
      renderHistory();
      showNotice(result.message || "Your request was received.");
    }
  } catch (err) {
    showNotice(err.message || "Could not reach the server. Is it running?", true);
  } finally {
    button.disabled = false;
    button.innerHTML = '<span>✦</span> Generate video <b>→</b>';
  }
});
async function loadStatus() {
  try {
    const r = await fetch("/api/status");
    const data = await r.json();
    $("modeLabel").textContent = data.isOwner ? (data.mode === "provider" ? "Admin · Video provider ready" : "Admin · Demo mode") :
      data.authConfigured ? (data.mode === "demo" ? "Demo mode · Sign-in enabled" : "Provider mode") : "Setup required";
    if (!data.ownerConfigured) ownerMessage("Admin setup is waiting for two private Render environment variables.", true);
    if (data.provider === "runway" && !data.configured) ownerMessage("Runway is selected but its private API key has not been configured.", true);
  } catch { $("modeLabel").textContent = "Offline"; }
}
renderHistory();
restoreOwnerSession();
loadStatus();
