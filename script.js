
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

    return db.storage
      .from(BUCKET)
      .getPublicUrl(path).data.publicUrl;
  }

  function safeUrl(value) {
    if (!value) return "";

    try {
      const url = new URL(value);

      if (!["https:", "http:"].includes(url.protocol)) {
        return "";
      }

      return url.href;
    } catch {
      return "";
    }
  }

  function formatDate(value) {
    if (!value) return "";

    return new Date(value).toLocaleDateString("en-PH", {
      year: "numeric",
      month: "long",
      day: "numeric"
    });
  }

  function setText(selector, value) {
    const element = $(selector);

    if (element && value) {
      element.textContent = value;
    }
  }

  // =========================================
  // PROFILE
  // =========================================

  async function loadProfile() {
    if (!db) return;

    const { data, error } = await db
      .from("site_profile")
      .select("*")
      .limit(1)
      .maybeSingle();

    if (error) {
      console.error("Profile loading error:", error.message);
      return;
    }

    if (!data) return;

    setText("#artistName", data.artist_name);
    setText("#artistBio", data.bio);
    setText("#heroIntro", data.hero_intro);
  }

  
  // =========================================
  // HERO ARTWORK SLIDESHOW + GLITCH
  // =========================================

  let heroArtworkList = [];
  let heroArtworkIndex = 0;
  let heroTimer = null;
  let heroGlitchLayer = null;
  let heroGlitchImage = null;

  function setupHeroGlitch() {
    const inner = $(".hero-art-inner");

    if (!inner) return null;

    if (heroGlitchLayer && heroGlitchLayer.isConnected) {
      return heroGlitchLayer;
    }

    heroGlitchLayer = document.createElement("div");
    heroGlitchLayer.className = "hero-art-glitch";

    heroGlitchImage = document.createElement("img");
    heroGlitchImage.alt = "MORS ART featured artwork";
    heroGlitchImage.draggable = false;

    const scanlines = document.createElement("div");
    scanlines.className = "hero-art-glitch-scanlines";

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

    const url = imageUrl(artwork.image_path);

    if (!url) return;

    const layer = setupHeroGlitch();

    if (!layer || !heroGlitchImage) return;

    heroGlitchImage.src = url;

    layer.style.setProperty(
      "--glitch-image",
      `url("${url}")`
    );

    hero.setAttribute(
      "aria-label",
      `Artwork preview: ${artwork.title || "MORS ART"}`
    );

    const caption = inner.querySelector(".hero-art-caption");

    if (caption) {
      caption.textContent = artwork.title || "MORS ART";
    }
  }

  function startHeroSlideshow() {
    const inner = $(".hero-art-inner");

    if (!inner || !heroArtworkList.length) return;

    if (heroTimer) {
      clearInterval(heroTimer);
      heroTimer = null;
    }

    heroArtworkIndex = 0;

    showHeroArtwork(heroArtworkIndex);

    if (heroArtworkList.length < 2) return;

    heroTimer = setInterval(() => {
      const layer = setupHeroGlitch();

      if (!layer) return;

      layer.classList.remove("is-changing");

      // Restart animation
      void layer.offsetWidth;

      layer.classList.add("is-changing");

      // Change artwork during the glitch effect
      setTimeout(() => {
        heroArtworkIndex =
          (heroArtworkIndex + 1) % heroArtworkList.length;

        showHeroArtwork(heroArtworkIndex);
      }, 200);

      // End glitch animation
      setTimeout(() => {
        layer.classList.remove("is-changing");
      }, 450);

    }, 2400);
  }

  async function loadHeroArtworks() {
    if (!db) return;

    const { data, error } = await db
      .from("artworks")
      .select("id,title,image_path")
      .eq("published", true)
      .not("image_path", "is", null)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Hero slideshow error:", error.message);
      return;
    }

    heroArtworkList = data || [];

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
        <h4>DETAILS & CLOSE-UPS</h4>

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
                  alt="${esc(photo.image_alt || artwork.title + " detail " + (index + 1))}"
                  loading="lazy"
                >
                <span>VIEW CLOSE-UP ↗</span>
              </a>
            `;
          }).join("")}
        </div>
      </div>
    `;
  }

  // =========================================
  // ARTWORK SOCIAL LINKS
  // =========================================

  function renderArtworkSocialLinks(artwork) {
    const links = [];

    if (artwork.show_youtube !== false && artwork.youtube_url) {
      const url = safeUrl(artwork.youtube_url);

      if (url) {
        links.push(`
          <a href="${esc(url)}" target="_blank" rel="noopener noreferrer">
            YOUTUBE ↗
          </a>
        `);
      }
    }

    if (artwork.show_facebook !== false && artwork.facebook_url) {
      const url = safeUrl(artwork.facebook_url);

      if (url) {
        links.push(`
          <a href="${esc(url)}" target="_blank" rel="noopener noreferrer">
            FACEBOOK ↗
          </a>
        `);
      }
    }

    if (artwork.show_instagram !== false && artwork.instagram_url) {
      const url = safeUrl(artwork.instagram_url);

      if (url) {
        links.push(`
          <a href="${esc(url)}" target="_blank" rel="noopener noreferrer">
            INSTAGRAM ↗
          </a>
        `);
      }
    }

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
      information.push(`
        <div class="artwork-info-item">
          <span>STATUS</span>
          <strong>${esc(artwork.artwork_status)}</strong>
        </div>
      `);
    }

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

    const image = url
      ? `
        <div class="art-image">
          <a
            href="${esc(url)}"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="View ${esc(artwork.title)} full image"
          >
            <img
              src="${esc(url)}"
              alt="${esc(artwork.image_alt || artwork.title)}"
              loading="lazy"
            >
          </a>
        </div>
      `
      : "";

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
      <article class="art-card" data-category="${esc(
        (artwork.category || "other").toLowerCase()
      )}">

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

  function renderArtworkGrid(filter = "all") {
    const grid = $("#artGrid");

    if (!grid) return;

    const filtered = allArtworks.filter((artwork) => {
      if (filter === "all") return true;

      return (artwork.category || "other").toLowerCase() === filter;
    });

    if (!filtered.length) {
      grid.innerHTML = '<p class="muted">No artworks found in this category.</p>';
      return;
    }

    grid.innerHTML = filtered.map(renderArtwork).join("");
  }

  // =========================================
  // ARTWORK FILTERS
  // =========================================

  document.querySelectorAll("#workFilters [data-filter]").forEach((button) => {
    button.addEventListener("click", () => {
      const filter = button.dataset.filter;

      document.querySelectorAll("#workFilters [data-filter]").forEach((item) => {
        item.classList.toggle("active", item === button);
      });

      renderArtworkGrid(filter);
    });
  });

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

    if (arrow) {
      arrow.textContent = isOpen ? "↓" : "↑";
    }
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
            <div class="award-year">
              ${esc(award.year || "")}
            </div>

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

    if (arrow) {
      arrow.textContent = isOpen ? "↓" : "↑";
    }
  });

 
  // =========================================
  // ARTIST STORIES
  // =========================================

  async function loadStories() {
    const container = $("#storyGrid");

    if (!container || !db) return;

    container.innerHTML =
      '<p class="muted">Loading stories...</p>';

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
            <div class="story-image-link">
              <img
                src="${esc(url)}"
                alt="${esc(story.title || "Artist story")}"
                loading="lazy"
              >
            </div>
          ` : ""}

          <div class="story-content">

            <p class="eyebrow">
              ${esc(story.date_label || "")}
            </p>

            <h3>${esc(story.title || "")}</h3>

            <div class="story-body">
              <p>${esc(story.body || "")}</p>
            </div>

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
        status.textContent = "The contact service is currently unavailable.";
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

    if (status) {
      status.textContent = "";
    }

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

  menuToggle?.addEventListener("click", () => {
    const isOpen = mainNav?.classList.toggle("open");

    menuToggle.setAttribute("aria-expanded", String(Boolean(isOpen)));
  });

  mainNav?.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      mainNav.classList.remove("open");
      menuToggle?.setAttribute("aria-expanded", "false");
    });
  });

  // =========================================
  // FOOTER YEAR
  // =========================================

  const year = $("#year");

  if (year) {
    year.textContent = new Date().getFullYear();
  }

  // =========================================
  // INITIALIZE WEBSITE
  // =========================================

  async function initializeWebsite() {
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
      loadStories(),
      loadHeroArtworks()
    ]);
  }

  initializeWebsite();

})();
