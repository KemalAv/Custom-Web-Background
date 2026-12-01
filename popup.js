document.addEventListener("DOMContentLoaded", () => {
  // In-page notice instead of alert(): Chrome adds a "Prevent this page from
  // creating additional dialogs" checkbox to native alerts, which we avoid here.
  function showNotice(message) {
    document.getElementById("cwb-notice")?.remove();
    const overlay = document.createElement("div");
    overlay.id = "cwb-notice";
    overlay.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;z-index:2147483647;padding:16px;box-sizing:border-box;font:14px/1.45 system-ui,sans-serif";
    const box = document.createElement("div");
    box.setAttribute("role", "alertdialog");
    box.style.cssText = "background:#fff;color:#1f2937;border-radius:12px;max-width:360px;width:100%;padding:18px 18px 14px;box-shadow:0 12px 36px rgba(0,0,0,.3)";
    const text = document.createElement("p");
    text.textContent = message;
    text.style.cssText = "margin:0 0 14px";
    const ok = document.createElement("button");
    ok.type = "button";
    ok.textContent = "OK";
    ok.style.cssText = "float:right;background:#2563eb;color:#fff;border:0;border-radius:8px;padding:7px 18px;cursor:pointer;font:inherit";
    box.append(text, ok);
    overlay.append(box);
    document.body.append(overlay);
    const close = () => {
      overlay.remove();
      document.removeEventListener("keydown", onKey);
    };
    const onKey = (e) => { if (e.key === "Escape" || e.key === "Enter") close(); };
    ok.addEventListener("click", close);
    overlay.addEventListener("click", (e) => { if (e.target === overlay) close(); });
    // Registered after this key event finishes, so the Enter that opened it does not close it.
    setTimeout(() => document.addEventListener("keydown", onKey), 0);
    ok.focus();
  }

  // Elements
  const enableExtension = document.getElementById("enableExtension");
  const modeButtons = document.querySelectorAll(".mode-btn");
  const radioTargetWebsites = document.querySelectorAll('input[name="targetWebsites"]');
  const specificSitesWrapper = document.getElementById("specificSitesWrapper");
  const btnAddCurrentSite = document.getElementById("btnAddCurrentSite");
  const siteInput = document.getElementById("siteInput");
  const btnAddSite = document.getElementById("btnAddSite");
  const sitesList = document.getElementById("sitesList");
  const sitesLimitTag = document.getElementById("sitesLimitTag");
  const siteCounter = document.getElementById("siteCounter");

  const enableAnimations = document.getElementById("enableAnimations");
  const correctTextColor = document.getElementById("correctTextColor");
  const mediaFileInput = document.getElementById("mediaFileInput");
  const btnBuiltIn = document.getElementById("btnBuiltIn");
  const mediaUrlInput = document.getElementById("mediaUrlInput");
  const btnApplyUrl = document.getElementById("btnApplyUrl");

  const presetButtons = document.querySelectorAll(".preset-btn");
  const customPresetRow = document.getElementById("customPresetRow");
  const customPresetBadge = document.getElementById("customPresetBadge");

  const radioOverlayColors = document.querySelectorAll('input[name="overlayColor"]');
  const blurRange = document.getElementById("blurRange");
  const dimRange = document.getElementById("dimRange");
  const blurValDisplay = document.getElementById("blurValDisplay");
  const dimValDisplay = document.getElementById("dimValDisplay");

  const darkThemePicker = document.getElementById("darkThemePicker");
  const lightThemePicker = document.getElementById("lightThemePicker");
  const darkHex = document.getElementById("darkHex");
  const lightHex = document.getElementById("lightHex");

  const btnResetDefaults = document.getElementById("btnResetDefaults");
  const btnApplySave = document.getElementById("btnApplySave");

  const defaultWallpaper = "icons/background.png";
  let currentBg = defaultWallpaper;
  // True only after the user picks a new uploaded file. An unchanged upload is
  // not written again: re-saving a large file sent a copy of it (old and new)
  // to every open tab on each save, which piled up memory.
  let uploadChanged = false;
  let currentBgType = "image";
  let activeMode = "none";
  let specificSites = [];
  let excludedSites = [];

  // "specific" and "exclude" each keep their own list of up to 10 websites
  function currentSiteMode() {
    return document.querySelector('input[name="targetWebsites"]:checked')?.value || "all";
  }
  function siteList() {
    return currentSiteMode() === "exclude" ? excludedSites : specificSites;
  }
  function setSiteList(list) {
    if (currentSiteMode() === "exclude") excludedSites = list;
    else specificSites = list;
  }
  function updateSiteHint() {
    const hint = document.getElementById("siteHintMsg");
    if (!hint) return;
    hint.textContent = currentSiteMode() === "exclude"
      ? "Wallpaper will be turned off on these domains and stay on everywhere else."
      : "Wallpaper will only activate on these specified domains.";
  }
  const MAX_SITES = 10;

  // Clean domain helper
  function cleanDomain(input) {
    if (!input) return "";
    let clean = input.trim().toLowerCase();
    clean = clean.replace(/^(?:https?:\/\/)?(?:www\.)?/i, "");
    clean = clean.split("/")[0].split(":")[0].trim();
    return clean;
  }

  // Render Specific Sites (Max 10)
  function renderSpecificSites() {
    sitesList.innerHTML = "";
    siteList().forEach((domain) => {
      const chip = document.createElement("span");
      chip.className = "site-chip";
      chip.innerHTML = `${domain} <span class="site-chip-remove" data-domain="${domain}" title="Remove">×</span>`;
      sitesList.appendChild(chip);
    });

    const count = siteList().length;
    sitesLimitTag.textContent = `${count}/${MAX_SITES} sites`;

    const isListMode = currentSiteMode() !== "all";
    siteCounter.textContent = isListMode ? `${count}/${MAX_SITES} sites` : "All Sites";
    updateSiteHint();

    const isFull = count >= MAX_SITES;
    siteInput.disabled = isFull;
    btnAddSite.disabled = isFull;
    btnAddCurrentSite.disabled = isFull;
    siteInput.placeholder = isFull ? "Max 10 websites reached" : "e.g. youtube.com";

    // Bind remove buttons
    sitesList.querySelectorAll(".site-chip-remove").forEach((btn) => {
      btn.addEventListener("click", () => {
        const targetDomain = btn.dataset.domain;
        setSiteList(siteList().filter((d) => d !== targetDomain));
        renderSpecificSites();
      });
    });
  }

  function addSite(rawDomain) {
    const domain = cleanDomain(rawDomain);
    if (!domain) return;
    if (siteList().length >= MAX_SITES) {
      showNotice("Maximum limit of 10 websites reached.");
      return;
    }
    if (!siteList().includes(domain)) {
      siteList().push(domain);
      renderSpecificSites();
      siteInput.value = "";
    }
  }

  // Add Current Website Button
  btnAddCurrentSite.addEventListener("click", () => {
    if (typeof chrome !== "undefined" && chrome.tabs && chrome.tabs.query) {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs[0]?.url) {
          try {
            const url = new URL(tabs[0].url);
            const domain = url.hostname.replace(/^www\./, "");
            if (domain && !domain.startsWith("chrome")) {
              addSite(domain);
            } else {
              showNotice("Could not detect a standard web domain on this tab.");
            }
          } catch (e) {
            showNotice("Could not extract domain from active tab.");
          }
        }
      });
    }
  });

  btnAddSite.addEventListener("click", () => addSite(siteInput.value));
  siteInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      addSite(siteInput.value);
    }
  });

  // Target Websites Radio Toggle
  function toggleSpecificSites(isSpecific) {
    specificSitesWrapper.style.display = isSpecific ? "flex" : "none";
    siteCounter.textContent = isSpecific ? `${siteList().length}/${MAX_SITES} sites` : "All Sites";
  }

  radioTargetWebsites.forEach((radio) => {
    radio.addEventListener("change", (e) => {
      toggleSpecificSites(e.target.value !== "all");
      renderSpecificSites();
    });
  });

  // Dynamic Custom Preset Badge Update
  function updateCustomPresetDisplay() {
    const b = blurRange.value;
    const d = dimRange.value;
    customPresetBadge.textContent = `Blur: ${b}px • Dim: ${d}%`;
  }

  function highlightCustomPreset() {
    presetButtons.forEach((b) => b.classList.remove("active"));
    customPresetRow.classList.add("active");
    updateCustomPresetDisplay();
  }

  function syncPresetHighlight(bVal, dVal) {
    updateCustomPresetDisplay();
    let matched = false;
    presetButtons.forEach((btn) => {
      if (Number(btn.dataset.blur) === bVal && Number(btn.dataset.dim) === dVal) {
        btn.classList.add("active");
        matched = true;
      } else {
        btn.classList.remove("active");
      }
    });

    if (matched) {
      customPresetRow.classList.remove("active");
    } else {
      customPresetRow.classList.add("active");
    }
  }

  // Load Settings from Storage
  if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
    chrome.storage.local.get(null, (data) => {
      if (!data) return;

      if (data.isEnabled !== undefined) {
        enableExtension.checked = Boolean(data.isEnabled);
      } else if (data.enabled !== undefined) {
        enableExtension.checked = Boolean(data.enabled);
      }

      if (data.transparencyLevel !== undefined) {
        const lvl = Number(data.transparencyLevel);
        if (lvl === 1) setMode("none");
        else if (lvl === 2) setMode("glass");
        else if (lvl === 3) setMode("transparent");
      } else if (data.mode) {
        setMode(data.mode);
      }

      if (data.specificSites && Array.isArray(data.specificSites)) {
        specificSites = data.specificSites.slice(0, MAX_SITES);
      }
      if (data.excludedSites && Array.isArray(data.excludedSites)) {
        excludedSites = data.excludedSites.slice(0, MAX_SITES);
      }
      renderSpecificSites();

      if (data.siteMode) {
        const r = document.querySelector(`input[name="targetWebsites"][value="${data.siteMode}"]`);
        if (r) r.checked = true;
        toggleSpecificSites(data.siteMode !== "all");
        renderSpecificSites();
      }

      if (data.animationsEnabled !== undefined) {
        enableAnimations.checked = Boolean(data.animationsEnabled);
      } else {
        enableAnimations.checked = false;
      }
      if (data.autoTextColor !== undefined) {
        correctTextColor.checked = Boolean(data.autoTextColor);
      } else {
        correctTextColor.checked = false;
      }

      let blurVal = 0;
      let dimVal = 75;

      if (data.blurIntensity !== undefined) blurVal = Number(data.blurIntensity);
      else if (data.blur !== undefined) blurVal = Number(data.blur);

      if (data.dimLevel !== undefined) {
        const dl = parseFloat(data.dimLevel);
        dimVal = dl <= 1 ? Math.round(dl * 100) : Math.round(dl);
      } else if (data.dim !== undefined) {
        dimVal = Number(data.dim);
      }

      blurRange.value = blurVal;
      dimRange.value = dimVal;
      blurValDisplay.textContent = `${blurVal}px`;
      dimValDisplay.textContent = `${dimVal}%`;
      syncPresetHighlight(blurVal, dimVal);

      if (data.dimColor && data.dimColor !== "theme") {
        const r = document.querySelector(`input[name="overlayColor"][value="${data.dimColor}"]`);
        if (r) r.checked = true;
      }

      if (data.autoDarkColor) {
        darkThemePicker.value = data.autoDarkColor;
        darkHex.textContent = data.autoDarkColor;
      }
      if (data.autoLightColor) {
        lightThemePicker.value = data.autoLightColor;
        lightHex.textContent = data.autoLightColor;
      }

      if (data.imageUrl) currentBg = data.imageUrl;
      else if (data.imageDataUrl) currentBg = data.imageDataUrl;
      else if (data.media) currentBg = data.media;

      if (data.mediaType) currentBgType = data.mediaType;
      if (currentBg && !currentBg.startsWith("data:") && currentBg !== defaultWallpaper) {
        mediaUrlInput.value = currentBg;
      }
    });
  }

  // Set Transparent Mode
  function setMode(mode) {
    activeMode = mode;
    modeButtons.forEach((b) => b.classList.remove("active"));
    const targetBtn = document.querySelector(`.mode-btn[data-mode="${mode}"]`);
    if (targetBtn) targetBtn.classList.add("active");
  }

  // Warning shown when the user switches into a see-through mode
  const MODE_WARNINGS = {
    glass: "Warning: Glass UI can make some popups transparent and some parts blurry.",
    transparent: "Warning: Transparent mode can make some parts hard to read, because popups and almost everything become transparent."
  };

  modeButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const mode = btn.dataset.mode;
      const changed = mode !== activeMode;
      setMode(mode);
      // Delay so the new selection is painted before the dialog blocks the page
      if (changed && MODE_WARNINGS[mode]) setTimeout(() => showNotice(MODE_WARNINGS[mode]), 50);
    });
  });

  // Slider Events
  blurRange.addEventListener("input", (e) => {
    blurValDisplay.textContent = `${e.target.value}px`;
    highlightCustomPreset();
  });

  dimRange.addEventListener("input", (e) => {
    dimValDisplay.textContent = `${e.target.value}%`;
    highlightCustomPreset();
  });

  // Presets Click
  presetButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const b = Number(btn.dataset.blur);
      const d = Number(btn.dataset.dim);

      blurRange.value = b;
      dimRange.value = d;
      blurValDisplay.textContent = `${b}px`;
      dimValDisplay.textContent = `${d}%`;

      presetButtons.forEach((p) => p.classList.remove("active"));
      btn.classList.add("active");
      customPresetRow.classList.remove("active");
      updateCustomPresetDisplay();
    });
  });

  // Custom Preset Click
  customPresetRow.addEventListener("click", () => {
    highlightCustomPreset();
  });

  // Color Pickers
  darkThemePicker.addEventListener("input", (e) => {
    darkHex.textContent = e.target.value;
  });

  lightThemePicker.addEventListener("input", (e) => {
    lightHex.textContent = e.target.value;
  });

  // Media File Upload
  mediaFileInput.addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (file) {
      currentBgType = file.type.startsWith("video/") ? "video" : "image";
      const reader = new FileReader();
      reader.onload = (event) => {
        currentBg = event.target.result;
        uploadChanged = true;
        mediaUrlInput.value = "";
      };
      reader.readAsDataURL(file);
    }
  });

  // Media URL Input
  btnApplyUrl.addEventListener("click", () => {
    const url = mediaUrlInput.value.trim();
    if (url) {
      currentBg = url;
      currentBgType = /\.mp4(\?|$)/i.test(url) ? "video" : "image";
      mediaFileInput.value = "";
    }
  });

  // Built-in Wallpaper
  btnBuiltIn.addEventListener("click", () => {
    currentBg = defaultWallpaper;
    currentBgType = "image";
    mediaUrlInput.value = "";
    mediaFileInput.value = "";
  });

  // Short fingerprint so tabs can tell uploaded files apart without keeping them in memory
  function mediaStamp(data) {
    let hash = 2166136261;
    const step = Math.max(1, Math.floor(data.length / 4096));
    for (let i = 0; i < data.length; i += step) hash = Math.imul(hash ^ data.charCodeAt(i), 16777619);
    for (let i = Math.max(0, data.length - 256); i < data.length; i++) hash = Math.imul(hash ^ data.charCodeAt(i), 16777619);
    return `${data.length}-${hash >>> 0}`;
  }

  // Reset Defaults
  btnResetDefaults.addEventListener("click", () => {
    enableExtension.checked = true;
    setMode("none");

    const allRadio = document.querySelector('input[name="targetWebsites"][value="all"]');
    if (allRadio) allRadio.checked = true;
    toggleSpecificSites(false);
    specificSites = [];
    excludedSites = [];
    renderSpecificSites();

    enableAnimations.checked = false;
    correctTextColor.checked = false;

    blurRange.value = 0;
    dimRange.value = 75;
    blurValDisplay.textContent = "0px";
    dimValDisplay.textContent = "75%";

    presetButtons.forEach((b) => b.classList.remove("active"));
    if (presetButtons[0]) presetButtons[0].classList.add("active");
    customPresetRow.classList.remove("active");
    updateCustomPresetDisplay();

    const autoColorRadio = document.querySelector('input[name="overlayColor"][value="auto"]');
    if (autoColorRadio) autoColorRadio.checked = true;

    darkThemePicker.value = "#000000";
    darkHex.textContent = "#000000";
    lightThemePicker.value = "#ffffff";
    lightHex.textContent = "#ffffff";

    currentBg = defaultWallpaper;
    currentBgType = "image";
    mediaUrlInput.value = "";
  });

  // Apply & Save
  btnApplySave.addEventListener("click", () => {
    const isEnabledVal = enableExtension.checked;
    let transparencyLevel = 1;
    if (activeMode === "glass") transparencyLevel = 2;
    else if (activeMode === "transparent") transparencyLevel = 3;

    const siteModeVal = document.querySelector('input[name="targetWebsites"]:checked')?.value || "all";
    const blurVal = Number(blurRange.value);
    const dimPercent = Number(dimRange.value);
    const dimFloat = dimPercent / 100;
    const overlayVal = document.querySelector('input[name="overlayColor"]:checked')?.value || "auto";

    const settings = {
      isEnabled: isEnabledVal,
      enabled: isEnabledVal,
      transparencyLevel: transparencyLevel,
      extraTransparent: transparencyLevel === 3,
      mode: activeMode,
      siteMode: siteModeVal,
      target: siteModeVal,
      specificSites: specificSites.slice(0, MAX_SITES),
      excludedSites: excludedSites.slice(0, MAX_SITES),
      animationsEnabled: enableAnimations.checked,
      animations: enableAnimations.checked,
      autoTextColor: correctTextColor.checked,
      correctTextColor: correctTextColor.checked,
      blurIntensity: blurVal,
      blur: blurVal,
      dimLevel: dimFloat,
      dim: dimPercent,
      dimColor: overlayVal,
      overlayColor: overlayVal,
      autoDarkColor: darkThemePicker.value,
      darkThemeColor: darkThemePicker.value,
      autoLightColor: lightThemePicker.value,
      lightThemeColor: lightThemePicker.value,
      // An uploaded file is stored only once, in imageDataUrl
      imageUrl: currentBg.startsWith("data:") ? "" : currentBg,
      mediaType: currentBgType,
      imageName: currentBg === defaultWallpaper ? "Built-in background" : "Custom media"
    };

    if (currentBg.startsWith("data:")) {
      if (uploadChanged) {
        settings.imageDataUrl = currentBg;
        settings.mediaStamp = mediaStamp(currentBg);
      }
    } else {
      settings.media = currentBg;
    }

    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
      const keysToRemove = ["bakedImage", "bakedImageDark", "bakedImageLight", "media"];
      if (!currentBg.startsWith("data:")) {
        keysToRemove.push("imageDataUrl", "mediaStamp");
      }
      chrome.storage.local.remove(keysToRemove, () => {
        chrome.storage.local.set(settings, () => {
        uploadChanged = false;
        // Broadcast force update to active tabs
        chrome.tabs.query({}, (tabs) => {
          tabs.forEach((tab) => {
            if (tab.id) {
              chrome.tabs.sendMessage(tab.id, {
                type: "FORCE_APPLY_SETTINGS",
                action: "updateBackground"
              }).catch(() => {});
            }
          });
        });

        // Button feedback
        const origText = btnApplySave.textContent;
        btnApplySave.textContent = "Saved! ✓";
        btnApplySave.style.backgroundColor = "#16a34a";
        setTimeout(() => {
          btnApplySave.textContent = origText;
          btnApplySave.style.backgroundColor = "";
        }, 1200);
        });
      });
    }
  });
});
