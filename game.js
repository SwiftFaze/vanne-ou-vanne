const API_JOKE      = "https://blague-api.vercel.app/api?mode=dev";
const API_OPENVERSE = "https://api.openverse.org/v1/images/?q=pipe+valves&page_size=20&page=";
const MAX_PAGES     = 12;

const SESSION_SALT = (() => {
  let s = sessionStorage.getItem("sessionSalt");
  if (!s) { s = String(Math.floor(Math.random() * 1e9)); sessionStorage.setItem("sessionSalt", s); }
  return s;
})();

let unlimitedMode = false;

const stageIdle   = document.getElementById("stageIdle");
const stageJoke   = document.getElementById("stageJoke");
const stageValve  = document.getElementById("stageValve");

const revealBtn       = document.getElementById("revealBtn");
const hintText        = document.getElementById("hintText");
const unlimitedToggle = document.getElementById("unlimitedToggle");

const jokeSetup     = document.getElementById("jokeSetup");
const punchlineText = document.getElementById("punchlineText");
const puncCurtain   = document.getElementById("puncCurtain");
const punchlineBtn  = document.getElementById("punchlineBtn");

const valveImg     = document.getElementById("valveImg");
const valveCaption = document.getElementById("valveCaption");
const valveLoader  = document.getElementById("valveLoader");

const todayKey = () => new Date().toISOString().slice(0, 10);

function loadState() {
  try {
    const s = JSON.parse(localStorage.getItem("vanneDuJour") || "null");
    return s?.date === todayKey() ? s : null;
  } catch { return null; }
}

function saveState(s) {
  localStorage.setItem("vanneDuJour", JSON.stringify({ ...s, date: todayKey() }));
}

function hashStr(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = Math.imul(31, h) + str.charCodeAt(i) | 0;
  return Math.abs(h);
}

function isDailyJoke() {
  return hashStr(todayKey()) % 2 === 0;
}

function showOnly(...stages) {
  [stageIdle, stageJoke, stageValve].forEach(s => {
    s.hidden = !stages.includes(s);
  });
}

function hideIdle() { stageIdle.hidden = true; }

function restartCardAnimation(stage) {
  const card = stage.querySelector(".result-card");
  if (!card) return;
  card.style.animation = "none";
  void card.offsetWidth;
  card.style.animation = "";
}

async function fetchJoke() {
  const res = await fetch(API_JOKE);
  if (!res.ok) throw new Error("HTTP " + res.status);
  return res.json();
}

async function fetchImagePool() {
  const cached = sessionStorage.getItem("valvePool");
  if (cached) return JSON.parse(cached);

  const pool = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    try {
      const res = await fetch(API_OPENVERSE + page);
      if (!res.ok) break;
      const data = await res.json();
      for (const img of data.results) {
        if (img.url && !/\.gif(\?.*)?$/i.test(img.url)) {
          pool.push({ url: img.url, title: img.title || "Valve", creator: img.creator || null, license_url: img.license_url || null });
        }
      }
      if (page >= data.page_count) break;
    } catch { break; }
  }

  if (pool.length) sessionStorage.setItem("valvePool", JSON.stringify(pool));
  return pool;
}

function pickImage(pool) {
  if (!pool.length) return null;
  const idx = unlimitedMode
    ? Math.floor(Math.random() * pool.length)
    : hashStr(todayKey() + "valve" + SESSION_SALT) % pool.length;
  return pool[idx];
}

function displayJoke(data) {
  jokeSetup.textContent = data.blague;
  punchlineText.textContent = data.reponse;
  punchlineText.hidden = true;
  puncCurtain.hidden = false;
  restartCardAnimation(stageJoke);

  if (unlimitedMode) {
    showOnly(stageIdle, stageJoke);
    revealBtn.disabled = false;
    revealBtn.textContent = "Tirer au sort";
  } else {
    showOnly(stageJoke);
    hideIdle();
  }
}

function displayValve(imgData) {
  if (!imgData) {
    valveLoader.textContent = "Pas de blague — juste une vanne (image indisponible).";
    valveLoader.hidden = false;
    valveImg.hidden = true;
    valveCaption.hidden = true;
  } else {
    valveLoader.hidden = false;
    valveLoader.textContent = "Chargement…";
    valveImg.hidden = true;
    valveCaption.hidden = true;

    const img = new Image();
    img.onload = () => {
      valveImg.src = imgData.url;
      valveImg.alt = imgData.title;
      valveImg.hidden = false;
      valveLoader.hidden = true;
      let caption = imgData.title;
      if (imgData.creator) caption += ` — ${imgData.creator}`;
      if (imgData.license_url) {
        valveCaption.innerHTML = `${caption} · <a href="${imgData.license_url}" target="_blank" rel="noopener">licence</a>`;
      } else {
        valveCaption.textContent = caption;
      }
      valveCaption.hidden = false;
    };
    img.onerror = () => {
      valveLoader.textContent = "Image indisponible.";
      valveImg.hidden = true;
      valveCaption.hidden = true;
    };
    img.src = imgData.url;
  }

  restartCardAnimation(stageValve);

  if (unlimitedMode) {
    showOnly(stageIdle, stageValve);
    revealBtn.disabled = false;
    revealBtn.textContent = "Tirer au sort";
  } else {
    showOnly(stageValve);
    hideIdle();
  }
}

async function reveal() {
  revealBtn.disabled = true;
  revealBtn.textContent = "…";

  const isJoke = unlimitedMode ? Math.random() < 0.5 : isDailyJoke();

  if (isJoke) {
    let data;
    try { data = await fetchJoke(); }
    catch { data = { blague: "Pourquoi les plombiers ne s'ennuient jamais ?", reponse: "Parce qu'il y a toujours quelque chose qui fuit !" }; }
    if (!unlimitedMode) saveState({ type: "joke", blague: data.blague, reponse: data.reponse });
    displayJoke(data);

  } else {
    if (unlimitedMode) showOnly(stageIdle, stageValve);
    else { showOnly(stageValve); hideIdle(); }
    valveLoader.hidden = false;
    valveLoader.textContent = "Chargement des images…";
    valveImg.hidden = true;
    valveCaption.hidden = true;
    restartCardAnimation(stageValve);

    let imgData = null;
    try {
      const pool = await fetchImagePool();
      imgData = pickImage(pool);
    } catch (e) { console.warn("Openverse error:", e); }

    if (!unlimitedMode) {
      saveState({ type: "valve", imgUrl: imgData?.url, imgTitle: imgData?.title, imgCreator: imgData?.creator, imgLicense: imgData?.license_url });
    }
    displayValve(imgData);
  }
}

punchlineBtn.addEventListener("click", () => {
  puncCurtain.hidden = true;
  punchlineText.hidden = false;
});



function enableUnlimited() {
  unlimitedMode = true;
  hintText.textContent = "Mode infini - relancer autant de fois que vous voulez";
  revealBtn.disabled = false;
  revealBtn.hidden = false;
  revealBtn.textContent = "Tirer au sort";
  reveal();

}

unlimitedToggle.addEventListener("click", enableUnlimited);

function restoreState(state) {
  if (state.type === "joke") {
    displayJoke({ blague: state.blague, reponse: state.reponse });

  } else {
    // Valve
    const imgData = state.imgUrl
      ? { url: state.imgUrl, title: state.imgTitle || "Valve", creator: state.imgCreator || null, license_url: state.imgLicense || null }
      : null;

    if (imgData) {
      displayValve(imgData);
    } else {
      showOnly(stageValve);
      valveLoader.hidden = false;
      valveLoader.textContent = "Chargement…";
      valveImg.hidden = true;
      valveCaption.hidden = true;
      fetchImagePool().then(pool => {
        const img = pickImage(pool);
        if (img) saveState({ ...state, imgUrl: img.url, imgTitle: img.title, imgCreator: img.creator, imgLicense: img.license_url });
        displayValve(img);
      }).catch(() => displayValve(null));
    }
  }
}

(function init() {
  revealBtn.addEventListener("click", reveal);

  const state = loadState();
  if (state) {
    revealBtn.hidden = true;
    restoreState(state);
  } else {
    showOnly(stageIdle);
  }
})();
