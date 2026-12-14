import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./supabase-config.js";

const $ = (id) => document.getElementById(id);
const CONFIGURED =
  SUPABASE_URL.startsWith("https://") &&
  !SUPABASE_URL.includes("YOUR_PROJECT_REF") &&
  SUPABASE_PUBLISHABLE_KEY.startsWith("sb_publishable_") &&
  !SUPABASE_PUBLISHABLE_KEY.includes("YOUR_PUBLIC_KEY");

const supabase = CONFIGURED
  ? createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY)
  : null;

const video = $("video");
const canvas = $("captureCanvas");
const ctx = canvas.getContext("2d", { willReadFrequently: true });

let stream = null;
let capturedImage = false;
let samplePoints = [];
let currentAnalysis = null;
let currentUser = null;

function showPage(page) {
  const target = page === "analysis" && !currentUser ? "auth" : page === "history" && !currentUser ? "auth" : page;
  document.querySelectorAll(".page-section").forEach(section => section.classList.add("hidden"));
  const active = $( `page-${target}` );
  if (active) active.classList.remove("hidden");
  document.querySelectorAll("[data-go]").forEach(link => link.classList.toggle("active", link.dataset.go === target));
  window.scrollTo({ top: 0, behavior: "smooth" });
}

document.querySelectorAll("[data-go]").forEach(control => {
  control.addEventListener("click", event => {
    event.preventDefault();
    const page = control.dataset.go;
    if (page === "analysis" && !currentUser) return showPage("auth");
    if (page === "history" && !currentUser) return showPage("auth");
    showPage(page);
  });
});
$("startAnalysisBtn").addEventListener("click", () => showPage("auth"));
$("headerAuthBtn").addEventListener("click", () => showPage(currentUser ? "analysis" : "auth"));

const SEASONS = {
  spring: {
    name: "Spring / Хавар",
    traits: "Дулаан · цайвар · цэвэр",
    colors: [
      ["Peach", "#F1B49A"], ["Coral", "#E9785B"], ["Warm ivory", "#F4E6C8"],
      ["Butter yellow", "#E9CE72"], ["Fresh green", "#83A978"], ["Turquoise", "#54A8A3"]
    ],
    advice: "Тоорын, шүрэн, warm ivory, цэвэр ногоон, зөөлөн turquoise өнгийг нүүрний дэргэд эхэлж харьцуул.",
    caution: "Хэт хүйтэн саарал, мөсөн пастель, маш бараан өнгө нүүрний өнгийг хэрхэн өөрчилж байгааг харьцуул.",
  },
  summer: {
    name: "Summer / Зун",
    traits: "Сэрүүн · зөөлөн · бүдэг",
    colors: [
      ["Dusty rose", "#C9879B"], ["Mauve", "#A987A8"], ["Lavender", "#B9AED0"],
      ["Powder blue", "#91B2CE"], ["Slate blue", "#718DA7"], ["Cool berry", "#A94D70"]
    ],
    advice: "Dusty rose, mauve, lavender, powder blue, slate blue, cool berry red өнгийг эхэлж турш.",
    caution: "Mustard, улбар шар, tomato red нь True Summer-д ихэвчлэн дулаан/тод байж болно. Light, Soft Summer дэд төрөлд өнгөний сонголт өөр байна.",
  },
  autumn: {
    name: "Autumn / Намар",
    traits: "Дулаан · баялаг · газрын өнгө",
    colors: [
      ["Terracotta", "#B96646"], ["Rust", "#A65332"], ["Mustard", "#C09A3E"],
      ["Olive", "#71804C"], ["Warm teal", "#397E78"], ["Camel", "#C29A6B"]
    ],
    advice: "Terracotta, rust, olive, warm teal, camel болон зөөлөн mustard өнгийг нүүрний дэргэд харьцуул.",
    caution: "Мөсөн цагаан, хэт хүйтэн ягаан, хурц blue-red өнгийг дулаан сонголттой харьцуул.",
  },
  winter: {
    name: "Winter / Өвөл",
    traits: "Сэрүүн · тод · өндөр контраст",
    colors: [
      ["Blue-red", "#C51D4A"], ["Cobalt", "#2456A6"], ["Emerald", "#08765F"],
      ["Fuchsia", "#B51D83"], ["Icy white", "#F0F4F8"], ["Black", "#171717"]
    ],
    advice: "Cobalt, emerald, fuchsia, blue-red болон хар-цагаан контрасттай өнгийг харьцуул.",
    caution: "Хэт бүдэг, шаргал бор, улбар шар өнгийг бусад сэрүүн өнгөтэй харьцуул.",
  },
};

function setMessage(id, text, kind = "") {
  const el = $(id);
  el.textContent = text;
  el.className = `message ${kind}`;
}
function setCameraMessage(text) { $("cameraMessage").textContent = text; }
function rgbToLab(r, g, b) {
  const linear = (v) => {
    v /= 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const R = linear(r), G = linear(g), B = linear(b);
  const x = (R * 0.4124564 + G * 0.3575761 + B * 0.1804375) / 0.95047;
  const y = (R * 0.2126729 + G * 0.7151522 + B * 0.0721750);
  const z = (R * 0.0193339 + G * 0.1191920 + B * 0.9503041) / 1.08883;
  const f = (t) => t > 0.008856451679 ? Math.cbrt(t) : (7.787037 * t) + 16 / 116;
  const fx = f(x), fy = f(y), fz = f(z);
  return { L: 116 * fy - 16, a: 500 * (fx - fy), b: 200 * (fy - fz) };
}
function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}
function samplePatch(x, y, radius = 10) {
  const x0 = Math.max(0, Math.round(x - radius));
  const y0 = Math.max(0, Math.round(y - radius));
  const w = Math.min(canvas.width - x0, radius * 2 + 1);
  const h = Math.min(canvas.height - y0, radius * 2 + 1);
  if (w <= 0 || h <= 0) throw new Error("Зургийн сорьцын цэг буруу байна.");
  const data = ctx.getImageData(x0, y0, w, h).data;
  const rs = [], gs = [], bs = [];
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const min = Math.min(r, g, b), max = Math.max(r, g, b);
    if (min > 25 && max < 247) {
      rs.push(r); gs.push(g); bs.push(b);
    }
  }
  if (rs.length < 20) throw new Error("Энэ хэсэг хэт бараан/цайвар байна. Өөр цэг сонгоно уу.");
  return { r: median(rs), g: median(gs), b: median(bs), count: rs.length };
}
function updateSampleUI() {
  $("sampleOne").textContent = samplePoints[0] ? "1. Зүүн хацар сонгогдлоо ✓" : "1. Зүүн хацар хүлээж байна";
  $("sampleTwo").textContent = samplePoints[1] ? "2. Баруун хацар сонгогдлоо ✓" : "2. Баруун хацар хүлээж байна";
  $("sampleOne").classList.toggle("done", Boolean(samplePoints[0]));
  $("sampleTwo").classList.toggle("done", Boolean(samplePoints[1]));
  $("analyzeBtn").disabled = samplePoints.length !== 2;
}
function redrawMarkers() {
  if (!capturedImage) return;
  samplePoints.forEach((p, index) => {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 13, 0, Math.PI * 2);
    ctx.strokeStyle = index === 0 ? "#77E0B0" : "#C7ABFF";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = "#111827";
    ctx.font = "bold 13px sans-serif";
    ctx.fillText(String(index + 1), p.x - 4, p.y + 5);
  });
}
async function startCamera() {
  try {
    if (!window.isSecureContext) {
      throw new Error("Камер ашиглахын тулд HTTPS хаягаар нээнэ үү.");
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error("Энэ browser камераа шууд нээх боломжгүй байна. Safari-ийн Camera permission-ийг шалгах эсвэл зураг сонгох товч ашиглана уу.");
    }
    if (stream) stream.getTracks().forEach(track => track.stop());
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: "user" }, width: { ideal: 1280 }, height: { ideal: 960 } }
    });
    video.srcObject = stream;
    video.setAttribute("playsinline", "");
    video.muted = true;
    await video.play();
    video.classList.remove("hidden");
    canvas.classList.add("hidden");
    $("cameraPlaceholder").classList.add("hidden");
    $("cameraState").textContent = "Камер ажиллаж байна";
    $("captureBtn").disabled = false;
    setCameraMessage("Нүүрээ эгц, жигд урд гэрэлд харуулна уу.");
  } catch (error) {
    setCameraMessage(`Камер нээгдсэнгүй: ${error.message}`);
  }
}
function capturePhoto() {
  if (!stream || !video.videoWidth) return;
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  capturedImage = true;
  samplePoints = [];
  video.classList.add("hidden");
  canvas.classList.remove("hidden");
  $("captureBtn").disabled = true;
  $("retakeBtn").classList.remove("hidden");
  $("cameraState").textContent = "Зураг авсан — хацраа сонго";
  updateSampleUI();
  setCameraMessage("Зүүн хацрын арьсны төв хэсэгт дар. Дараа нь баруун хацарт дар.");
}
function retakePhoto() {
  capturedImage = false;
  samplePoints = [];
  canvas.classList.add("hidden");
  video.classList.remove("hidden");
  $("captureBtn").disabled = !stream;
  $("retakeBtn").classList.add("hidden");
  $("cameraState").textContent = "Камер ажиллаж байна";
  updateSampleUI();
  setCameraMessage("Шинэ зураг авахад бэлэн.");
}
$("photoFileInput").addEventListener("change", async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const imageUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      ctx.drawImage(image, 0, 0);
      URL.revokeObjectURL(imageUrl);
      capturedImage = true;
      samplePoints = [];
      if (stream) stream.getTracks().forEach(track => track.stop());
      stream = null;
      video.classList.add("hidden");
      canvas.classList.remove("hidden");
      $("cameraPlaceholder").classList.add("hidden");
      $("captureBtn").disabled = true;
      $("retakeBtn").classList.remove("hidden");
      $("cameraState").textContent = "Зураг сонгогдлоо — хацраа сонго";
      updateSampleUI();
      setCameraMessage("Зүүн болон баруун хацрын арьсны төв хэсгийг сонгоно уу.");
    };
    image.onerror = () => { URL.revokeObjectURL(imageUrl); setCameraMessage("Зургийг нээж чадсангүй. Өөр зураг сонгоно уу."); };
    image.src = imageUrl;
  } catch (error) {
    setCameraMessage(error.message || "Зураг унших үед алдаа гарлаа.");
  }
});

canvas.addEventListener("click", (event) => {
  if (!capturedImage || samplePoints.length >= 2) return;
  const rect = canvas.getBoundingClientRect();
  const x = (event.clientX - rect.left) * canvas.width / rect.width;
  const y = (event.clientY - rect.top) * canvas.height / rect.height;
  try {
    const patch = samplePatch(x, y);
    samplePoints.push({ x, y, ...patch });
    redrawMarkers();
    updateSampleUI();
    setCameraMessage(samplePoints.length === 1
      ? "Зүүн хацар сонгогдлоо. Одоо баруун хацрын арьсны хэсгийг сонго."
      : "Хоёр хацрын сорьц бэлэн. Өнгөний шинжилгээ хийх товчийг дар.");
  } catch (error) {
    setCameraMessage(error.message);
  }
});

function deriveEstimate(rgb) {
  const lab = rgbToLab(rgb.r, rgb.g, rgb.b);
  const chroma = Math.sqrt(lab.a ** 2 + lab.b ** 2);
  // These thresholds are heuristic starting points only, not validated seasonal diagnosis.
  const warmthScore = lab.b - 0.35 * lab.a;
  const undertone = warmthScore > 11 ? "Дулаан талдаа" : warmthScore < 5 ? "Сэрүүн талдаа" : "Төвийг сахисан";
  const lightness = lab.L >= 58 ? "Гэрэллэг талдаа" : "Гүн талдаа";
  const saturation = chroma >= 24 ? "Илүү тод талдаа" : "Зөөлөн талдаа";
  const warm = warmthScore > 8;
  const light = lab.L >= 58;
  const clear = chroma >= 24;
  let season = warm ? (light && clear ? "spring" : "autumn") : (light || !clear ? "summer" : "winter");
  return {
    lab, chroma, warmthScore, undertone, lightness, saturation, suggestedSeason: season
  };
}
function renderPalette(seasonKey) {
  const season = SEASONS[seasonKey];
  $("palette").innerHTML = "";
  season.colors.forEach(([name, hex]) => {
    const item = document.createElement("div");
    item.className = "color-swatch";
    const block = document.createElement("div");
    block.className = "swatch-block";
    block.style.backgroundColor = hex;
    const label = document.createElement("div");
    label.className = "swatch-label";
    label.textContent = name;
    item.append(block, label);
    $("palette").append(item);
  });
  $("seasonAdvice").textContent = season.advice;
  $("avoidAdvice").textContent = season.caution;
}
function showAnalysis() {
  if (samplePoints.length !== 2) return;
  const r = median(samplePoints.map(p => p.r));
  const g = median(samplePoints.map(p => p.g));
  const b = median(samplePoints.map(p => p.b));
  const rgb = { r: Math.round(r), g: Math.round(g), b: Math.round(b) };
  const derived = deriveEstimate(rgb);
  currentAnalysis = { ...rgb, ...derived, selectedSeason: derived.suggestedSeason };

  $("emptyResult").classList.add("hidden");
  $("resultContent").classList.remove("hidden");
  $("resultBadge").textContent = "Урьдчилсан санал";
  renderAnalysis(derived.suggestedSeason);
  $("saveBtn").disabled = !currentUser;
  $("saveDecision").classList.remove("hidden");
  setCameraMessage("Шинжилгээ дууслаа. Палетыг нүүрний дэргэд бодитоор харьцуулж, шаардлагатай бол улирлаа гараар солиорой.");
}
function renderAnalysis(seasonKey) {
  const season = SEASONS[seasonKey];
  if (!season || !currentAnalysis) return;
  currentAnalysis.selectedSeason = seasonKey;
  $("seasonName").textContent = season.name;
  $("seasonTraits").textContent = season.traits;
  $("rgbValue").textContent = `${currentAnalysis.r}, ${currentAnalysis.g}, ${currentAnalysis.b}`;
  const lab = currentAnalysis.lab;
  $("labValue").textContent = `Lab ${lab.L.toFixed(1)} / ${lab.a.toFixed(1)} / ${lab.b.toFixed(1)}`;
  $("undertoneMetric").textContent = currentAnalysis.undertone;
  $("lightMetric").textContent = currentAnalysis.lightness;
  $("chromaMetric").textContent = currentAnalysis.saturation;
  renderPalette(seasonKey);
}
async function signUp() {
  if (!supabase) return showDbSetupMessage();
  const email = $("emailInput").value.trim();
  const password = $("passwordInput").value;
  if (!email || password.length < 6) {
    setMessage("dbMessage", "Имэйл болон дор хаяж 6 тэмдэгттэй нууц үг оруулна уу.");
    return;
  }
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) return setMessage("dbMessage", error.message);
  if (data.session) {
    setMessage("dbMessage", "Бүртгэл амжилттай. Шинжилгээ рүү шилжлээ.", "success");
    updateAuthUI(data.session.user);
    showPage("analysis");
  } else {
    setMessage("dbMessage", "Бүртгэл үүслээ. Имэйлээ баталгаажуулаад энэ хуудсанд нэвтэрнэ үү.", "success");
  }
}
async function signIn() {
  if (!supabase) return showDbSetupMessage();
  const email = $("emailInput").value.trim();
  const password = $("passwordInput").value;
  if (!email || !password) return setMessage("dbMessage", "Имэйл, нууц үгээ оруулна уу.");
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) setMessage("dbMessage", error.message);
  else {
    updateAuthUI(data.user);
    setMessage("dbMessage", "Амжилттай нэвтэрлээ. Шинжилгээ рүү шилжлээ.", "success");
    showPage("analysis");
  }
}
async function signOut() {
  if (supabase) await supabase.auth.signOut();
  showPage("home");
}
function showDbSetupMessage() {
  setMessage("dbMessage", "Эхлээд Supabase төслийн URL болон publishable key-г supabase-config.js файлд оруулна уу.");
}
function updateAuthUI(user) {
  currentUser = user;
  $("authStatus").textContent = user ? `Нэвтэрсэн: ${user.email}` : "Нэвтрээгүй";
  $("signOutBtn").classList.toggle("hidden", !user);
  $("headerAuthBtn").textContent = user ? "Шинжилгээ рүү →" : "♙ Нэвтрэх / Бүртгүүлэх";
  $("refreshHistoryBtn").disabled = !user;
  $("saveBtn").disabled = !user || !currentAnalysis;
  if (user) loadHistory();
  else $("historyList").innerHTML = '<p class="muted">Өөрийн бүртгэлээр нэвтэрсний дараа хадгалсан түүх харагдана.</p>';
}
async function saveAnalysis() {
  if (!supabase) return showDbSetupMessage();
  if (!currentUser) return setMessage("dbMessage", "Өгөгдөл хадгалахын тулд эхлээд нэвтэрнэ үү.");
  if (!currentAnalysis) return setMessage("dbMessage", "Эхлээд зураг авч шинжилгээ хийнэ үү.");

  const a = currentAnalysis;
  const saveBtn = $("saveBtn");
  saveBtn.disabled = true;
  setMessage("dbMessage", "Зураг болон шинжилгээг Supabase-д хадгалж байна...");

  let photoPath = null;
  try {
    // Upload the captured canvas image into the user's own private Storage folder.
    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob(value => value ? resolve(value) : reject(new Error("Зургийг бэлтгэж чадсангүй.")), "image/jpeg", 0.88);
    });
    const fileName = `${Date.now()}.jpg`;
    photoPath = `${currentUser.id}/${fileName}`;
    const { error: uploadError } = await supabase.storage
      .from("personal-color-photos")
      .upload(photoPath, blob, { contentType: "image/jpeg", upsert: false });
    if (uploadError) throw new Error(`Зураг upload алдаа: ${uploadError.message}`);

    // Match the existing desktop project's public.color_results table.
    const row = {
      user_id: currentUser.id,
      season: a.selectedSeason,
      skin_r: Math.round(a.r),
      skin_g: Math.round(a.g),
      skin_b: Math.round(a.b),
      brightness: Number(a.lab.L.toFixed(2)),
      warmth: Number((a.lab.b - 0.35 * a.lab.a).toFixed(2)),
      photo_path: photoPath
    };
    const { error: insertError } = await supabase.from("color_results").insert(row);
    if (insertError) {
      // Remove the uploaded photo if the database insert fails.
      await supabase.storage.from("personal-color-photos").remove([photoPath]);
      throw new Error(`Өгөгдөл хадгалах алдаа: ${insertError.message}`);
    }
    setMessage("dbMessage", "Зураг болон шинжилгээ амжилттай хадгалагдлаа.", "success");
    await loadHistory();
    return true;
  } catch (error) {
    setMessage("dbMessage", error.message || "Хадгалах үед алдаа гарлаа.");
    return false;
  } finally {
    saveBtn.disabled = !currentUser || !currentAnalysis;
  }
}
async function loadHistory() {
  if (!supabase || !currentUser) return;
  const { data, error } = await supabase
    .from("color_results")
    .select("id, created_at, season, skin_r, skin_g, skin_b, photo_path")
    .eq("user_id", currentUser.id)
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) {
    $("historyList").textContent = `Түүх унших алдаа: ${error.message}`;
    return;
  }
  $("historyList").innerHTML = "";
  if (!data?.length) {
    $("historyList").innerHTML = '<p class="muted">Одоогоор хадгалсан шинжилгээ алга.</p>';
    return;
  }
  for (const item of data) {
    const card = document.createElement("div");
    card.className = "history-item";
    const info = document.createElement("div");
    const title = document.createElement("strong");
    title.textContent = `Миний шинжилгээ · ${SEASONS[item.season]?.name || item.season}`;
    const meta = document.createElement("span");
    meta.textContent = `${new Date(item.created_at).toLocaleString("mn-MN")} · RGB ${item.skin_r}, ${item.skin_g}, ${item.skin_b}`;
    info.append(title, meta);
    card.append(info);
    if (item.photo_path) {
      const { data: signed, error: urlError } = await supabase.storage
        .from("personal-color-photos")
        .createSignedUrl(item.photo_path, 3600);
      if (!urlError && signed?.signedUrl) {
        const img = document.createElement("img");
        img.src = signed.signedUrl;
        img.alt = "Хадгалсан шинжилгээний зураг";
        img.style.cssText = "width:72px;height:72px;object-fit:cover;border-radius:10px";
        card.append(img);
      }
    }
    const dot = document.createElement("span");
    dot.style.cssText = `width:28px;height:28px;border-radius:50%;background:rgb(${item.skin_r},${item.skin_g},${item.skin_b});border:1px solid rgba(255,255,255,.25)`;
    card.append(dot);
    $("historyList").append(card);
  }
}
async function initAuth() {
  if (!supabase) {
    $("authStatus").textContent = "Өгөгдлийн сан тохируулаагүй";
    $("dbMessage").textContent = "Supabase тохиргоо хүлээгдэж байна. README зааврыг дагана уу.";
    return;
  }
  const { data: { session } } = await supabase.auth.getSession();
  updateAuthUI(session?.user ?? null);
  supabase.auth.onAuthStateChange((_event, sessionNow) => updateAuthUI(sessionNow?.user ?? null));
}

$("startCameraBtn").addEventListener("click", startCamera);
$("captureBtn").addEventListener("click", capturePhoto);
$("retakeBtn").addEventListener("click", retakePhoto);
$("analyzeBtn").addEventListener("click", showAnalysis);
$("signUpBtn").addEventListener("click", signUp);
$("signInBtn").addEventListener("click", signIn);
$("signOutBtn").addEventListener("click", signOut);
$("saveBtn").addEventListener("click", async () => {
  const saved = await saveAnalysis();
  if (saved) showPage("history");
});
$("skipSaveBtn").addEventListener("click", () => {
  currentAnalysis = null;
  $("saveDecision").classList.add("hidden");
  $("resultContent").classList.add("hidden");
  $("emptyResult").classList.remove("hidden");
  setMessage("dbMessage", "Энэ удаагийн шинжилгээг хадгалсангүй.", "success");
  showPage("home");
});
$("refreshHistoryBtn").addEventListener("click", loadHistory);

window.addEventListener("beforeunload", () => {
  if (stream) stream.getTracks().forEach(track => track.stop());
});
initAuth();
showPage("home");
