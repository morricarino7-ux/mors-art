
(() => {
  const cfg = window.MORS_CONFIG || {};

  const ready =
    typeof cfg.SUPABASE_URL === "string" &&
    cfg.SUPABASE_URL.startsWith("https://") &&
    typeof cfg.SUPABASE_ANON_KEY === "string" &&
    cfg.SUPABASE_ANON_KEY.length > 0 &&
    !cfg.SUPABASE_ANON_KEY.includes("YOUR_");

  // SUPABASE INITIALIZATION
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
  }

  const $ = s => document.querySelector(s);

  if ($("#year")) {
    $("#year").textContent = new Date().getFullYear();
  }

  if ($("#menuToggle")) {
    $("#menuToggle").addEventListener("click", () => {
      $("#mainNav")?.classList.toggle("open");
    });
  }

  document.querySelectorAll("#mainNav a").forEach(a => {
    a.addEventListener("click", () => {
      $("#mainNav")?.classList.remove("open");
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

  function formatDescription(value = "") {
    return esc(value)
      .replace(/\r\n/g, "\n")
      .replace(/\r/g, "\n")
      .replace(/&lt;br\s*\/?&gt;/gi, "\n")
      .replace(/\n{2,}/g, "</p><p>")
      .replace(/\n/g, "<br>");
  }

  function imageUrl(path) {
    if (!path || !db) return "";
    if (path.startsWith("http")) return path;

    const { data } = db.storage
      .from("portfolio-images")
      .getPublicUrl(path);

    return data?.publicUrl || "";
  }

  // HERO ARTWORK SLIDESHOW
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

  // PROFILE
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
      if ($("#heroIntro")) {
        $("#heroIntro").textContent =
          data.hero_intro || $("#heroIntro").textContent;
      }

      if ($("#artistBio")) {
        $("#artistBio").textContent =
          data.bio || $("#artistBio").textContent;
      }

      if ($("#artistName")) {
        $("#artistName").textContent =
          data.artist_name || "MORS ART.";
      }
    }
  }

  
  // ARTWORK GALLERY — EXPANDABLE DESCRIPTIONS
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

    const artGrid = $("#artGrid");
    if (!artGrid) return;

    artGrid.innerHTML = items.map((x, index) => `
      <article class="art-card">

        <div class="art-image">
          ${
            x.image_path
              ? clickableImage(
                  x.image_path,
                  x.image_alt || x.title
                )
              : `<div class="image-placeholder">M.</div>`
          }
        </div>

        ${
          x.image_alt?.trim()
            ? `<div class="art-image-alt">${esc(x.image_alt)}</div>`
            : ""
        }

        <div class="art-meta">

          <div class="art-meta-content">
            <h3>${esc(x.title)}</h3>

            <p>${esc([
              x.medium,
              x.dimensions,
              x.year
            ].filter(Boolean).join(" · "))}</p>
          </div>

          <button
            type="button"
            class="art-toggle"
            aria-expanded="false"
            aria-controls="art-description-${index}"
            aria-label="View artwork details: ${esc(x.title)}"
          >
            <span class="art-arrow">↗</span>
          </button>

        </div>

        <div
          class="art-description"
          id="art-description-${index}"
          hidden
        >
          ${
            x.description?.trim()
              ? `<p>${formatDescription(x.description)}</p>`
              : `<p class="muted">No additional description available.</p>`
          }
        </div>

      </article>
    `).join("");

    // INDIVIDUAL ARTWORK TOGGLES
    artGrid.querySelectorAll(".art-toggle").forEach(button => {
      button.addEventListener("click", () => {
        const id = button.getAttribute("aria-controls");
        const description = document.getElementById(id);

        if (!description) return;

        const isOpening = description.hidden;

        description.hidden = !isOpening;

        button.setAttribute(
          "aria-expanded",
          String(isOpening)
        );

        button.classList.toggle(
          "is-open",
          isOpening
        );
      });
    });

    console.log(
      "[MORS ART] Loaded artworks:",
      items.length,
      "| Descriptions:",
      items.filter(x => x.description?.trim()).length
    );
  }

 

  // AWARDS — EXPANDABLE MILESTONE DETAILS
  async function loadAwards() {
    const awardList = $("#awardList");

    if (!awardList) return;

    if (!db) {
      return emptyMessage(
        awardList,
        "Awards and exhibitions will appear here."
      );
    }

    const { data, error } = await db
      .from("awards")
      .select("*")
      .eq("published", true)
      .order("year", { ascending: false });

    if (error) {
      console.error("[MORS ART] AWARDS LOAD ERROR:", error);

      return emptyMessage(
        awardList,
        "Unable to load awards. Please try again later."
      );
    }

    if (!data?.length) {
      return emptyMessage(
        awardList,
        "Awards and exhibitions will appear here."
      );
    }

    awardList.innerHTML = data.map((x, index) => {
      const details = [
        x.organization
          ? `<p class="award-organization">${esc(x.organization)}</p>`
          : "",

        x.recognition
          ? `<p class="award-recognition">${esc(x.recognition)}</p>`
          : "",

        x.description?.trim()
          ? `<div class="award-description">${formatDescription(x.description)}</div>`
          : ""
      ].filter(Boolean).join("");

      return `
        <article class="award-row">

          <span class="award-year">
            ${esc(x.year || "")}
          </span>

          <div class="award-main">

            <h3>${esc(x.title || "")}</h3>

            <div class="award-details" id="award-details-${index}" hidden>
              ${details || '<p class="muted">No additional details available.</p>'}
            </div>

          </div>

          <button
            type="button"
            class="award-toggle"
            aria-expanded="false"
            aria-controls="award-details-${index}"
            aria-label="View details for ${esc(x.title || "milestone")}"
          >
            <span class="award-arrow">↗</span>
          </button>

        </article>
      `;
    }).join("");

    // INDIVIDUAL MILESTONE TOGGLE
    awardList.querySelectorAll(".award-toggle").forEach(button => {
      button.addEventListener("click", () => {
        const detailsId = button.getAttribute("aria-controls");
        const details = document.getElementById(detailsId);

        if (!details) return;

        const isOpening = details.hidden;

        details.hidden = !isOpening;
        button.setAttribute("aria-expanded", String(isOpening));

        button.classList.toggle("is-open", isOpening);
      });
    });

    console.log(
      "[MORS ART] Loaded milestones:",
      data.length
    );
  }
  
  // STORIES — VERTICAL EDITORIAL LAYOUT
  async function loadStories() {
    const storyGrid = $("#storyGrid");
    if (!storyGrid) return;

    if (!db) {
      return emptyMessage(
        storyGrid,
        "Stories will appear here."
      );
    }

    const { data, error } = await db
      .from("stories")
      .select("*")
      .eq("published", true)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("PUBLIC STORIES LOAD ERROR:", error);

      return emptyMessage(
        storyGrid,
        "Unable to load stories. Please try again later."
      );
    }

    if (!data?.length) {
      return emptyMessage(
        storyGrid,
        "New stories will be added here soon."
      );
    }

    storyGrid.innerHTML = data.map(x => {
      const hasImage = Boolean(x.image_path);

      return `
        <article class="story-card ${hasImage ? "has-image" : "no-image"}">

          ${
            hasImage
              ? clickableImage(
                  x.image_path,
                  x.title,
                  "story-image-link"
                )
              : ""
          }

          <div class="story-content">

            <p class="eyebrow">
              ${esc(x.date_label || "FROM THE JOURNAL")}
            </p>

            <h3>${esc(x.title || "")}</h3>

            ${
              x.body?.trim()
                ? `<div class="story-body">${formatDescription(x.body)}</div>`
                : ""
            }

          </div>

        </article>
      `;
    }).join("");

    console.log(
      "[MORS ART] Loaded stories:",
      data.length
    );
  }

  // ARTWORK CATEGORY FILTERS
  document.querySelectorAll(".filter").forEach(b => {
    b.addEventListener("click", () => {
      document.querySelectorAll(".filter").forEach(x =>
        x.classList.remove("active")
      );

      b.classList.add("active");
      loadArtworks(b.dataset.filter);
    });
  });

  // CONTACT FORM
  const contactForm = $("#contactForm");

  if (contactForm) {
    contactForm.addEventListener("submit", async e => {
      e.preventDefault();

      const form = e.currentTarget;
      const status = $("#contactStatus");
      const submitButton = form.querySelector('button[type="submit"]');

      if (status) status.textContent = "";

      if (!db) {
        if (status) {
          status.textContent =
            "The contact form is not connected yet. Please try again later.";
        }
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

          if (status) {
            status.textContent =
              "Sorry, your message could not be sent. Please try again later.";
          }
          return;
        }

        form.reset();

        if (status) {
          status.textContent = "Thank you. Your message has been sent.";
        }

      } catch (error) {
        console.error("CONTACT FORM UNEXPECTED ERROR:", error);

        if (status) {
          status.textContent =
            "Sorry, your message could not be sent. Please try again later.";
        }

      } finally {
        if (submitButton) {
          submitButton.disabled = false;
          submitButton.innerHTML = 'SEND MESSAGE <span>↗</span>';
        }
      }
    });
  }

  // INITIAL PAGE LOAD
  if (!db) {
    const artGrid = $("#artGrid");

    if (artGrid) {
      artGrid.innerHTML = `
        <div class="setup-note">
          <strong>Website preview mode</strong><br>
          Complete the Supabase setup and update config.js to activate live content, admin editing, and messages.
        </div>
      `;
    }
  } else {
    loadProfile();
    loadArtworks();
    loadAwards();
    loadStories();
    loadHeroFlash();
  }

})();
