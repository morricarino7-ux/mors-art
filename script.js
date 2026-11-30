
(() => {
  const cfg = window.MORS_CONFIG || {};

  const ready =
    cfg.SUPABASE_URL?.startsWith("https://") &&
    cfg.SUPABASE_ANON_KEY &&
    !cfg.SUPABASE_ANON_KEY.includes("YOUR_");

  // Reuse the existing client if available.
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

    // Prevent duplicate overlays.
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

      // Prepare the next artwork for the glitch transition.
      flash.style.setProperty(
        "--glitch-image",
        `url("${next.url.replace(/["\\]/g, "")}")`
      );

      // Start glitch effect.
      flash.classList.add("is-changing");

      setTimeout(() => {
        // Show the next artwork after the transition.
        currentIndex = nextIndex;
        showArtwork(currentIndex);

        // End glitch effect.
        flash.classList.remove("is-changing");

        // Display artwork for 2 seconds before the next transition.
        setTimeout(nextArtwork, DISPLAY_TIME);

      }, GLITCH_TIME);
    }

    // Show the first artwork immediately.
    showArtwork(currentIndex);

    // Start slideshow after 2 seconds.
    setTimeout(nextArtwork, DISPLAY_TIME);
  }

  function emptyMessage(el, msg) {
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

  // Artwork category filters.
  document.querySelectorAll(".filter").forEach(b => {
    b.addEventListener("click", () => {
      document.querySelectorAll(".filter").forEach(x =>
        x.classList.remove("active")
      );

      b.classList.add("active");
      loadArtworks(b.dataset.filter);
    });
  });

  // Contact form.
  $("#contactForm").addEventListener("submit", async e => {
    e.preventDefault();

    const status = $("#contactStatus");
    status.textContent = "";

    if (!db) {
      status.textContent =
        "The contact form is not connected yet. Please try again later.";
      return;
    }

    const f = new FormData(e.currentTarget);

    const payload = {
      name: f.get("name").trim(),
      email: f.get("email").trim(),
      subject: f.get("subject").trim(),
      message: f.get("message").trim()
    };

    const { error } = await db
      .from("inquiries")
      .insert(payload);

    if (error) {
      console.error("CONTACT FORM ERROR:", error);

      status.textContent =
        "Sorry, your message could not be sent. Please try again later.";

      return;
    }

    e.currentTarget.reset();
    status.textContent = "Thank you. Your message has been sent.";
  });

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
