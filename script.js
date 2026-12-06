
(() => {
  "use strict";

  // =========================================
  // MORS ART — PUBLIC WEBSITE SCRIPT
  // =========================================

  const cfg = window.MORS_CONFIG || {};

  const ready =
    typeof cfg.SUPABASE_URL === "string" &&
    cfg.SUPABASE_URL.startsWith("https://") &&
    typeof cfg.SUPABASE_ANON_KEY === "string" &&
    cfg.SUPABASE_ANON_KEY.length > 0 &&
    !cfg.SUPABASE_ANON_KEY.includes("YOUR_");

  let db = null;

  if (ready && window.supabase) {
    if (!window.MORS_DB) {
      window.MORS_DB = window.supabase.createClient(
        cfg.SUPABASE_URL,
        cfg.SUPABASE_ANON_KEY
      );
    }
    db = window.MORS_DB;
  }

  const BUCKET = "portfolio-images";

  // =========================================
  // HELPERS
  // =========================================

  const $ = (selector) => document.querySelector(selector);

  const esc = (value = "") =>
    String(value).replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[char]);

  function imageUrl(path) {
  if (!path || !db) return "";

  const { data, error } = db.storage
    .from(BUCKET)
    .getPublicUrl(path);

  if (error || !data?.publicUrl) return "";

  return data.publicUrl;
}

  function thumbnailUrl(path) {
    if (!path || !/\.webp$/i.test(path)) return imageUrl(path);
    return imageUrl(path.replace(/\.webp$/i, "-thumb.webp"));
  }

  function safeUrl(value) {
    if (!value) return "";

    try {
      const url = new URL(value);
      return ["https:", "http:"].includes(url.protocol) ? url.href : "";
    } catch {
      return "";
    }
  }

  function setText(selector, value) {
    const element = $(selector);
    if (element && value) element.textContent = value;
  }

  // =========================================
  // CATEGORY & DISPLAY STATUS
  // =========================================

  function normalizeCategory(value) {
    const category = String(value || "Beyond Canvas")
      .trim()
      .toLowerCase()
      .replace(/[\s-]+/g, "_");

    if (category === "other") return "beyond_canvas";

    return category;
  }

  function normalizeDisplayStatus(value) {
    const status = String(value || "published")
      .trim()
      .toLowerCase()
      .replace(/[\s-]+/g, "_");

    const allowed = [
      "published",
      "upcoming_release",
      "work_in_progress",
      "study_of_artworks"
    ];

    return allowed.includes(status) ? status : "published";
  }

  function getDisplayStatusLabel(status) {
    const labels = {
      published: "",
      upcoming_release: "COMING SOON",
      work_in_progress: "WORK IN PROGRESS",
      study_of_artworks: "STUDY OF ARTWORKS"
    };

    return labels[normalizeDisplayStatus(status)];
  }

  // =========================================
  // DISPLAY STATUS STYLES
  // Injected here so no separate CSS edit
  // is required for these new features.
  // =========================================

 
function installArtworkStatusStyles() {
  if ($("#mors-art-status-styles")) return;

  const style = document.createElement("style");
  style.id = "mors-art-status-styles";

  style.textContent = `
    .art-image {
      position: relative;
      overflow: hidden;
    }

    /* Let the ribbon sit over the complete outer frame edge.
       The actual artwork remains clipped by its inner image wrapper. */
    .art-card .art-image {
      overflow: visible !important;
    }

    .art-status-label {
      position: absolute;
      z-index: 5;
      top: 18px;
      left: 18px;
      display: inline-block;
      padding: 10px 15px;
      background: #171717;
      color: #fff;
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 2px;
      pointer-events: none;
    }

    /* CLEAN RECTANGULAR STATUS LABEL — 30px below the frame's top edge */
    .art-status-label.status-upcoming_release {
      top: 40px;
      left: -12px;
      width: 238px;
      min-height: 46px;
      padding: 13px 24px;
      display: flex;
      align-items: center;
      justify-content: center;
      text-align: center;
      transform: none;
      border: 1px solid rgba(255, 255, 255, .38);
      border-left: 0;
      border-radius: 0 3px 3px 0;
      box-shadow:
        0 6px 12px rgba(0, 0, 0, .24),
        0 2px 3px rgba(0, 0, 0, .16),
        inset 0 1px 0 rgba(255, 255, 255, .24),
        inset 0 -3px 0 rgba(0, 0, 0, .14);
      letter-spacing: 1.8px;
      font-size: 11px;
      line-height: 1;
      text-shadow: 0 1px 1px rgba(0, 0, 0, .22);
      isolation: isolate;
      overflow: hidden;
    }

    /* Remove the pointed ribbon tails entirely. */
    .art-status-label.status-upcoming_release::before,
    .art-status-label.status-upcoming_release::after {
      content: none !important;
    }

    .art-status-label.status-upcoming_release.status-available {
      background: linear-gradient(180deg, #43a66b 0%, #27834c 48%, #17633a 100%);
      color: #fff;
    }

    .art-status-label.status-upcoming_release.status-sold {
      background: linear-gradient(180deg, #dc5a5a 0%, #bd3838 48%, #8f2525 100%);
      color: #fff;
    }

    .art-status-label.status-upcoming_release.status-collection {
      background: linear-gradient(180deg, #e0bd59 0%, #c99b32 48%, #98701e 100%);
      color: #171717;
      text-shadow: 0 1px 0 rgba(255, 255, 255, .22);
    }

    .art-status-label.status-upcoming_release.status-on-loan {
      background: linear-gradient(180deg, #5b9bc2 0%, #397da9 48%, #285b7e 100%);
      color: #fff;
    }

    .art-status-label.status-upcoming_release.status-default {
      background: linear-gradient(180deg, #71665c 0%, #514941 48%, #39332e 100%);
      color: #fff;
    }

    .status-work_in_progress .art-status-label {
      background: #a47d39;
    }

    .status-study_of_artworks .art-status-label {
      background: #555;
    }

    .upcoming-image {
      width: 100%;
      height: 100%;
      overflow: hidden;
    }

    .upcoming-image img {
      filter: blur(9px);
      transform: scale(1.06);
    }

    /* SELECTED WORKS FILTERS */
    #workFilters {
      display: flex;
      flex-wrap: nowrap;
      gap: 8px;
      align-items: center;
      overflow-x: auto;
      padding-bottom: 12px;
      scrollbar-width: thin;
      width: 100%;
    }

    #workFilters .filter {
      flex: 0 0 auto;
      white-space: nowrap;
      background: #e2ded9;
      color: #514941;
      border: 1px solid #d0c9c2;
      border-radius: 3px;
      padding: 11px 14px;
      font-size: 10px;
      font-weight: 600;
      letter-spacing: 1px;
      cursor: pointer;
      transition: all 0.25s ease;
    }

    #workFilters .filter.active {
      background: #6b625b;
      color: #f5f1ec;
      border-color: #6b625b;
    }

    #workFilters .filter:hover {
      background: #82776e;
      color: #fff;
      border-color: #82776e;
    }

    #workFilters .filter.active:hover {
      background: #514941;
      border-color: #514941;
    }

    #workFilters .filter:focus-visible {
      outline: 2px solid #8b7e72;
      outline-offset: 3px;
    }

    
/* ARTWORK AVAILABILITY COLOR CODING */
.artwork-availability {
  display: inline-block;
  width: fit-content;
  padding: 5px 10px;
  border-radius: 3px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 1px;
  transition: color .3s ease, background .3s ease;
}

/* LIGHT MODE */
body[data-theme="light"] .artwork-availability.status-available {
  color: #236b43;
  background: #e0f1e6;
}

body[data-theme="light"] .artwork-availability.status-sold {
  color: #a52d2d;
  background: #f8e2e0;
}

body[data-theme="light"] .artwork-availability.status-collection {
  color: #85631b;
  background: #f5ebc9;
}

body[data-theme="light"] .artwork-availability.status-on-loan {
  color: #315f82;
  background: #e1edf6;
}

body[data-theme="light"] .artwork-availability.status-default {
  color: #514941;
  background: #e2ded9;
}

/* DARK MODE */
body[data-theme="dark"] .artwork-availability.status-available {
  color: #72E6A0 !important;
  background: #153D2A !important;
}

body[data-theme="dark"] .artwork-availability.status-sold {
  color: #FF8585 !important;
  background: #4A2020 !important;
}

body[data-theme="dark"] .artwork-availability.status-collection {
  color: #FFD477 !important;
  background: #493918 !important;
}

body[data-theme="dark"] .artwork-availability.status-on-loan {
  color: #80C9FF !important;
  background: #183B55 !important;
}

body[data-theme="dark"] .artwork-availability.status-default {
  color: #D0CBC1 !important;
  background: #393631 !important;
}

  `;

  document.head.appendChild(style);
}


  // =========================================
  // DYNAMIC ARTWORK FRAME PALETTE
  // =========================================


function applyPicturePaletteToFrames(container = document) {
  const cards = container.querySelectorAll(".art-card, .art-preview-item");

  cards.forEach((card) => {
    const frameBox = card.querySelector(".art-image");
    const img = card.querySelector(".art-image img");

    if (!frameBox || !img) return;

    const extractPalette = () => {
      if (!img.complete || !img.naturalWidth || !img.naturalHeight) {
        return;
      }

      try {
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");

        if (!ctx) return;

        canvas.width = 48;
        canvas.height = 48;

        ctx.drawImage(img, 0, 0, 48, 48);

        const { data } = ctx.getImageData(
          0, 0, canvas.width, canvas.height
        );

        const buckets = new Map();
        const glowBuckets = new Map();

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const a = data[i + 3];

          if (a < 128) continue;

          // ORIGINAL 12-COLOR FRAME PALETTE
          const qr = Math.min(255, Math.round(r / 28) * 28);
          const qg = Math.min(255, Math.round(g / 28) * 28);
          const qb = Math.min(255, Math.round(b / 28) * 28);

          const key = `${qr},${qg},${qb}`;
          buckets.set(key, (buckets.get(key) || 0) + 1);

          // SEPARATE RGB BACKLIGHT PALETTE
          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          const saturation = max === 0 ? 0 : (max - min) / max;

          // Exclude gray, near-white, and near-black pixels.
          if (
            max < 35 ||
            max > 245 ||
            saturation < 0.20 ||
            max - min < 28
          ) {
            continue;
          }

          const gr = Math.min(255, Math.round(r / 24) * 24);
          const gg = Math.min(255, Math.round(g / 24) * 24);
          const gb = Math.min(255, Math.round(b / 24) * 24);

          const glowKey = `${gr},${gg},${gb}`;

          // Give more weight to vivid colors.
          const weight = 0.7 + saturation;

          glowBuckets.set(
            glowKey,
            (glowBuckets.get(glowKey) || 0) + weight
          );
        }

        // EXTRACT ORIGINAL FRAME COLORS
        const sorted = [...buckets.entries()]
          .sort((a, b) => b[1] - a[1]);

        const palette = [];

        const isDistinct = (rgbA, rgbB) => {
          const [r1, g1, b1] = rgbA.split(",").map(Number);
          const [r2, g2, b2] = rgbB.split(",").map(Number);

          return Math.hypot(
            r1 - r2,
            g1 - g2,
            b1 - b2
          ) > 45;
        };

        for (const [rgb] of sorted) {
          if (palette.every((chosen) => isDistinct(chosen, rgb))) {
            palette.push(rgb);
          }

          if (palette.length === 12) break;
        }

        if (!palette.length) return;

        const fallback = palette[palette.length - 1];

        frameBox.style.setProperty(
          "--art-dominant-color",
          palette[0]
        );

        // EXTRACT THREE DISTINCT VIVID GLOW COLORS
        const sortedGlow = [...glowBuckets.entries()]
          .sort((a, b) => b[1] - a[1]);

        const glowPalette = [];

        for (const [rgb] of sortedGlow) {
          if (glowPalette.every((chosen) => isDistinct(chosen, rgb))) {
            glowPalette.push(rgb);
          }

          if (glowPalette.length === 3) break;
        }

        // If the artwork is monochrome, use its original palette.
        const glowColors = [
          glowPalette[0] || palette[0] || fallback,
          glowPalette[1] || glowPalette[0] || palette[1] || fallback,
          glowPalette[2] || glowPalette[1] || glowPalette[0] || fallback
        ];

        frameBox.style.setProperty(
          "--art-glow-1",
          `rgba(${glowColors[0]}, 0.60)`
        );

        frameBox.style.setProperty(
          "--art-glow-2",
          `rgba(${glowColors[1]}, 0.38)`
        );

        frameBox.style.setProperty(
          "--art-glow-3",
          `rgba(${glowColors[2]}, 0.24)`
        );

        // PRESERVE THE EXISTING 12-COLOR FRAME
        for (let i = 0; i < 12; i++) {
          const color = palette[i] || fallback;

          frameBox.style.setProperty(
            `--c${i + 1}`,
            color
          );
        }

      } catch (error) {
        console.warn(
          "Artwork color extraction failed:",
          error.message
        );
      }
    };

    if (img.complete && img.naturalWidth > 0) {
      extractPalette();
    } else {
      img.addEventListener("load", extractPalette, { once: true });
    }
  });
}


     

 
  // =========================================
  // PROFILE
  // =========================================

  
async function loadProfile() {
  if (!db) return;

  const { data, error } = await db
    .from("site_profile")
    .select("*")
    .eq("id", 1)
    .maybeSingle();

  if (error) {
    console.error("Profile loading error:", error.message);
    return;
  }

  if (!data) return;

  const profileFields = [
    {
      value: data.artist_name,
      selectors: [
        "#artistName",
        ".artist-name",
        "[data-profile='artist_name']"
      ]
    },
    {
      value: data.hero_intro,
      selectors: [
        "#heroIntro",
        ".hero-intro",
        "[data-profile='hero_intro']"
      ]
    },
    {
      value: data.bio,
      selectors: [
        "#artistBio",
        ".artist-bio",
        "[data-profile='bio']"
      ]
    }
  ];

  profileFields.forEach((field) => {
    if (!field.value) return;

    field.selectors.forEach((selector) => {
      document.querySelectorAll(selector).forEach((element) => {
        element.textContent = field.value;
      });
    });
  });
}

async function loadAwards() {
  const container = $("#awardList");
  if (!container || !db) return;

  container.innerHTML = '<p class="muted">Loading milestones...</p>';

  const { data, error } = await db
    .from("awards")
    .select("*")
    .eq("published", true)
    .order("year", { ascending: false });

  if (error) {
    console.error("Awards loading error:", error);

    container.innerHTML =
      '<p class="muted">Unable to load milestones.</p>';

    return;
  }

  if (!data || data.length === 0) {
    container.innerHTML =
      '<p class="muted">Awards and exhibitions will appear here.</p>';
    return;
  }

  container.innerHTML = data.map((award) => {
    const details = award.description || "";

    return `
      <article class="award-item">
        <div class="award-main">
          <div class="award-year">${esc(award.year || "")}</div>

          <div class="award-copy">
            <p class="eyebrow">${esc(award.organization || "")}</p>
            <h3>${esc(award.title || "")}</h3>
            <p>${esc(award.recognition || "")}</p>
          </div>

          ${details ? `
            <button
              type="button"
              class="award-toggle"
              aria-expanded="false"
              aria-label="View milestone details"
            >
              <span>↓</span>
            </button>
          ` : ""}
        </div>

        ${details ? `
          <div class="award-details" hidden>
            <p>${esc(details)}</p>
          </div>
        ` : ""}
      </article>
    `;
  }).join("");
}

  // =========================================
  // HERO ARTWORK SLIDESHOW + GLITCH
  // =========================================

  let heroArtworkList = [];
  let heroArtworkIndex = 0;
  let heroTimer = null;
  let heroGlitchLayer = null;
  let heroGlitchImage = null;
  let heroTransitionTimers = [];

  function clearHeroTransitionTimers() {
    heroTransitionTimers.forEach(clearTimeout);
    heroTransitionTimers = [];
  }

  function setupHeroGlitch() {
    const inner = $(".hero-art-inner");
    if (!inner) return null;

    if (heroGlitchLayer && heroGlitchLayer.isConnected) {
      return heroGlitchLayer;
    }

    heroGlitchLayer = document.createElement("div");
    heroGlitchLayer.className = "hero-art-glitch";

    heroGlitchImage = document.createElement("img");
    heroGlitchImage.alt = "";
    heroGlitchImage.setAttribute("aria-hidden", "true");
    heroGlitchImage.draggable = false;

    const scanlines = document.createElement("div");
    scanlines.className = "hero-art-glitch-scanlines";
    scanlines.setAttribute("aria-hidden", "true");

    heroGlitchLayer.appendChild(heroGlitchImage);
    heroGlitchLayer.appendChild(scanlines);
    inner.appendChild(heroGlitchLayer);

    return heroGlitchLayer;
  }

  function showHeroArtwork(index) {
    const hero = $(".hero-art");
    const inner = $(".hero-art-inner");

    if (!hero || !inner || !heroArtworkList.length) return;

    const artwork = heroArtworkList[index];
    if (!artwork) return;

    const fullUrl = imageUrl(artwork.image_path);
    if (!fullUrl) return;

    const heroUrl = artwork.image_path && /\.webp$/i.test(artwork.image_path)
      ? imageUrl(artwork.image_path.replace(/\.webp$/i, "-hero.webp"))
      : fullUrl;

    const layer = setupHeroGlitch();
    if (!layer || !heroGlitchImage) return;

    heroGlitchImage.onerror = () => {
      heroGlitchImage.onerror = null;
      heroGlitchImage.src = fullUrl;
      layer.style.setProperty("--glitch-image", `url("${fullUrl}")`);
    };
    heroGlitchImage.src = heroUrl || fullUrl;
    layer.style.setProperty("--glitch-image", `url("${heroUrl || fullUrl}")`);

    hero.setAttribute(
      "aria-label",
      `Artwork preview: ${artwork.title || "MORS ART"}`
    );

    const caption = inner.querySelector(".hero-art-caption");
    if (caption) caption.textContent = artwork.title || "MORS ART";
  }

  function startHeroSlideshow() {
    const inner = $(".hero-art-inner");
    if (!inner || !heroArtworkList.length) return;

    if (heroTimer) {
      clearInterval(heroTimer);
      heroTimer = null;
    }

    clearHeroTransitionTimers();
    heroArtworkIndex = 0;

    showHeroArtwork(heroArtworkIndex);

    if (heroArtworkList.length < 2) return;

    heroTimer = setInterval(() => {
      const layer = setupHeroGlitch();
      if (!layer) return;

      layer.classList.remove("is-changing");
      void layer.offsetWidth;
      layer.classList.add("is-changing");

      heroTransitionTimers.push(setTimeout(() => {
        heroArtworkIndex =
          (heroArtworkIndex + 1) % heroArtworkList.length;

        showHeroArtwork(heroArtworkIndex);
      }, 200));

      heroTransitionTimers.push(setTimeout(() => {
        layer.classList.remove("is-changing");
      }, 450));

    }, 3000);
  }

  function loadHeroArtworks() {
    // Reuse the artwork list already fetched for the Gallery.
    // This avoids a second Supabase query for the Hero slideshow.
    heroArtworkList = (allArtworks || []).filter((artwork) => {
      return (
        artwork.image_path &&
        normalizeDisplayStatus(artwork.display_status) === "published"
      );
    });

    startHeroSlideshow();
  }

  // =========================================
  // ARTWORK GALLERY
  // =========================================

  let allArtworks = [];
  let artworkPhotos = {};

  async function loadAdditionalArtworkPhotos(artworks) {
    artworkPhotos = {};

    const eligible = artworks.filter(
      (artwork) => artwork.show_gallery !== false
    );

    const ids = eligible.map((artwork) => artwork.id);
    if (!ids.length) return;

    const { data, error } = await db
      .from("artwork_images")
      .select("*")
      .in("artwork_id", ids)
      .order("sort_order", { ascending: true });

    if (error) {
      console.error("Additional artwork photos error:", error.message);
      return;
    }

    (data || []).forEach((photo) => {
      if (!artworkPhotos[photo.artwork_id]) {
        artworkPhotos[photo.artwork_id] = [];
      }

      artworkPhotos[photo.artwork_id].push(photo);
    });
  }

  function renderArtworkPhotos(artwork) {
    if (artwork.show_gallery === false) return "";

    const photos = artworkPhotos[artwork.id] || [];
    if (!photos.length) return "";

    return `
      <div class="artwork-gallery">
        <button
          type="button"
          class="artwork-gallery-toggle"
          aria-expanded="false"
        >
          <span>DETAILS & CLOSE-UPS (${photos.length})</span>
          <span class="gallery-toggle-icon">↓</span>
        </button>

        <div class="artwork-gallery-panel" hidden>
          <div class="artwork-gallery-grid">
            ${photos.map((photo, index) => {
              const url = imageUrl(photo.image_path);
              if (!url) return "";

              return `
                <a
                  class="artwork-gallery-photo"
                  href="${esc(url)}"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Open artwork detail photo ${index + 1}"
                >
                  <img
                    src="${esc(url)}"
                    alt="${esc(
                      photo.image_alt ||
                      artwork.title + " detail " + (index + 1)
                    )}"
                    loading="lazy"
                  >
                  <span>VIEW CLOSE-UP ↗</span>
                </a>
              `;
            }).join("")}
          </div>
        </div>
      </div>
    `;
  }

  // =========================================
  // ARTWORK SOCIAL LINKS
  // =========================================

  function renderArtworkSocialLinks(artwork) {
    const links = [];

    const socialPlatforms = [
      ["youtube", "YOUTUBE"],
      ["facebook", "FACEBOOK"],
      ["instagram", "INSTAGRAM"]
    ];

    socialPlatforms.forEach(([platform, label]) => {
      const value = artwork[`${platform}_url`];

      if (artwork[`show_${platform}`] === false || !value) return;

      const url = safeUrl(value);
      if (!url) return;

      links.push(`
        <a href="${esc(url)}" target="_blank" rel="noopener noreferrer">
          ${label} ↗
        </a>
      `);
    });

    if (!links.length) return "";

    return `
      <div class="artwork-social-links">
        <h4>EXPLORE MORE</h4>
        <div>${links.join("")}</div>
      </div>
    `;
  }

  // =========================================
  // ARTWORK INFORMATION
  // =========================================


function renderArtworkInformation(artwork) {
  const information = [];

  if (artwork.show_price && artwork.price) {
    information.push(`
      <div class="artwork-info-item">
        <span>PRICE</span>
        <strong>${esc(artwork.price)}</strong>
      </div>
    `);
  }

  if (artwork.show_current_holder && artwork.current_holder) {
    information.push(`
      <div class="artwork-info-item">
        <span>CURRENT HOLDER / COLLECTOR</span>
        <strong>${esc(artwork.current_holder)}</strong>
      </div>
    `);
  }

  if (artwork.show_status && artwork.artwork_status) {
    const status = String(artwork.artwork_status)
      .trim()
      .toLowerCase()
      .replace(/[_-]+/g, " ");

    const statusClass = {
      "available": "status-available",
      "sold": "status-sold",
      "in collection": "status-collection",
      "collection": "status-collection",
      "on loan": "status-on-loan"
    }[status] || "status-default";

    information.push(`
      <div class="artwork-info-item">
        <span>STATUS</span>
        <strong class="artwork-availability ${statusClass}">
          ${esc(artwork.artwork_status)}
        </strong>
      </div>
    `);
  }

  information.push(`
      <div class="artwork-info-item artwork-story-info">
        <span>MORE ABOUT THIS WORK</span>
        <a class="behind-canvas-text-link" href="behind-the-canvas.html?id=${encodeURIComponent(artwork.id)}">
          BEHIND THE CANVAS <span aria-hidden="true">↗</span>
        </a>
      </div>
  `);

  if (!information.length) return "";

  return `
    <div class="artwork-information">
      ${information.join("")}
    </div>
  `;
}


  // =========================================
  // ARTWORK INQUIRY
  // =========================================

  function renderArtworkInquiry(artwork) {
    if (artwork.show_inquiry === false) return "";

    return `
      <button
        type="button"
        class="button button-dark artwork-inquiry"
        data-artwork-title="${esc(artwork.title)}"
      >
        INQUIRE ABOUT THIS ARTWORK ↗
      </button>
    `;
  }

  // =========================================
  // ARTWORK CARD
  // =========================================


function renderArtwork(artwork) {
  const url = imageUrl(artwork.image_path);
  const previewUrl = thumbnailUrl(artwork.image_path);
  const previewFallback = previewUrl && previewUrl !== url
    ? ` onerror="this.onerror=null;this.src='${esc(url)}'"`
    : "";

  const category = normalizeCategory(artwork.category);
  const displayStatus = normalizeDisplayStatus(artwork.display_status);
  const statusLabel = getDisplayStatusLabel(displayStatus);

  const artworkStatus = String(artwork.artwork_status || "")
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, " ");

  const markerClass = {
    "available": "status-available",
    "sold": "status-sold",
    "in collection": "status-collection",
    "collection": "status-collection",
    "on loan": "status-on-loan"
  }[artworkStatus] || "status-default";

  const statusMarker =
    artwork.show_status && artwork.artwork_status
      ? `
        <button
          type="button"
          class="artwork-status-marker ${markerClass}"
          aria-label="Artwork status: ${esc(artwork.artwork_status)}"
          title="${esc(artwork.artwork_status)}"
        >
          <span class="artwork-status-logo"></span>
          <span class="artwork-status-tooltip">
            ${esc(artwork.artwork_status)}
          </span>
        </button>
      `
      : "";

  const image = url ? `
    <div class="art-image">

      ${displayStatus === "upcoming_release" ? `
        <div class="upcoming-image">
          <img
            src="${esc(previewUrl || url)}"
            alt="${esc(artwork.image_alt || artwork.title)}"
            crossorigin="anonymous"
            loading="lazy"${previewFallback}
          >
        </div>
      ` : `
        <a
          href="${esc(url)}"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="View ${esc(artwork.title)} full image"
        >
          <img
            src="${esc(url)}"
            alt="${esc(artwork.image_alt || artwork.title)}"
            crossorigin="anonymous"
            loading="lazy"
          >
        </a>
      `}

      ${statusLabel ? `
        <span class="art-status-label status-${displayStatus} ${markerClass}">
          ${esc(statusLabel)}
        </span>
      ` : ""}

      ${statusMarker}

    </div>
  ` : "";

  const caption = artwork.image_alt
    ? `<p class="art-image-alt">${esc(artwork.image_alt)}</p>`
    : "";

  const metadata = [
    artwork.medium,
    artwork.dimensions,
    artwork.year
  ].filter(Boolean).map(esc).join(" · ");

  const description =
    artwork.show_description !== false && artwork.description
      ? `<p class="art-description">${esc(artwork.description)}</p>`
      : "";

  const information = renderArtworkInformation(artwork);
  const photos = renderArtworkPhotos(artwork);
  const social = renderArtworkSocialLinks(artwork);
  const inquiry = renderArtworkInquiry(artwork);

  const hasDetails =
    description || information || photos || social || inquiry;

  return `
   <article
  class="art-card status-${esc(displayStatus)}"
  data-artwork-id="${esc(artwork.id)}"
  data-category="${esc(category)}"
  data-display-status="${esc(displayStatus)}"
>
      ${image}

      <div class="art-card-content">

        ${caption}

        <div class="art-card-heading">
          <div>
            <h3>${esc(artwork.title)}</h3>
            <p class="art-meta">${metadata}</p>
          </div>

          ${hasDetails ? `
            <button
              type="button"
              class="art-expand"
              aria-expanded="false"
              aria-label="View details for ${esc(artwork.title)}"
            >
              <span>↓</span>
            </button>
          ` : ""}
        </div>

        ${hasDetails ? `
          <div class="art-details" hidden>
            ${description}
            ${information}
            ${photos}
            ${social}
            ${inquiry}
          </div>
        ` : ""}

      </div>
    </article>
  `;
}


  // =========================================
  // LOAD ARTWORKS
  // =========================================

  async function loadArtworks(filter = "all") {
    const grid = $("#artGrid");
    if (!grid || !db) return;

    grid.innerHTML = '<p class="muted">Loading artworks...</p>';

    const { data, error } = await db
      .from("artworks")
      .select("*")
      .eq("published", true)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Artwork loading error:", error.message);

      grid.innerHTML =
        '<p class="muted">Unable to load the artwork collection. Please try again later.</p>';

      return;
    }

    allArtworks = data || [];

    await loadAdditionalArtworkPhotos(allArtworks);

    renderArtworkGrid(filter);
  }

  // =========================================
  // RENDER ARTWORK GRID
  // =========================================

 function renderArtworkGrid(filter = "all") {
  const grid = $("#artGrid");
  if (!grid) return;

  grid.classList.remove("is-preview");

    const categoryFilters = [
      "painting",
      "mixed_media",
      "sculpture",
      "digital_arts",
      "beyond_canvas"
    ];

    const statusFilters = [
      "upcoming_release",
      "work_in_progress",
      "study_of_artworks"
    ];

    const filtered = allArtworks.filter((artwork) => {
      const category = normalizeCategory(artwork.category);
      const status = normalizeDisplayStatus(artwork.display_status);

      if (filter === "all") {
        return status === "published";
      }

      if (categoryFilters.includes(filter)) {
        return status === "published" && category === filter;
      }

      if (statusFilters.includes(filter)) {
        return status === filter;
      }

      return false;
    });

    if (!filtered.length) {
      grid.innerHTML =
        '<p class="muted">No artworks found in this collection yet.</p>';
      return;
    }

    grid.innerHTML = filtered.map(renderArtwork).join("");

    applyPicturePaletteToFrames(grid);
  }

// =========================================
// ARTWORK FILTERS — HOVER PREVIEW + CLICK LOCK
// =========================================

const workFilters = $("#workFilters");
const worksSection = $("#works");

const artworkFilters = [
  { label: "ALL WORKS", value: "all" },
  { label: "PAINTING", value: "painting" },
  { label: "MIXED MEDIA", value: "mixed_media" },
  { label: "SCULPTURE", value: "sculpture" },
  { label: "DIGITAL ARTS", value: "digital_arts" },
  { label: "BEYOND CANVAS", value: "beyond_canvas" },
  { label: "UPCOMING RELEASE", value: "upcoming_release" },
  { label: "WORK IN PROGRESS", value: "work_in_progress" },
  { label: "STUDY OF ARTWORKS", value: "study_of_artworks" }
];

let selectedArtworkFilter = "all";
let previewArtworkFilter = null;
let mobileTapCandidate = null;

const hasDesktopHover = () =>
  window.matchMedia("(hover: hover) and (pointer: fine)").matches;

if (workFilters) {
  workFilters.innerHTML = artworkFilters.map((filter) => `
    <button
      type="button"
      class="filter ${filter.value === "all" ? "active" : ""}"
      data-filter="${filter.value}"
      aria-pressed="${filter.value === "all" ? "true" : "false"}"
    >
      ${filter.label}
    </button>
  `).join("");

  function getArtworksForFilter(filter) {
    const categoryFilters = [
      "painting",
      "mixed_media",
      "sculpture",
      "digital_arts",
      "beyond_canvas"
    ];

    const statusFilters = [
      "upcoming_release",
      "work_in_progress",
      "study_of_artworks"
    ];

    return allArtworks.filter((artwork) => {
      const category = normalizeCategory(artwork.category);
      const status = normalizeDisplayStatus(artwork.display_status);

      if (filter === "all") {
        return status === "published";
      }

      if (categoryFilters.includes(filter)) {
        return status === "published" && category === filter;
      }

      if (statusFilters.includes(filter)) {
        return status === filter;
      }

      return false;
    });
  }

  // ART BOOK VIEW — reuses the published Supabase artwork records.
  const worksModeToggle = $("#worksModeToggle");
  const artBookView = $("#artBookView");
  const bookSpread = $("#bookSpread");
  const bookTocPage = $("#bookTocPage");
  const bookArtworkPage = $("#bookArtworkPage");
  const bookTocList = $("#bookTocList");
  const bookTocGallery = $("#bookTocGallery");
  let bookTocPanState = null;
  bookTocGallery?.addEventListener("wheel", (event) => {
    if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
      bookTocGallery.scrollLeft += event.deltaY;
      event.preventDefault();
    }
  }, { passive: false });
  bookTocGallery?.addEventListener("pointerdown", (event) => {
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    bookTocPanState = { startX: event.clientX, startScroll: bookTocGallery.scrollLeft, moved: false };
    bookTocGallery.classList.add("is-panning");
  });
  window.addEventListener("pointermove", (event) => {
    if (!bookTocPanState) return;
    const distance = event.clientX - bookTocPanState.startX;
    if (Math.abs(distance) > 4) bookTocPanState.moved = true;
    if (bookTocPanState.moved) bookTocGallery.scrollLeft = bookTocPanState.startScroll - distance;
  });
  const finishBookTocPan = () => {
    if (!bookTocPanState) return;
    const wasMoved = bookTocPanState.moved;
    bookTocGallery.classList.remove("is-panning");
    bookTocPanState = null;
    if (wasMoved) {
      bookTocGallery.dataset.justPanned = "true";
      requestAnimationFrame(() => { delete bookTocGallery.dataset.justPanned; });
    }
  };
  window.addEventListener("pointerup", finishBookTocPan);
  window.addEventListener("pointercancel", finishBookTocPan);
  bookTocGallery?.addEventListener("click", (event) => {
    if (bookTocGallery.dataset.justPanned === "true") {
      event.preventDefault();
      event.stopPropagation();
      delete bookTocGallery.dataset.justPanned;
    }
  }, true);

  const bookBookmarks = $("#bookBookmarks");
  const bookContentsButton = $("#bookContentsButton");
  const bookPrevious = $("#bookPrevious");
  const bookNext = $("#bookNext");
  const bookPageCount = $("#bookPageCount");
  const bookCollectionLabel = $("#bookCollectionLabel");
  let isBookMode = false;
  let bookCategory = "all";
  let bookArtworkIndex = 0;
  let bookShowingContents = true;
  let bookIsTurning = false;

  const bookCategoryColors = {
    all: "#b99a54", painting: "#a65c45", mixed_media: "#71866b",
    sculpture: "#8a789f", digital_arts: "#647f9b", beyond_canvas: "#b07b48",
    upcoming_release: "#a88b50", work_in_progress: "#8b795f", study_of_artworks: "#777f86"
  };
  const bookCategoryFilters = artworkFilters.filter((item) =>
    ["all", "painting", "mixed_media", "sculpture", "digital_arts", "beyond_canvas", "upcoming_release", "work_in_progress", "study_of_artworks"].includes(item.value)
  );
  const getBookCategoryColor = (category) => bookCategoryColors[category] || "#9b8765";
  const getBookArtworks = (category = bookCategory) =>
    getArtworksForFilter(category).filter((artwork) => Boolean(artwork.image_path));

  function renderBookGalleryPreview() {
    if (!bookTocGallery) return;

    const artworks = allArtworks.filter((artwork) => {
      if (!artwork.image_path) return false;
      const status = normalizeDisplayStatus(artwork.display_status);
      const category = normalizeCategory(artwork.category);
      return status !== "upcoming_release"
        && status !== "study_of_artworks"
        && status !== "work_in_progress"
        && category !== "study_of_artworks"
        && category !== "work_in_progress";
    });
    const stampMarkup = (artwork) => {
      const url = imageUrl(artwork.image_path);
      if (!url) return "";
      const previewUrl = thumbnailUrl(artwork.image_path);
      const previewFallback = previewUrl !== url
        ? ` onerror="this.onerror=null;this.src='${esc(url)}'"`
        : "";

      const status = normalizeDisplayStatus(artwork.display_status);
      const category = normalizeCategory(artwork.category);
      const imageMarkup = status === "upcoming_release"
        ? `<div class="upcoming-image"><img src="${esc(url)}" alt="${esc(artwork.image_alt || artwork.title || "Artwork")}" crossorigin="anonymous" loading="lazy"></div>`
        : `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer" aria-label="View ${esc(artwork.title || "artwork")} full image"><img src="${esc(previewUrl)}" alt="${esc(artwork.image_alt || artwork.title || "Artwork")}" crossorigin="anonymous" loading="lazy"${previewFallback}></a>`;

      return `<article class="art-card book-toc-art-card status-${esc(status)}" data-artwork-id="${esc(artwork.id)}" data-category="${esc(category)}" data-display-status="${esc(status)}">
        <div class="art-image">${imageMarkup}</div>
      </article>`;
    };
    const columns = [];
    for (let i = 0; i < artworks.length; i += 3) columns.push(artworks.slice(i, i + 3));
    bookTocGallery.innerHTML = columns.map((column) =>
      `<div class="book-toc-stamp-column">${column.map(stampMarkup).join("")}</div>`
    ).join("");

    applyPicturePaletteToFrames(bookTocGallery);
  }

  function renderBookContents() {
    if (!bookTocList || !bookBookmarks) return;
    renderBookGalleryPreview();
    bookTocList.innerHTML = bookCategoryFilters.map((item, index) => {
      const count = getBookArtworks(item.value).length;
      const color = getBookCategoryColor(item.value);
      return `<button type="button" class="book-toc-item" data-book-category="${esc(item.value)}" style="--bookmark-color:${color}" ${count ? "" : "disabled"}>
        <span class="book-toc-index">${String(index + 1).padStart(2, "0")}</span>
        <span class="book-toc-name">${esc(item.label)}</span><span class="book-toc-dots"></span>
        <span class="book-toc-count">${String(count).padStart(2, "0")}</span></button>`;
    }).join("");
    bookBookmarks.innerHTML = bookCategoryFilters.map((item) => {
      const count = getBookArtworks(item.value);
      return `<button type="button" class="book-bookmark" data-book-category="${esc(item.value)}" data-tooltip="${esc(item.label)}" style="--bookmark-color:${getBookCategoryColor(item.value)}" title="${esc(item.label)} (${count.length})" aria-label="Open ${esc(item.label)} category" ${count.length ? "" : "disabled"}><span>${String(bookCategoryFilters.indexOf(item) + 1).padStart(2, "0")}</span></button>`;
    }).join("");
  }

  function updateBookNavigation() {
    const items = getBookArtworks();
    const pageLabel = bookShowingContents ? "INDEX" : `${String(bookArtworkIndex + 1).padStart(2, "0")} / ${String(items.length).padStart(2, "0")}`;
    if (bookPageCount) bookPageCount.textContent = pageLabel;
    const pageIndicator = $("#bookPageIndicator");
    if (pageIndicator) pageIndicator.textContent = pageLabel;
    if (bookPrevious) bookPrevious.disabled = bookShowingContents || bookArtworkIndex <= 0;
    if (bookNext) bookNext.disabled = bookShowingContents || bookArtworkIndex >= items.length - 1;
    if (bookCollectionLabel) {
      const category = bookCategoryFilters.find((item) => item.value === bookCategory);
      bookCollectionLabel.textContent = `MORS ART / ${category ? category.label : "THE COLLECTION"}`;
    }
    bookBookmarks?.querySelectorAll("[data-book-category]").forEach((button) => {
      const active = button.dataset.bookCategory === bookCategory && !bookShowingContents;
      button.classList.toggle("is-active", active);
      button.classList.toggle("is-current", active);
      button.setAttribute("aria-current", active ? "page" : "false");
    });
  }

  function showBookContents() {
    bookShowingContents = true;
    if (bookTocPage) bookTocPage.hidden = false;
    if (bookArtworkPage) bookArtworkPage.hidden = true;
    bookContentsButton?.classList.add("is-active");
    updateBookNavigation();
  }

  function renderBookArtwork() {
    const items = getBookArtworks();
    const artwork = items[bookArtworkIndex];
    if (!artwork) { showBookContents(); return; }
    const url = imageUrl(artwork.image_path);
    const category = bookCategoryFilters.find((item) => item.value === bookCategory);
    const metadata = [artwork.medium, artwork.dimensions, artwork.year].filter(Boolean).join(" · ");
    $("#bookArtworkImage").innerHTML = url ? `<img src="${esc(url)}" alt="${esc(artwork.image_alt || artwork.title || "Artwork")}" loading="lazy">` : "";
    $("#bookImageCaption").textContent = artwork.image_alt || "";
    $("#bookArtworkCategory").textContent = category ? category.label : "SELECTED WORK";
    $("#bookArtworkTitle").textContent = artwork.title || "Untitled";
    $("#bookArtworkMeta").textContent = metadata;
    const description = $("#bookArtworkDescription");
    description.textContent = artwork.show_description !== false && artwork.description
      ? artwork.description : "A visual exploration from the MORS ART collection.";
    const extras = $("#bookArtworkExtras");
    if (extras) extras.innerHTML = [renderArtworkInformation(artwork), renderArtworkSocialLinks(artwork), renderArtworkInquiry(artwork)].join("");
    $("#bookArtworkNumber").textContent = `${String(bookArtworkIndex + 1).padStart(2, "0")} / ${String(items.length).padStart(2, "0")}`;
    bookShowingContents = false;
    requestAnimationFrame(fitBookDescription);
    if (bookTocPage) bookTocPage.hidden = true;
    if (bookArtworkPage) bookArtworkPage.hidden = false;
    bookContentsButton?.classList.remove("is-active");
    updateBookNavigation();
  }

  function fitBookDescription() {
    const description = $("#bookArtworkDescription");
    if (!description) return;
    // Keep comfortable, readable type; the details panel now expands/scrolls
    // instead of shrinking long descriptions into tiny text.
    description.style.fontSize = window.matchMedia("(max-width: 800px)").matches ? "13px" : "14px";
  }

  function selectBookCategory(category) {
    if (!bookCategoryFilters.some((item) => item.value === category) || !getBookArtworks(category).length) return;
    bookCategory = category;
    bookArtworkIndex = 0;
    renderBookArtwork();
  }

  function turnBookPage(direction) {
    if (bookShowingContents || bookIsTurning) return;
    const nextIndex = bookArtworkIndex + direction;
    if (nextIndex < 0 || nextIndex >= getBookArtworks().length) return;
    bookArtworkIndex = nextIndex;
    renderBookArtwork();
    bookIsTurning = false;
  }

  function setBookMode(enabled) {
    isBookMode = Boolean(enabled);
    worksSection?.classList.toggle("is-book-mode", isBookMode);
    worksModeToggle?.setAttribute("aria-pressed", String(isBookMode));
    worksModeToggle?.setAttribute("aria-label", isBookMode ? "Switch to Gallery view" : "Switch to Art Book view");
    worksModeToggle?.querySelector('[data-mode-label="gallery"]')?.classList.toggle("is-active", !isBookMode);
    worksModeToggle?.querySelector('[data-mode-label="book"]')?.classList.toggle("is-active", isBookMode);
    if (artBookView) artBookView.hidden = !isBookMode;
    if (workFilters) workFilters.hidden = isBookMode;
    const grid = $("#artGrid");
    if (grid) grid.hidden = isBookMode;
    if (isBookMode) {
      renderBookContents();
      showBookContents();
      worksSection?.scrollIntoView({ behavior: "smooth", block: "start" });
    } else {
      previewArtworkFilter = null;
      updateFilterButtons();
      renderArtworkGrid(selectedArtworkFilter);
    }
  }

  worksModeToggle?.addEventListener("click", () => setBookMode(!isBookMode));
  bookContentsButton?.addEventListener("click", showBookContents);
  
  bookPrevious?.addEventListener("click", () => turnBookPage(-1));
  bookNext?.addEventListener("click", () => turnBookPage(1));
  bookTocList?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-book-category]");
    if (button && !button.disabled) selectBookCategory(button.dataset.bookCategory);
  });
  bookBookmarks?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-book-category]");
    if (button && !button.disabled) selectBookCategory(button.dataset.bookCategory);
  });
  // Floating mini category preview: rendered outside the book so no page container clips it.
  let bookCategoryPreview = null;
  const hideBookCategoryPreview = () => {
    bookCategoryPreview?.remove();
    bookCategoryPreview = null;
  };
  bookBookmarks?.addEventListener("pointerover", (event) => {
    const tab = event.target.closest("[data-book-category]");
    if (!tab || tab.disabled || event.relatedTarget?.closest?.("[data-book-category]") === tab) return;
    hideBookCategoryPreview();
    const preview = document.createElement("div");
    preview.className = "book-category-hover-preview";
    preview.textContent = tab.dataset.tooltip || tab.title || tab.getAttribute("aria-label") || "Category";
    document.body.appendChild(preview);
    bookCategoryPreview = preview;
    const rect = tab.getBoundingClientRect();
    const previewRect = preview.getBoundingClientRect();
    const left = Math.min(Math.max(12, rect.left + rect.width / 2 - previewRect.width / 2), window.innerWidth - previewRect.width - 12);
    const top = Math.max(12, rect.bottom + 10);
    preview.style.left = left + "px";
    preview.style.top = top + "px";
  });
  bookBookmarks?.addEventListener("pointerout", (event) => {
    if (event.target.closest("[data-book-category]") && !event.relatedTarget?.closest?.("[data-book-category]")) hideBookCategoryPreview();
  });
  bookBookmarks?.addEventListener("focusin", (event) => {
    const tab = event.target.closest("[data-book-category]");
    if (!tab || tab.disabled) return;
    hideBookCategoryPreview();
    const preview = document.createElement("div");
    preview.className = "book-category-hover-preview";
    preview.textContent = tab.dataset.tooltip || tab.title || "Category";
    document.body.appendChild(preview);
    bookCategoryPreview = preview;
    const rect = tab.getBoundingClientRect();
    preview.style.left = Math.min(Math.max(12, rect.left + rect.width / 2 - preview.offsetWidth / 2), window.innerWidth - preview.offsetWidth - 12) + "px";
    preview.style.top = Math.max(12, rect.bottom + 10) + "px";
  });
  bookBookmarks?.addEventListener("focusout", hideBookCategoryPreview);
  window.addEventListener("scroll", hideBookCategoryPreview, { passive: true });
  window.addEventListener("resize", () => { if (isBookMode && !bookShowingContents) fitBookDescription(); }, { passive: true });
  bookSpread?.addEventListener("keydown", (event) => {
    if (event.key === "ArrowRight") { event.preventDefault(); turnBookPage(1); }
    if (event.key === "ArrowLeft") { event.preventDefault(); turnBookPage(-1); }
    if (event.key === "Escape" && isBookMode) setBookMode(false);
  });
  function updateFilterButtons(previewFilter = null) {
    workFilters.querySelectorAll("[data-filter]").forEach((button) => {
      const filter = button.dataset.filter;

      button.classList.toggle(
        "active",
        filter === selectedArtworkFilter
      );

      button.classList.toggle(
        "previewing",
        Boolean(previewFilter) && filter === previewFilter
      );

      button.setAttribute(
        "aria-pressed",
        String(filter === selectedArtworkFilter)
      );
    });
  }

  function renderArtworkPreviewGrid(filter = "all") {
    const grid = $("#artGrid");
    if (!grid) return;

    const filtered = getArtworksForFilter(filter);

    grid.classList.add("is-preview");

    if (!filtered.length) {
      grid.innerHTML =
        '<p class="muted">No artworks found in this collection yet.</p>';
      return;
    }

    grid.innerHTML = filtered.map((artwork) => {
      const url = imageUrl(artwork.image_path);
      if (!url) return "";
      const previewUrl = thumbnailUrl(artwork.image_path);
      const previewFallback = previewUrl !== url
        ? ` onerror="this.onerror=null;this.src='${esc(url)}'"`
        : "";

      return `
  
  <figure
    class="art-preview-item status-${esc(normalizeDisplayStatus(artwork.display_status))}"
    data-display-status="${esc(normalizeDisplayStatus(artwork.display_status))}"
    data-artwork-id="${esc(artwork.id)}"
    role="button"
    tabindex="0"
    aria-label="Open details for ${esc(artwork.title || "Artwork")}"
  >
          <div class="art-image">
            <img
              src="${esc(previewUrl)}"
              alt="${esc(artwork.image_alt || artwork.title || "Artwork")}"
              crossorigin="anonymous"
              loading="lazy"${previewFallback}
            >
          </div>
          <figcaption>${esc(artwork.title || "")}</figcaption>
        </figure>
      `;
    }).join("");

    applyPicturePaletteToFrames(grid);
  }

  function showArtworkPreview(filter) {
    previewArtworkFilter = filter;
    renderArtworkPreviewGrid(filter);
    updateFilterButtons(filter);
  }

  function selectArtworkFilter(filter) {
    selectedArtworkFilter = filter;
    previewArtworkFilter = null;
    mobileTapCandidate = null;

    updateFilterButtons();
    renderArtworkGrid(selectedArtworkFilter);
  }

  // DESKTOP: Hover temporarily previews the category.
  workFilters.addEventListener("pointerover", (event) => {
    if (!hasDesktopHover()) return;

    const button = event.target.closest("[data-filter]");
    if (!button || !workFilters.contains(button)) return;

    const filter = button.dataset.filter;

    if (previewArtworkFilter === filter) return;

    showArtworkPreview(filter);
  });

  // CLICK / TOUCH:
  // Desktop click selects immediately.
  // Mobile first tap previews; second tap selects.
  workFilters.addEventListener("click", (event) => {
    const button = event.target.closest("[data-filter]");
    if (!button || !workFilters.contains(button)) return;

    const filter = button.dataset.filter;

    // Keyboard activation selects immediately.
    if (hasDesktopHover() || event.detail === 0) {
      selectArtworkFilter(filter);
      return;
    }

    // Mobile: second tap on the same preview selects it.
    if (
      previewArtworkFilter === filter &&
      mobileTapCandidate === filter
    ) {
      selectArtworkFilter(filter);
      return;
    }

    // Mobile: first tap shows the preview.
    mobileTapCandidate = filter;
    showArtworkPreview(filter);
  });

  // DESKTOP: Leaving Selected Works restores the last selected category.
 
  worksSection?.addEventListener("pointerleave", () => {
    if (!hasDesktopHover() || !previewArtworkFilter) return;

    previewArtworkFilter = null;
    updateFilterButtons();
    renderArtworkGrid(selectedArtworkFilter);
  });

  // CLICK A PREVIEW ARTWORK TO OPEN ITS FULL DETAILS
  function openArtworkFromPreview(artworkId) {
    if (!artworkId) return;

    const grid = $("#artGrid");
    if (!grid) return;

    const artwork = allArtworks.find(
      (item) => String(item.id) === String(artworkId)
    );

    if (!artwork) return;

    // Lock the category currently being previewed.
    const category = previewArtworkFilter || selectedArtworkFilter;

    selectedArtworkFilter = category;
    previewArtworkFilter = null;
    mobileTapCandidate = null;

    updateFilterButtons();

    // Restore the original artwork card interface.
    renderArtworkGrid(selectedArtworkFilter);

    // Find the selected artwork in the restored grid.
    const selectedCard = Array.from(
      grid.querySelectorAll(".art-card")
    ).find(
      (card) => card.dataset.artworkId === String(artworkId)
    );

    if (!selectedCard) return;

    // Automatically expand its existing details.
    const details = selectedCard.querySelector(".art-details");
    const expandButton = selectedCard.querySelector(".art-expand");

    if (details && expandButton) {
      details.hidden = false;

      expandButton.setAttribute("aria-expanded", "true");
      expandButton.classList.add("active");

      const arrow = expandButton.querySelector("span");
      if (arrow) arrow.textContent = "↑";
    }

    // Scroll to the selected artwork.
    selectedCard.scrollIntoView({
      behavior: "smooth",
      block: "center"
    });
  }

  // Mouse / touch click
  $("#artGrid")?.addEventListener("click", (event) => {
    const previewItem = event.target.closest(".art-preview-item");
    if (!previewItem) return;

    openArtworkFromPreview(previewItem.dataset.artworkId);
  });

  // Keyboard accessibility
  $("#artGrid")?.addEventListener("keydown", (event) => {
    const previewItem = event.target.closest(".art-preview-item");
    if (!previewItem) return;

    if (event.key !== "Enter" && event.key !== " ") return;

    event.preventDefault();
    openArtworkFromPreview(previewItem.dataset.artworkId);
  });
}



  // =========================================
  // ARTWORK DETAILS EXPANSION
  // =========================================

  document.addEventListener("click", (event) => {
    const button = event.target.closest(".art-expand");
    if (!button) return;

    const card = button.closest(".art-card");
    const details = card?.querySelector(".art-details");
    if (!details) return;

    const isOpen = !details.hidden;
    details.hidden = isOpen;

    button.setAttribute("aria-expanded", String(!isOpen));
    button.classList.toggle("active", !isOpen);

    const arrow = button.querySelector("span");
    if (arrow) arrow.textContent = isOpen ? "↓" : "↑";
  });

  // =========================================
  // ARTWORK CLOSE-UPS TOGGLE
  // =========================================

  document.addEventListener("click", (event) => {
    const button = event.target.closest(".artwork-gallery-toggle");
    if (!button) return;

    const gallery = button.closest(".artwork-gallery");
    const panel = gallery?.querySelector(".artwork-gallery-panel");
    if (!panel) return;

    const isOpen = !panel.hidden;
    panel.hidden = isOpen;

    button.setAttribute("aria-expanded", String(!isOpen));
    button.classList.toggle("active", !isOpen);

    const icon = button.querySelector(".gallery-toggle-icon");
    if (icon) icon.textContent = isOpen ? "↓" : "↑";
  });

  // =========================================
  // ARTWORK INQUIRY BUTTON
  // =========================================

  document.addEventListener("click", (event) => {
    const button = event.target.closest(".artwork-inquiry");
    if (!button) return;

    const artworkTitle = button.dataset.artworkTitle || "";
    const form = $("#contactForm");
    const contactSection = $("#contact");

    if (!form || !contactSection) return;

    const subject = form.elements.namedItem("subject");
    const message = form.elements.namedItem("message");

    if (subject) {
      subject.value = `Artwork Inquiry: ${artworkTitle}`;
    }

    if (message && !message.value.trim()) {
      message.placeholder =
        `I'm interested in "${artworkTitle}". Please tell me more about this artwork...`;
    }

    contactSection.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });

    setTimeout(() => {
      form.elements.namedItem("name")?.focus();
    }, 600);
  });

  // =========================================
  // AWARDS & MILESTONES
  // =========================================

  async function loadAwards() {
    const container = $("#awardList");
    if (!container || !db) return;

    container.innerHTML = '<p class="muted">Loading milestones...</p>';

    const { data, error } = await db
      .from("awards")
      .select("*")
      .eq("published", true)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Awards loading error:", error.message);

      container.innerHTML =
        '<p class="muted">Unable to load milestones.</p>';

      return;
    }

    if (!data || data.length === 0) {
      container.innerHTML =
        '<p class="muted">Awards and exhibitions will appear here.</p>';
      return;
    }

    container.innerHTML = data.map((award) => {
      const details = award.description || "";

      return `
        <article class="award-item">
          <div class="award-main">
            <div class="award-year">${esc(award.year || "")}</div>

            <div class="award-copy">
              <p class="eyebrow">${esc(award.organization || "")}</p>
              <h3>${esc(award.title || "")}</h3>
              <p>${esc(award.recognition || "")}</p>
            </div>

            ${details ? `
              <button
                type="button"
                class="award-toggle"
                aria-expanded="false"
                aria-label="View milestone details"
              >
                <span>↓</span>
              </button>
            ` : ""}
          </div>

          ${details ? `
            <div class="award-details" hidden>
              <p>${esc(details)}</p>
            </div>
          ` : ""}
        </article>
      `;
    }).join("");
  }

  document.addEventListener("click", (event) => {
    const button = event.target.closest(".award-toggle");
    if (!button) return;

    const item = button.closest(".award-item");
    const details = item?.querySelector(".award-details");
    if (!details) return;

    const isOpen = !details.hidden;
    details.hidden = isOpen;

    button.setAttribute("aria-expanded", String(!isOpen));
    button.classList.toggle("active", !isOpen);

    const arrow = button.querySelector("span");
    if (arrow) arrow.textContent = isOpen ? "↓" : "↑";
  });

  // =========================================
  // ARTIST STORIES
  // =========================================

  async function loadStories() {
    const container = $("#storyGrid");
    if (!container || !db) return;

    container.innerHTML = '<p class="muted">Loading stories...</p>';

    const { data, error } = await db
      .from("stories")
      .select("*")
      .eq("published", true)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Stories loading error:", error.message);

      container.innerHTML =
        '<p class="muted">Unable to load artist stories.</p>';

      return;
    }

    if (!data || data.length === 0) {
      container.innerHTML = "";
      return;
    }

    container.innerHTML = data.map((story) => {
      const url = imageUrl(story.image_path);

      return `
        <article class="story-card ${url ? "" : "no-image"}">

          ${url ? `
            <a
              class="story-image-link"
              href="${esc(url)}"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="View ${esc(story.title || "Artist story")} image"
            >
              <img
                src="${esc(url)}"
                alt="${esc(story.title || "Artist story")}"
                loading="lazy"
              >
            </a>
          ` : ""}

          <div class="story-copy">
            <p class="eyebrow">${esc(story.date_label || "")}</p>
            <h3>${esc(story.title || "")}</h3>
            <p>${esc(story.body || "")}</p>
          </div>

        </article>
      `;
    }).join("");
  }

  // =========================================
  // CONTACT FORM
  // =========================================

  const contactForm = $("#contactForm");

  contactForm?.addEventListener("submit", async (event) => {
    event.preventDefault();

    const form = event.currentTarget;
    const button = form.querySelector('button[type="submit"]');
    const status = $("#contactStatus");

    if (!db) {
      if (status) {
        status.textContent =
          "The contact service is currently unavailable.";
      }
      return;
    }

    const formData = new FormData(form);

    const payload = {
      name: String(formData.get("name") || "").trim(),
      email: String(formData.get("email") || "").trim(),
      subject: String(formData.get("subject") || "").trim(),
      message: String(formData.get("message") || "").trim()
    };

    if (!payload.name || !payload.email || !payload.message) {
      if (status) {
        status.textContent = "Please complete the required fields.";
      }
      return;
    }

    const originalText = button?.innerHTML || "SEND MESSAGE";

    if (button) {
      button.disabled = true;
      button.textContent = "SENDING...";
    }

    if (status) status.textContent = "";

    try {
      const { error } = await db
        .from("inquiries")
        .insert(payload);

      if (error) throw error;

      form.reset();

      if (status) {
        status.textContent =
          "Thank you! Your message has been sent successfully.";
      }

    } catch (error) {
      console.error("Contact form error:", error);

      if (status) {
        status.textContent =
          "Sorry, your message could not be sent. Please try again later.";
      }

    } finally {
      if (button) {
        button.disabled = false;
        button.innerHTML = originalText;
      }
    }
  });

  // =========================================
  // MOBILE NAVIGATION
  // =========================================

  const menuToggle = $("#menuToggle");
  const mainNav = $("#mainNav");

  const currentPageButton = $("#currentPageButton");
  const currentPageLabel = $("#currentPageLabel");
  const siteHeader = $(".site-header");

  let desktopMenuPinned = false;

  const navPreviewContent = {
    home: {
      kicker: "WELCOME TO MORS ART",
      title: "There Is More to Art.",
      description: "An introduction to ideas, stories, and the human experience through art.",
      hint: "EXPLORE THE WEBSITE ↗"
    },
    journey: {
      kicker: "01 / THE JOURNEY",
      title: "Recognition & Milestones",
      description: "Discover the experiences, recognitions, and milestones that have shaped the artist's creative journey.",
      hint: "VIEW THE JOURNEY ↗"
    },
    works: {
      kicker: "02 / THE COLLECTION",
      title: "Selected Works",
      description: "Explore paintings and creative works where ideas, symbols, and stories become visible.",
      hint: "EXPLORE ARTWORKS ↗"
    },
    about: {
      kicker: "03 / THE ARTIST",
      title: "The Artist. The Thinker. The Maker.",
      description: "Learn about the artist's perspective, creative process, and the ideas behind MORS ART.",
      hint: "MEET THE ARTIST ↗"
    },
    commissions: {
      kicker: "04 / MADE TO ORDER",
      title: "A Work That Is Yours.",
      description: "Bring an idea, a memory, or a meaningful moment to life through a commissioned artwork.",
      hint: "DISCOVER COMMISSIONS ↗"
    },
    contact: {
      kicker: "05 / GET IN TOUCH",
      title: "Let's Start a Conversation.",
      description: "For commissions, collaborations, exhibitions, and general inquiries, let's connect.",
      hint: "GET IN TOUCH ↗"
    }
  };

  function showNavPreview(key) {
    const content = navPreviewContent[key];
    if (!content) return;

    const kicker = $("#navPreviewKicker");
    const title = $("#navPreviewTitle");
    const description = $("#navPreviewDescription");
    const hint = $("#navPreviewHint");

    if (kicker) kicker.textContent = content.kicker;
    if (title) title.textContent = content.title;
    if (description) description.textContent = content.description;
    if (hint) hint.textContent = content.hint;

  }

  let navPreviewTimer = null;
  mainNav?.querySelectorAll("a[data-preview]").forEach((link) => {
    const preview = () => {
      window.clearTimeout(navPreviewTimer);
      navPreviewTimer = window.setTimeout(() => {
        showNavPreview(link.dataset.preview);
      }, 180);
    };
    link.addEventListener("mouseenter", preview);
    link.addEventListener("focus", preview);
    link.addEventListener("mouseleave", () => window.clearTimeout(navPreviewTimer));
  });

  function setMenuOpen(open) {
    if (!mainNav) return;
    mainNav.classList.toggle("open", open);
    menuToggle?.setAttribute("aria-expanded", String(open));
    currentPageButton?.setAttribute("aria-expanded", String(open));
  }

  menuToggle?.addEventListener("click", () => {
    if (window.matchMedia("(min-width: 801px)").matches) {
      // First click pins the menu open; the next click closes it.
      desktopMenuPinned = !desktopMenuPinned;
      setMenuOpen(desktopMenuPinned);
      return;
    }

    setMenuOpen(!mainNav?.classList.contains("open"));
  });

  // Desktop hover opens temporarily. It closes on pointer exit unless clicked/pinned.
  menuToggle?.addEventListener("mouseenter", () => {
    if (window.matchMedia("(min-width: 801px)").matches && !desktopMenuPinned) {
      setMenuOpen(true);
    }
  });

  siteHeader?.addEventListener("mouseleave", () => {
    if (window.matchMedia("(min-width: 801px)").matches && !desktopMenuPinned) {
      setMenuOpen(false);
    }
  });

  currentPageButton?.addEventListener("click", () => {
    if (window.matchMedia("(min-width: 801px)").matches) {
      desktopMenuPinned = !desktopMenuPinned;
      setMenuOpen(desktopMenuPinned);
    } else {
      setMenuOpen(!mainNav?.classList.contains("open"));
    }
  });

  mainNav?.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", (event) => {
      const href = link.getAttribute("href");
      if (!href || !href.startsWith("#")) {
        desktopMenuPinned = false;
        setMenuOpen(false);
        return;
      }

      const target = document.querySelector(href);
      if (!target) {
        desktopMenuPinned = false;
        setMenuOpen(false);
        return;
      }

      event.preventDefault();
      desktopMenuPinned = false;
      setMenuOpen(false);

      // Smoothly bring the selected section into view, below the sticky header.
      const headerHeight = siteHeader?.offsetHeight || 0;
      const targetTop = target.getBoundingClientRect().top + window.scrollY - headerHeight;
      window.history.pushState(null, "", href);
      window.scrollTo({ top: Math.max(0, targetTop), behavior: "smooth" });
    });
  });

  document.addEventListener("click", (event) => {
    if (!siteHeader?.contains(event.target) && !currentPageButton?.contains(event.target)) {
      desktopMenuPinned = false;
      setMenuOpen(false);
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") { desktopMenuPinned = false; setMenuOpen(false); }
  });

  // Keep the small page chip and menu highlight synced with the section in view.
  const pageSections = ["home", "journey", "works", "about", "commissions", "contact"]
    .map((id) => document.getElementById(id))
    .filter(Boolean);

  const pageNames = {
    home: "HOME",
    journey: "JOURNEY",
    works: "ARTWORKS",
    about: "ABOUT",
    commissions: "COMMISSIONS",
    contact: "CONTACT"
  };

  let currentPageId = null;
  let pageScrollDirection = "down";

  function updateCurrentPage(id) {
    const name = pageNames[id] || "HOME";

    if (currentPageLabel && currentPageId !== id) {
      currentPageLabel.classList.remove("pan-up", "pan-down");
      void currentPageLabel.offsetWidth;
      currentPageLabel.textContent = name;
      currentPageLabel.classList.add(
        pageScrollDirection === "up" ? "pan-up" : "pan-down"
      );
    }

    currentPageId = id;
    currentPageButton?.setAttribute("aria-label", `Current section: ${name}. Open section menu`);

    mainNav?.querySelectorAll("a").forEach((link) => {
      const active = link.getAttribute("href") === `#${id}`;
      link.classList.toggle("is-current", active);
      if (active) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    });
  }

  // Any actual page scroll closes an opened hamburger menu on desktop and mobile.
  window.addEventListener("scroll", () => {
    const currentY = window.scrollY;
    if (currentY !== window.__morsLastScrollY) {
      pageScrollDirection = currentY < (window.__morsLastScrollY ?? currentY)
        ? "up"
        : "down";
      window.__morsLastScrollY = currentY;
    }

    if (mainNav?.classList.contains("open")) {
      desktopMenuPinned = false;
      setMenuOpen(false);
    }
  }, { passive: true });

  if ("IntersectionObserver" in window && pageSections.length) {
    const pageObserver = new IntersectionObserver((entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (visible) updateCurrentPage(visible.target.id);
    }, { rootMargin: "-25% 0px -55% 0px", threshold: [0, .15, .35, .6] });

    pageSections.forEach((section) => pageObserver.observe(section));
  } else {
    updateCurrentPage("home");
  }

  // =========================================
  // FOOTER YEAR
  // =========================================

  
  // =========================================
  // DARK / LIGHT MODE TOGGLE
  // =========================================

  const themeToggle = $("#themeToggle");

  function applyTheme(theme) {
    const selectedTheme = theme === "dark" ? "dark" : "light";

    document.body.setAttribute("data-theme", selectedTheme);

    if (themeToggle) {
      const nextTheme =
        selectedTheme === "dark" ? "light" : "dark";

      themeToggle.setAttribute(
        "aria-label",
        `Switch to ${nextTheme} mode`
      );

      themeToggle.setAttribute(
        "title",
        `Switch to ${nextTheme} mode`
      );
    }

    try {
      localStorage.setItem("mors-art-theme", selectedTheme);
    } catch (error) {
      console.warn("Theme preference could not be saved.");
    }
  }

  // Restore the previously selected theme.
  let savedTheme = "light";

  try {
    savedTheme = localStorage.getItem("mors-art-theme") || "light";
  } catch (error) {
    savedTheme = "light";
  }

  applyTheme(savedTheme);

  // One-time orange firefly-butterfly fireworks when switching into dark mode.
  function launchThemeButterflies() {
    if (!themeToggle) return;

    const toggleImage = themeToggle.querySelector("img");
    const imageSrc = toggleImage?.currentSrc || toggleImage?.src;
    if (!imageSrc) return;

    let layer = document.querySelector(".theme-butterfly-burst");
    if (!layer) {
      layer = document.createElement("div");
      layer.className = "theme-butterfly-burst";
      layer.setAttribute("aria-hidden", "true");
      Object.assign(layer.style, {
        position: "fixed",
        inset: "0",
        zIndex: "99999",
        overflow: "hidden",
        pointerEvents: "none"
      });
      document.body.appendChild(layer);
    }

    layer.replaceChildren();

    const styleId = "theme-butterfly-burst-style";
    if (!document.getElementById(styleId)) {
      const style = document.createElement("style");
      style.id = styleId;
      style.textContent = `
        @keyframes morsButterflyBurstFly {
          0% {
            opacity: 0;
            transform: translate3d(0, 0, 0) scale(.25) rotate(var(--start-rotate));
          }
          7% { opacity: 1; }
          24% {
            transform: translate3d(var(--fly-x1), var(--fly-y1), 0)
              scale(1.12) rotate(calc(var(--start-rotate) + 28deg));
          }
          48% {
            transform: translate3d(var(--fly-x2), var(--fly-y2), 0)
              scale(.96) rotate(calc(var(--start-rotate) - 18deg));
          }
          70% {
            transform: translate3d(var(--fly-x3), var(--fly-y3), 0)
              scale(1.08) rotate(calc(var(--start-rotate) + 38deg));
            opacity: 1;
          }
          86% {
            transform: translate3d(var(--fly-x4), var(--fly-y4), 0)
              scale(.92) rotate(calc(var(--start-rotate) + 12deg));
            opacity: .9;
          }
          100% {
            transform: translate3d(var(--fly-x5), var(--fly-y5), 0)
              scale(.72) rotate(calc(var(--start-rotate) + 55deg));
            opacity: 0;
          }
        }
        @keyframes morsFireflyGlow {
          0%, 18%, 38%, 62%, 82%, 100% { opacity: .72; }
          10%, 30%, 52%, 72%, 92% { opacity: 1; }
        }
        .theme-butterfly-burst .butterfly-flight {
          position: absolute;
          left: var(--start-x);
          top: var(--start-y);
          width: var(--butterfly-size);
          height: var(--butterfly-size);
          opacity: 0;
          animation: morsButterflyBurstFly 10s cubic-bezier(.18,.58,.24,1) var(--fly-delay) both;
          will-change: transform, opacity;
        }
        .theme-butterfly-burst img {
          display: block;
          width: 100%;
          height: 100%;
          object-fit: contain;
          /* Apply the orange tint once; animate opacity rather than recalculating filters. */
          filter: brightness(0) saturate(100%) invert(72%) sepia(87%) saturate(1500%) hue-rotate(350deg) brightness(105%) contrast(105%)
            drop-shadow(0 0 8px rgba(255,164,55,.72));
          animation: morsFireflyGlow 5s ease-in-out 0s 2 both;
        }
        @media (prefers-reduced-motion: reduce) {
          .theme-butterfly-burst { display: none !important; }
        }
      `;
      document.head.appendChild(style);
    }

    const screenW = window.innerWidth;
    const screenH = window.innerHeight;

    // Ten random fireworks; exactly five butterflies scatter from each point.
    const burstPoints = Array.from({ length: 10 }, () => ({
      x: screenW * (.08 + Math.random() * .84),
      y: screenH * (.10 + Math.random() * .80)
    }));

    for (let i = 0; i < 50; i++) {
      const point = burstPoints[Math.floor(i / 5)];
      const butterflyFlight = document.createElement("span");
      const butterfly = document.createElement("img");
      butterflyFlight.className = "butterfly-flight";
      butterfly.src = imageSrc;
      butterfly.alt = "";

      const angle = Math.random() * Math.PI * 2;
      const distance = 150 + Math.random() * 300;
      const driftAngle = angle + (Math.random() - .5) * 1.15;
      const driftDistance = 70 + Math.random() * 170;
      const jitter = 18;
      const px = (value) => value.toFixed(0) + "px";

      butterflyFlight.style.setProperty("--start-x", px(point.x + (Math.random() - .5) * jitter));
      butterflyFlight.style.setProperty("--start-y", px(point.y + (Math.random() - .5) * jitter));
      butterflyFlight.style.setProperty("--fly-x1", px(Math.cos(angle) * distance * .42));
      butterflyFlight.style.setProperty("--fly-y1", px(Math.sin(angle) * distance * .42));
      butterflyFlight.style.setProperty("--fly-x2", px(Math.cos(angle + .35) * distance * .72));
      butterflyFlight.style.setProperty("--fly-y2", px(Math.sin(angle + .35) * distance * .72));
      butterflyFlight.style.setProperty("--fly-x3", px(Math.cos(driftAngle) * (distance + driftDistance * .45)));
      butterflyFlight.style.setProperty("--fly-y3", px(Math.sin(driftAngle) * (distance + driftDistance * .45)));
      butterflyFlight.style.setProperty("--fly-x4", px(Math.cos(driftAngle + .22) * (distance + driftDistance * .8)));
      butterflyFlight.style.setProperty("--fly-y4", px(Math.sin(driftAngle + .22) * (distance + driftDistance * .8)));
      butterflyFlight.style.setProperty("--fly-x5", px(Math.cos(driftAngle + .42) * (distance + driftDistance)));
      butterflyFlight.style.setProperty("--fly-y5", px(Math.sin(driftAngle + .42) * (distance + driftDistance)));
      butterflyFlight.style.setProperty("--start-rotate", (Math.random() * 90 - 45).toFixed(0) + "deg");
      butterflyFlight.style.setProperty("--butterfly-size", (21 + Math.random() * 27).toFixed(0) + "px");
      butterflyFlight.style.setProperty("--fly-delay", (Math.random() * .22).toFixed(2) + "s");

      butterflyFlight.appendChild(butterfly);
      layer.appendChild(butterflyFlight);
    }

    // Ten seconds of flight and two complete five-second firefly glow cycles.
    window.setTimeout(() => layer?.remove(), 7500);
  }

  // Toggle between dark and light.
  themeToggle?.addEventListener("click", () => {
    const currentTheme =
      document.body.getAttribute("data-theme") || "light";
    const nextTheme = currentTheme === "dark" ? "light" : "dark";

    applyTheme(nextTheme);

    if (nextTheme === "dark") {
      launchThemeButterflies();
    }
  });


  const year = $("#year");
  if (year) year.textContent = new Date().getFullYear();

  // =========================================
  // INITIALIZE WEBSITE
  // =========================================

  async function initializeWebsite() {
    installArtworkStatusStyles();

    if (!db) {
      console.error("MORS ART: Supabase is not configured.");

      const grid = $("#artGrid");

      if (grid) {
        grid.innerHTML =
          '<p class="muted">Artwork collection is temporarily unavailable.</p>';
      }

      return;
    }

    await Promise.all([
      loadProfile(),
      loadArtworks(),
      loadAwards(),
      loadStories()
    ]);

    loadHeroArtworks();
  }

  // Art Book image description: keep mouse-wheel scrolling gentle without showing a scrollbar.
  document.addEventListener("wheel", (event) => {
    const caption = event.target.closest(".book-image-caption");
    if (!caption || caption.scrollHeight <= caption.clientHeight) return;
    event.preventDefault();
    caption.scrollTop += event.deltaY * 0.35;
  }, { passive: false });

  initializeWebsite();

})();
