
(() => {
  const cfg = window.MORS_CONFIG || {};

  const ready =
    typeof cfg.SUPABASE_URL === "string" &&
    cfg.SUPABASE_URL.startsWith("https://") &&
    typeof cfg.SUPABASE_ANON_KEY === "string" &&
    cfg.SUPABASE_ANON_KEY.length > 0 &&
    !cfg.SUPABASE_ANON_KEY.includes("YOUR_");

  // =========================================
  // SUPABASE INITIALIZATION
  // =========================================

  let db = null;

  if (ready && window.supabase?.createClient) {
    try {
      window.MORS_DB = window.supabase.createClient(
        cfg.SUPABASE_URL,
        cfg.SUPABASE_ANON_KEY,
        {
          global: {
            headers: {
              apikey: cfg.SUPABASE_ANON_KEY
            }
          }
        }
      );

      db = window.MORS_DB;
      console.log("[MORS ART] Supabase connected.");

    } catch (error) {
      console.error("[MORS ART] Supabase initialization error:", error);
    }

  } else {
    console.error("[MORS ART] Supabase configuration or library is missing.");
    console.log("Config loaded:", !!window.MORS_CONFIG);
    console.log("Supabase library:", typeof window.supabase);
  }

  const $ = s => document.querySelector(s);

  $("#year").textContent = new Date().getFullYear();

  $("#menuToggle").addEventListener("click", () => {
    $("#mainNav").classList.toggle("open");
  });

  document.querySelectorAll("#mainNav a").forEach(a => {
    a.addEventListener("click", () => {
      $("#mainNav").classList.remove("open");
    });
  });

  function esc(v = "") {
    return String(v).replace(/[&<>"']/g, c => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[c]));
  }

  // Convert Supabase storage path into a public image URL.
  function imageUrl(path) {
    if (!path || !db) return "";
    if (path.startsWith("http")) return path;

    const { data } = db.storage
      .from("portfolio-images")
      .getPublicUrl(path);

    return data?.publicUrl || "";
  }

  // =========================================
  // MORS ART — AUTOMATIC HERO ARTWORK SLIDESHOW
  // 2 seconds display + 0.4 seconds glitch
  // =========================================

  async function loadHeroFlash() {
    if (!db) return;

    const { data, error } = await db
      .from("artworks")
      .select("image_path, title")
      .eq("published", true)
      .not("image_path", "is", null)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("HERO ARTWORK ERROR:", error);
      return;
    }

    const artworks = (data || [])
      .map(artwork => ({
        url: imageUrl(artwork.image_path),
        title: artwork.title || ""
      }))
      .filter(artwork => artwork.url);

    if (!artworks.length) return;

    const heroInner = document.querySelector(".hero-art-inner");

    if (!heroInner) return;

    const existing = heroInner.querySelector(".hero-art-glitch");
    if (existing) existing.remove();

    const flash = document.createElement("div");
    flash.className = "hero-art-glitch";
    flash.setAttribute("aria-hidden", "true");

    const img = document.createElement("img");
    img.alt = "";
    img.draggable = false;

    const scanlines = document.createElement("div");
    scanlines.className = "hero-art-glitch-scanlines";

    flash.appendChild(img);
    flash.appendChild(scanlines);
    heroInner.appendChild(flash);

    // Preload artwork images.
    artworks.forEach(artwork => {
      const preload = new Image();
      preload.src = artwork.url;
    });

    let currentIndex = 0;

    const DISPLAY_TIME = 2000;
    const GLITCH_TIME = 400;

    function showArtwork(index) {
      const artwork = artworks[index];

      img.src = artwork.url;

      flash.style.setProperty(
        "--glitch-image",
        `url("${artwork.url.replace(/["\\]/g, "")}")`
      );
    }

    function nextArtwork() {
      const nextIndex = (currentIndex + 1) % artworks.length;
      const next = artworks[nextIndex];

      flash.style.setProperty(
        "--glitch-image",
        `url("${next.url.replace(/["\\]/g, "")}")`
      );

      flash.classList.add("is-changing");

      setTimeout(() => {
        currentIndex = nextIndex;
        showArtwork(currentIndex);

        flash.classList.remove("is-changing");

        setTimeout(nextArtwork, DISPLAY_TIME);
      }, GLITCH_TIME);
    }

    showArtwork(currentIndex);
    setTimeout(nextArtwork, DISPLAY_TIME);
  }

  function emptyMessage(el, msg) {
    if (!el) return;
    el.innerHTML = `<p class="muted">${esc(msg)}</p>`;
  }

  // Open image in a separate browser tab.
  function clickableImage(path, alt, className = "") {
    const url = imageUrl(path);

    if (!url) return "";

    return `
      <a
        href="${esc(url)}"
        target="_blank"
        rel="noopener noreferrer"
        class="${className}"
        title="Open full-size image"
      >
        <img
          src="${esc(url)}"
          alt="${esc(alt)}"
          loading="lazy"
          onerror="this.style.display='none';this.parentElement.classList.add('image-error')"
        >
      </a>
    `;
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
      console.error("PROFILE ERROR:", error);
      return;
    }

    if (data) {
      $("#heroIntro").textContent =
        data.hero_intro || $("#heroIntro").textContent;

      $("#artistBio").textContent =
        data.bio || $("#artistBio").textContent;

      $("#artistName").textContent =
        data.artist_name || "MORS ART.";
    }
  }

  // =========================================
  // ARTWORK GALLERY
  // =========================================

  async function loadArtworks(filter = "all") {
    if (!db) {
      return emptyMessage(
        $("#artGrid"),
        "Connect Supabase to display your published artworks."
      );
    }

    const { data, error } = await db
      .from("artworks")
      .select("*")
      .eq("published", true)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("PUBLIC ARTWORK LOAD ERROR:", error);

      return emptyMessage(
        $("#artGrid"),
        "Unable to load artworks. Please try again later."
      );
    }

    const items = (data || []).filter(x =>
      filter === "all" ||
      (x.category || "other").toLowerCase() === filter
    );

    if (!items.length) {
      return emptyMessage(
        $("#artGrid"),
        "New works will be added here soon."
      );
    }

    $("#artGrid").innerHTML = items.map(x => `
      <article class="art-card">
        <div class="art-image">
          ${
            x.image_path
              ? clickableImage(x.image_path, x.image_alt || x.title)
              : `<div class="image-placeholder">M.</div>`
          }
        </div>

        <div class="art-meta">
          <div>
            <h3>${esc(x.title)}</h3>
            <p>${esc([
              x.medium,
              x.dimensions,
              x.year
            ].filter(Boolean).join(" · "))}</p>
          </div>
          <span>↗</span>
        </div>

        ${
          x.description
            ? `<p class="art-description">${esc(x.description)}</p>`
            : ""
        }
      </article>
    `).join("");
  }

  // =========================================
  // AWARDS
  // =========================================

  async function loadAwards() {
    if (!db) {
      return emptyMessage(
        $("#awardList"),
        "Awards and exhibitions will appear here."
      );
    }

    const { data, error } = await db
      .from("awards")
      .select("*")
      .eq("published", true)
      .order("year", { ascending: false });

    if (error || !data?.length) {
      return emptyMessage(
        $("#awardList"),
        "Awards and exhibitions will appear here."
      );
    }

    $("#awardList").innerHTML = data.map(x => `
      <article class="award-row">
        <span class="award-year">${esc(x.year || "")}</span>
        <div>
          <h3>${esc(x.title)}</h3>
          <p>${esc([
            x.organization,
            x.recognition
          ].filter(Boolean).join(" · "))}</p>
          ${
            x.description
              ? `<p class="award-description">${esc(x.description)}</p>`
              : ""
          }
        </div>
        <span>↗</span>
      </article>
    `).join("");
  }

  // =========================================
  // STORIES
  // =========================================

  async function loadStories() {
    if (!db) return;

    const { data, error } = await db
      .from("stories")
      .select("*")
      .eq("published", true)
      .order("created_at", { ascending: false })
      .limit(3);

    if (error) {
      console.error("PUBLIC STORIES LOAD ERROR:", error);
      return;
    }

    if (!data?.length) return;

    $("#storyGrid").innerHTML = data.map(x => `
      <article class="story-card">
        ${
          x.image_path
            ? clickableImage(x.image_path, x.title, "story-image-link")
            : ""
        }
        <p class="eyebrow">${esc(x.date_label || "FROM THE JOURNAL")}</p>
        <h3>${esc(x.title)}</h3>
        <p>${esc(x.body || "")}</p>
      </article>
    `).join("");
  }

  // =========================================
  // ARTWORK CATEGORY FILTERS
  // =========================================

  document.querySelectorAll(".filter").forEach(b => {
    b.addEventListener("click", () => {
      document.querySelectorAll(".filter").forEach(x =>
        x.classList.remove("active")
      );

      b.classList.add("active");
      loadArtworks(b.dataset.filter);
    });
  });

  // =========================================
  // CONTACT FORM — FIXED
  // =========================================

  const contactForm = $("#contactForm");

  if (contactForm) {
    contactForm.addEventListener("submit", async e => {
      e.preventDefault();

      // Save the form reference BEFORE awaiting anything.
      const form = e.currentTarget;
      const status = $("#contactStatus");
      const submitButton = form.querySelector('button[type="submit"]');

      status.textContent = "";

      if (!db) {
        status.textContent =
          "The contact form is not connected yet. Please try again later.";

        console.error("[MORS ART] Contact form has no Supabase client.");
        return;
      }

      const f = new FormData(form);

      const payload = {
        name: String(f.get("name") || "").trim(),
        email: String(f.get("email") || "").trim(),
        subject: String(f.get("subject") || "").trim(),
        message: String(f.get("message") || "").trim()
      };

      if (submitButton) {
        submitButton.disabled = true;
        submitButton.textContent = "SENDING...";
      }

      try {
        const { error } = await db
          .from("inquiries")
          .insert(payload);

        if (error) {
          console.error("CONTACT FORM ERROR:", error);

          status.textContent =
            "Sorry, your message could not be sent. Please try again later.";

          return;
        }

        // Reset the saved form reference, not e.currentTarget.
        form.reset();

        status.textContent = "Thank you. Your message has been sent.";

        console.log("[MORS ART] Contact message submitted successfully.");

      } catch (error) {
        console.error("CONTACT FORM UNEXPECTED ERROR:", error);

        status.textContent =
          "Sorry, your message could not be sent. Please try again later.";

      } finally {
        if (submitButton) {
          submitButton.disabled = false;
          submitButton.innerHTML = 'SEND MESSAGE <span>↗</span>';
        }
      }
    });
  }

  // =========================================
  // INITIAL PAGE LOAD
  // =========================================

  if (!db) {
    $("#artGrid").innerHTML = `
      <div class="setup-note">
        <strong>Website preview mode</strong><br>
        Complete the Supabase setup and update config.js to activate live content, admin editing, and messages.
      </div>
    `;
  } else {
    loadProfile();
    loadArtworks();
    loadAwards();
    loadStories();
    loadHeroFlash();
  }

})();
