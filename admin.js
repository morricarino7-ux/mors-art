
(() => {
  const cfg = window.MORS_CONFIG || {};

  const ready =
    typeof cfg.SUPABASE_URL === "string" &&
    cfg.SUPABASE_URL.startsWith("https://") &&
    typeof cfg.SUPABASE_ANON_KEY === "string" &&
    cfg.SUPABASE_ANON_KEY.length > 0 &&
    !cfg.SUPABASE_ANON_KEY.includes("YOUR_");

  let db = null;

  if (ready && window.supabase?.createClient) {
    try {
      if (!window.MORS_DB) {
        window.MORS_DB = window.supabase.createClient(
          cfg.SUPABASE_URL,
          cfg.SUPABASE_ANON_KEY
        );
      }

      db = window.MORS_DB;
    } catch (error) {
      console.error("SUPABASE INITIALIZATION ERROR:", error);
    }
  }

  const $ = s => document.querySelector(s);
  const dialog = $("#editorDialog");

  let kind = "artworks";
  let currentUser = null;
  let dashboardLoading = false;

  // TRACK EXISTING ADDITIONAL PHOTOS
  let currentAdditionalImages = [];

  function esc(v = "") {
    return String(v).replace(/[&<>"']/g, c => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[c]));
  }

  function status(el, msg) {
    const node = $(el);
    if (node) node.textContent = msg;
  }

  function imageUrl(path) {
    if (!path || !db) return "";

    if (path.startsWith("http")) return path;

    const { data } = db.storage
      .from("portfolio-images")
      .getPublicUrl(path);

    return data?.publicUrl || "";
  }

  function getField(name) {
    return $("#editorForm").elements.namedItem(name);
  }

  // ADDITIONAL IMAGE PREVIEW
  function renderAdditionalImages() {
    const container = $("#existingArtworkImages");

    if (!container) return;

    if (!currentAdditionalImages.length) {
      container.innerHTML =
        '<p class="muted">No additional photos added yet.</p>';
      return;
    }

    container.innerHTML = currentAdditionalImages.map((path, index) => {
      const url = imageUrl(path);

      return `
        <div class="existing-image-item">
          <a
            href="${esc(url)}"
            target="_blank"
            rel="noopener noreferrer"
            title="Open full-size image"
          >
            <img
              src="${esc(url)}"
              alt="Additional artwork photo ${index + 1}"
              loading="lazy"
            >
          </a>

          <button
            type="button"
            data-remove-art-image="${index}"
            aria-label="Remove photo ${index + 1}"
          >
            REMOVE
          </button>
        </div>
      `;
    }).join("");

    container.querySelectorAll("[data-remove-art-image]").forEach(button => {
      button.addEventListener("click", () => {
        const index = Number(button.dataset.removeArtImage);

        if (!Number.isInteger(index)) return;

        currentAdditionalImages.splice(index, 1);

        renderAdditionalImages();
      });
    });
  }

  // EDITOR MODE
  function setMode(k, item = null) {
    kind = k;

    currentAdditionalImages = Array.isArray(item?.additional_images)
      ? item.additional_images.filter(x => typeof x === "string")
      : [];

    $("#editorTitle").textContent =
      (item ? "Edit " : "Add ") +
      (k === "artworks"
        ? "artwork"
        : k === "stories"
          ? "story"
          : "milestone");

    $("#artworkFields").hidden = k !== "artworks";
    $("#storyFields").hidden = k !== "stories";
    $("#awardFields").hidden = k !== "awards";

    const f = $("#editorForm");
    f.reset();

    f.elements.namedItem("id").value = item?.id || "";
    f.elements.namedItem("title").value = item?.title || "";

    f.elements.namedItem("published").checked =
      item?.published ?? true;

    if (k === "artworks") {
      getField("category").value =
        item?.category || "Painting";

      getField("artwork_year").value =
        item?.year || "";

      getField("dimensions").value =
        item?.dimensions || "";

      getField("medium").value =
        item?.medium || "";

      getField("image_alt").value =
        item?.image_alt || "";

      getField("artwork_description").value =
        item?.description || "";

      getField("price").value =
        item?.price || "";

      getField("collector").value =
        item?.collector || "";

      getField("availability").value =
        item?.availability || "Available";

      getField("youtube_url").value =
        item?.youtube_url || "";

      getField("facebook_url").value =
        item?.facebook_url || "";

      getField("instagram_url").value =
        item?.instagram_url || "";

      getField("show_price").checked =
        item?.show_price ?? false;

      getField("show_collector").checked =
        item?.show_collector ?? false;

      getField("show_additional_images").checked =
        item?.show_additional_images ?? true;

      getField("show_social_links").checked =
        item?.show_social_links ?? true;

      getField("show_description").checked =
        item?.show_description ?? true;

      getField("show_inquiry").checked =
        item?.show_inquiry ?? true;

      renderAdditionalImages();
    }

    if (k === "stories") {
      getField("date_label").value =
        item?.date_label || "";

      getField("body").value =
        item?.body || "";
    }

    if (k === "awards") {
      getField("organization").value =
        item?.organization || "";

      getField("award_year").value =
        item?.year || "";

      getField("recognition").value =
        item?.recognition || "";

      getField("award_description").value =
        item?.description || "";
    }

    status("#editorStatus", "");

    dialog.showModal();
  }

  // ADMIN AUTHENTICATION
  async function ensureAdminUser() {
    if (!db) {
      throw new Error(
        "Supabase is not configured. Check config.js."
      );
    }

    const { data, error } = await db.auth.getUser();

    if (error) throw error;

    const user = data?.user;

    if (!user) {
      throw new Error(
        "Your session has expired. Please log in again."
      );
    }

    if (
      (user.email || "").toLowerCase() !==
      "morricarino7@gmail.com"
    ) {
      throw new Error(
        "Access denied. Please log in using the authorized admin Google account."
      );
    }

    currentUser = user;

    return user;
  }

  // IMAGE UPLOAD
  async function upload(file) {
    if (!file) return null;

    if (file.size > 8 * 1024 * 1024) {
      throw new Error(
        "Each image must be smaller than 8 MB."
      );
    }

    if (!file.type.startsWith("image/")) {
      throw new Error("Please choose an image file.");
    }

    const user = await ensureAdminUser();

    const ext = (file.name.split(".").pop() || "jpg")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");

    const path =
      `${user.id}/${crypto.randomUUID()}.${ext}`;

    const { data, error } = await db.storage
      .from("portfolio-images")
      .upload(path, file, {
        upsert: false,
        contentType: file.type
      });

    if (error) {
      console.error("STORAGE UPLOAD ERROR:", error);

      throw new Error(
        "Image upload failed: " + error.message
      );
    }

    return data.path;
  }

  // DELETE REMOVED ADDITIONAL PHOTOS FROM STORAGE
  async function deleteStorageImages(paths) {
    const validPaths = paths.filter(path =>
      typeof path === "string" &&
      path &&
      !path.startsWith("http")
    );

    if (!validPaths.length) return;

    const { error } = await db.storage
      .from("portfolio-images")
      .remove(validPaths);

    if (error) {
      console.warn(
        "SOME REMOVED IMAGES COULD NOT BE DELETED:",
        error
      );
    }
  }

  // LOAD ADMIN LISTS
  async function list(table, target) {
    const container = $(target);

    if (!container || !db) return;

    const { data, error } = await db
      .from(table)
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      console.error("LOAD ERROR - " + table + ":", error);

      container.textContent =
        "Unable to load items: " + error.message;

      return;
    }

    if (!data?.length) {
      container.innerHTML =
        '<p class="muted">Nothing here yet. Add your first item.</p>';

      return;
    }

    container.innerHTML = data.map(x => {
      const hasImage =
        (table === "artworks" || table === "stories") &&
        !!x.image_path;

      const url = hasImage
        ? imageUrl(x.image_path)
        : "";

      const meta = table === "artworks"
        ? [
            x.year,
            x.category,
            x.published ? "Published" : "Draft",
            x.availability || "Available",
            Array.isArray(x.additional_images)
              ? `${x.additional_images.length} extra photos`
              : ""
          ].filter(Boolean).join(" · ")

        : table === "stories"
          ? (x.date_label || "Story")

          : [
              x.year,
              x.organization,
              x.recognition
            ].filter(Boolean).join(" · ");

      return `
        <article class="admin-item">

          ${hasImage ? `
            <a
              class="admin-thumb"
              href="${esc(url)}"
              target="_blank"
              rel="noopener noreferrer"
              title="Open full-size image"
              style="display:block;flex-shrink:0;"
            >
              <img
                src="${esc(url)}"
                alt="${esc(x.title || "Uploaded image")}"
                loading="lazy"
                style="
                  width:84px;
                  height:84px;
                  object-fit:cover;
                  border-radius:6px;
                  display:block;
                "
              >
            </a>
          ` : ""}

          <div style="flex:1;min-width:0;">

            <strong>${esc(x.title || x.name || "Untitled")}</strong>

            <p>${esc(meta)}</p>

          </div>

          <div class="admin-actions">
            <button data-edit="${esc(x.id)}">EDIT</button>
            <button data-delete="${esc(x.id)}">DELETE</button>
          </div>

        </article>
      `;
    }).join("");

    container.querySelectorAll("[data-edit]").forEach(button => {
      button.addEventListener("click", () => {
        const item = data.find(
          x => x.id === button.dataset.edit
        );

        if (item) setMode(table, item);
      });
    });

    container.querySelectorAll("[data-delete]").forEach(button => {
      button.addEventListener("click", async () => {
        if (!confirm("Delete this item?")) return;

        try {
          await ensureAdminUser();

          const { error } = await db
            .from(table)
            .delete()
            .eq("id", button.dataset.delete);

          if (error) throw error;

          await refresh();

        } catch (e) {
          console.error("DELETE ERROR:", e);
          alert(e.message);
        }
      });
    });
  }

  // REFRESH DASHBOARD
  async function refresh() {
    await list("artworks", "#artworkAdminList");
    await list("stories", "#storyAdminList");
    await list("awards", "#awardAdminList");
    await loadInquiries();
  }

  // INBOX MANAGEMENT
  async function loadInquiries() {
    const container = $("#inquiryList");

    if (!container || !db) return;

    const { data, error } = await db
      .from("inquiries")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) {
      console.error("INQUIRIES ERROR:", error);

      container.textContent =
        "Unable to load messages: " + error.message;

      return;
    }

    if (!data?.length) {
      container.innerHTML =
        '<p class="muted">No messages yet.</p>';

      return;
    }

    const unreadCount =
      data.filter(x => !x.is_read).length;

    const priorityCount =
      data.filter(x => x.is_priority).length;

    container.innerHTML = `
      <div class="inbox-summary" style="
        display:flex;
        flex-wrap:wrap;
        gap:10px;
        margin-bottom:22px;
      ">

        <span style="
          padding:7px 12px;
          background:#f1eee6;
          border-radius:4px;
          font-size:12px;
        ">${unreadCount} UNREAD</span>

        <span style="
          padding:7px 12px;
          background:#f8e9e7;
          border-radius:4px;
          font-size:12px;
        ">${priorityCount} PRIORITY</span>

        <span style="
          padding:7px 12px;
          background:#eee;
          border-radius:4px;
          font-size:12px;
        ">${data.length} TOTAL</span>

      </div>

      <div class="inbox-messages">

        ${data.map(x => `
          <article class="inquiry-item" style="
            padding:20px;
            margin-bottom:14px;
            border:1px solid ${x.is_priority ? "#b58b3b" : "#dedbd4"};
            border-left:4px solid ${
              x.is_priority
                ? "#b58b3b"
                : !x.is_read
                  ? "#555"
                  : "#d5d2ca"
            };
            background:${x.is_read ? "#fff" : "#faf9f5"};
            border-radius:5px;
          ">

            <div style="
              display:flex;
              flex-wrap:wrap;
              justify-content:space-between;
              align-items:center;
              gap:8px;
              margin-bottom:12px;
            ">

              <div style="
                display:flex;
                gap:7px;
                flex-wrap:wrap;
              ">

                ${!x.is_read ? `
                  <span style="
                    background:#eee9dc;
                    padding:5px 9px;
                    font-size:10px;
                    letter-spacing:1px;
                  ">UNREAD</span>
                ` : `
                  <span style="
                    background:#eee;
                    padding:5px 9px;
                    font-size:10px;
                    letter-spacing:1px;
                  ">READ</span>
                `}

                ${x.is_priority ? `
                  <span style="
                    background:#f5e5c7;
                    color:#79551d;
                    padding:5px 9px;
                    font-size:10px;
                    letter-spacing:1px;
                  ">★ PRIORITY</span>
                ` : ""}

              </div>

              <span style="font-size:11px;color:#777;">
                ${esc(new Date(x.created_at).toLocaleString())}
              </span>

            </div>

            <div class="inquiry-top">
              <strong>${esc(x.name)}</strong>
              <a href="mailto:${encodeURIComponent(x.email)}">
                ${esc(x.email)}
              </a>
            </div>

            <h3 style="margin:14px 0 8px;">
              ${esc(x.subject || "General inquiry")}
            </h3>

            <p style="
              white-space:pre-wrap;
              line-height:1.8;
              overflow-wrap:anywhere;
            ">${esc(x.message)}</p>

            <div style="
              display:flex;
              flex-wrap:wrap;
              gap:8px;
              margin-top:18px;
            ">

              <button
                type="button"
                data-read="${esc(x.id)}"
                data-value="${x.is_read ? "true" : "false"}"
                style="padding:9px 12px;cursor:pointer;"
              >
                ${x.is_read ? "MARK UNREAD" : "MARK READ"}
              </button>

              <button
                type="button"
                data-priority="${esc(x.id)}"
                data-value="${x.is_priority ? "true" : "false"}"
                style="padding:9px 12px;cursor:pointer;"
              >
                ${x.is_priority ? "★ REMOVE PRIORITY" : "☆ MARK PRIORITY"}
              </button>

              <button
                type="button"
                data-inquiry-delete="${esc(x.id)}"
                style="
                  padding:9px 12px;
                  cursor:pointer;
                  color:#a33;
                "
              >
                DELETE
              </button>

            </div>
          </article>
        `).join("")}

      </div>
    `;

    container.querySelectorAll("[data-read]").forEach(button => {
      button.addEventListener("click", async () => {
        const id = button.dataset.read;
        const currentValue =
          button.dataset.value === "true";

        button.disabled = true;

        try {
          await ensureAdminUser();

          const { error } = await db
            .from("inquiries")
            .update({ is_read: !currentValue })
            .eq("id", id);

          if (error) throw error;

          await loadInquiries();

        } catch (e) {
          console.error("READ STATUS ERROR:", e);
          alert("Unable to update message status: " + e.message);
          button.disabled = false;
        }
      });
    });

    container.querySelectorAll("[data-priority]").forEach(button => {
      button.addEventListener("click", async () => {
        const id = button.dataset.priority;
        const currentValue =
          button.dataset.value === "true";

        button.disabled = true;

        try {
          await ensureAdminUser();

          const { error } = await db
            .from("inquiries")
            .update({ is_priority: !currentValue })
            .eq("id", id);

          if (error) throw error;

          await loadInquiries();

        } catch (e) {
          console.error("PRIORITY ERROR:", e);
          alert("Unable to update priority: " + e.message);
          button.disabled = false;
        }
      });
    });

    container.querySelectorAll("[data-inquiry-delete]").forEach(button => {
      button.addEventListener("click", async () => {
        const confirmed = confirm(
          "Are you sure you want to permanently delete this message?"
        );

        if (!confirmed) return;

        button.disabled = true;

        try {
          await ensureAdminUser();

          const { error } = await db
            .from("inquiries")
            .delete()
            .eq("id", button.dataset.inquiryDelete);

          if (error) throw error;

          await loadInquiries();

        } catch (e) {
          console.error("INQUIRY DELETE ERROR:", e);
          alert("Unable to delete message: " + e.message);
          button.disabled = false;
        }
      });
    });
  }

  // LOAD PROFILE
  async function loadProfile() {
    const f = $("#profileForm");

    if (!f || !db) {
      console.error(
        "PROFILE LOAD: Form or Supabase client is missing."
      );
      return;
    }

    const { data, error } = await db
      .from("site_profile")
      .select("*")
      .eq("id", 1)
      .maybeSingle();

    if (error) {
      console.error("PROFILE LOAD ERROR:", error);
      return;
    }

    if (data) {
      f.elements.namedItem("artist_name").value =
        data.artist_name || "";

      f.elements.namedItem("hero_intro").value =
        data.hero_intro || "";

      f.elements.namedItem("bio").value =
        data.bio || "";
    }
  }

  // LOGIN / DASHBOARD
  function showLogin() {
    currentUser = null;

    $("#loginPanel").hidden = false;
    $("#dashboard").hidden = true;
  }

  async function showDashboard(user) {
    if (dashboardLoading) return;

    dashboardLoading = true;

    try {
      currentUser = user;

      $("#loginPanel").hidden = true;
      $("#dashboard").hidden = false;
      $("#userEmail").textContent = user.email || "";

      await refresh();
      await loadProfile();

      console.log(
        "MORS ART DASHBOARD READY:",
        user.email
      );

    } catch (e) {
      console.error("DASHBOARD ERROR:", e);

    } finally {
      dashboardLoading = false;
    }
  }

  async function checkSession() {
    if (!db) {
      status(
        "#loginStatus",
        "First complete the Supabase setup in README.md and config.js."
      );

      $("#googleLogin").disabled = true;
      return;
    }

    db.auth.onAuthStateChange((_event, session) => {
      setTimeout(() => {
        if (session?.user) {
          showDashboard(session.user);
        } else {
          showLogin();
        }
      }, 0);
    });

    const { data, error } = await db.auth.getSession();

    if (error) {
      console.error("SESSION ERROR:", error);
      status("#loginStatus", error.message);
      return;
    }

    if (data.session?.user) {
      await showDashboard(data.session.user);
    } else {
      showLogin();
    }
  }

  // GOOGLE LOGIN
  $("#googleLogin").addEventListener("click", async () => {
    if (!db) return;

    const redirect = location.href
      .split("?")[0]
      .split("#")[0];

    const { error } = await db.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: redirect,
        queryParams: {
          access_type: "offline",
          prompt: "select_account"
        }
      }
    });

    if (error) {
      status("#loginStatus", error.message);
    }
  });

  // LOGOUT
  $("#logoutBtn").addEventListener("click", async () => {
    if (!db) return;

    const { error } = await db.auth.signOut();

    if (error) {
      alert(error.message);
      return;
    }

    showLogin();
  });

  // DASHBOARD TABS
  document.querySelectorAll(".tab").forEach(button => {
    button.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach(x =>
        x.classList.remove("active")
      );

      document.querySelectorAll(".tab-panel").forEach(x =>
        x.hidden = true
      );

      button.classList.add("active");

      const panel = $("#panel-" + button.dataset.tab);

      if (panel) panel.hidden = false;
    });
  });

  // NEW ITEMS
  $("#newArtwork").addEventListener("click", () =>
    setMode("artworks")
  );

  $("#newStory").addEventListener("click", () =>
    setMode("stories")
  );

  $("#newAward").addEventListener("click", () =>
    setMode("awards")
  );

  // CLOSE EDITOR
  $("#closeDialog").addEventListener("click", () =>
    dialog.close()
  );

  // SHOW ALL / HIDE ALL VISIBILITY SETTINGS
  function setAllArtworkVisibility(value) {
    [
      "show_price",
      "show_collector",
      "show_additional_images",
      "show_social_links",
      "show_description",
      "show_inquiry"
    ].forEach(name => {
      const field = getField(name);
      if (field) field.checked = value;
    });
  }

  $("#showAllArtworkSettings")?.addEventListener("click", () => {
    setAllArtworkVisibility(true);
  });

  $("#hideAllArtworkSettings")?.addEventListener("click", () => {
    setAllArtworkVisibility(false);
  });

  // SAVE ARTWORK, STORY, OR MILESTONE
  $("#saveItem").addEventListener("click", async () => {
    const f = $("#editorForm");
    const fd = new FormData(f);
    const id = fd.get("id");

    const button = $("#saveItem");
    const originalText = button.textContent;

    const payload = {
      title: String(fd.get("title") || "").trim(),
      published: fd.get("published") === "on"
    };

    button.disabled = true;
    button.textContent = "SAVING...";

    status("#editorStatus", "Checking login...");

    let stage = "Authentication";
    let uploadedPaths = [];

    try {
      await ensureAdminUser();

      // ARTWORK
      if (kind === "artworks") {
        const oldImages = [...currentAdditionalImages];

        Object.assign(payload, {
          category: fd.get("category"),
          year: fd.get("artwork_year"),
          dimensions: fd.get("dimensions"),
          medium: fd.get("medium"),
          image_alt: fd.get("image_alt"),
          description: fd.get("artwork_description"),

          price: String(fd.get("price") || "").trim(),
          collector: String(fd.get("collector") || "").trim(),
          availability: fd.get("availability") || "Available",

          youtube_url: String(fd.get("youtube_url") || "").trim(),
          facebook_url: String(fd.get("facebook_url") || "").trim(),
          instagram_url: String(fd.get("instagram_url") || "").trim(),

          show_price: fd.get("show_price") === "on",
          show_collector: fd.get("show_collector") === "on",
          show_additional_images: fd.get("show_additional_images") === "on",
          show_social_links: fd.get("show_social_links") === "on",
          show_description: fd.get("show_description") === "on",
          show_inquiry: fd.get("show_inquiry") === "on"
        });

        // MAIN IMAGE
        const mainFile =
          f.elements.namedItem("artwork_image").files[0];

        if (mainFile) {
          stage = "Main artwork image upload";

          status(
            "#editorStatus",
            "Uploading main artwork image..."
          );

          payload.image_path = await upload(mainFile);

          if (payload.image_path) {
            uploadedPaths.push(payload.image_path);
          }
        }

        // ADDITIONAL IMAGES
        const additionalFiles = Array.from(
          f.elements.namedItem("additional_images").files || []
        );

        if (additionalFiles.length) {
          stage = "Additional photo upload";

          if (additionalFiles.length > 20) {
            throw new Error(
              "You can upload a maximum of 20 additional photos at a time."
            );
          }

          const newPaths = [];

          for (let i = 0; i < additionalFiles.length; i++) {
            status(
              "#editorStatus",
              `Uploading additional photo ${i + 1} of ${additionalFiles.length}...`
            );

            const path = await upload(additionalFiles[i]);

            if (path) {
              newPaths.push(path);
              uploadedPaths.push(path);
            }
          }

          currentAdditionalImages = [
            ...currentAdditionalImages,
            ...newPaths
          ];
        }

        payload.additional_images = currentAdditionalImages;

        // SAVE DATABASE
        stage = "Saving artwork information";

        status(
          "#editorStatus",
          "Saving artwork information..."
        );

        let result;

        if (id) {
          result = await db
            .from("artworks")
            .update(payload)
            .eq("id", id);
        } else {
          result = await db
            .from("artworks")
            .insert(payload);
        }

        if (result.error) throw result.error;

        // DELETE PHOTOS REMOVED FROM THE EDITOR
        const removedImages = oldImages.filter(
          path => !currentAdditionalImages.includes(path)
        );

        if (removedImages.length) {
          await deleteStorageImages(removedImages);
        }

      } else {
        // STORY
        if (kind === "stories") {
          Object.assign(payload, {
            date_label: fd.get("date_label"),
            body: fd.get("body")
          });

          const file =
            f.elements.namedItem("story_image").files[0];

          if (file) {
            stage = "Story image upload";

            status(
              "#editorStatus",
              "Uploading story image..."
            );

            payload.image_path = await upload(file);

            if (payload.image_path) {
              uploadedPaths.push(payload.image_path);
            }
          }
        }

        // MILESTONE / AWARD
        if (kind === "awards") {
          Object.assign(payload, {
            organization: fd.get("organization"),
            year: fd.get("award_year"),
            recognition: fd.get("recognition"),
            description: fd.get("award_description")
          });
        }

        stage = "Saving to database";

        status(
          "#editorStatus",
          "Saving information to database..."
        );

        let result;

        if (id) {
          result = await db
            .from(kind)
            .update(payload)
            .eq("id", id);
        } else {
          result = await db
            .from(kind)
            .insert(payload);
        }

        if (result.error) throw result.error;
      }

      status(
        "#editorStatus",
        "Saved successfully!"
      );

      currentAdditionalImages = [];

      await refresh();
      dialog.close();

    } catch (e) {
      console.error("MORS ART ERROR AT:", stage);
      console.error("MORS ART ERROR DETAILS:", e);

      // CLEAN UP NEWLY UPLOADED FILES IF SAVE FAILED
      if (uploadedPaths.length) {
        await deleteStorageImages(uploadedPaths);
      }

      status(
        "#editorStatus",
        stage + " failed: " +
        (e.message || "Unknown error")
      );

    } finally {
      button.disabled = false;
      button.textContent = originalText;
    }
  });

  // SAVE PROFILE
  const profileForm = $("#profileForm");

  if (profileForm) {
    profileForm.addEventListener("submit", async e => {
      e.preventDefault();

      const f = e.currentTarget;
      const saveButton = f.querySelector("button");
      const originalText =
        saveButton?.textContent || "";

      if (saveButton) {
        saveButton.disabled = true;
        saveButton.textContent = "SAVING...";
      }

      status("#profileStatus", "Saving profile...");

      try {
        await ensureAdminUser();

        const payload = {
          id: 1,
          artist_name:
            f.elements.namedItem("artist_name").value,

          hero_intro:
            f.elements.namedItem("hero_intro").value,

          bio:
            f.elements.namedItem("bio").value
        };

        const { error } = await db
          .from("site_profile")
          .upsert(payload, { onConflict: "id" });

        if (error) throw error;

        status(
          "#profileStatus",
          "Profile saved successfully!"
        );

      } catch (error) {
        console.error("PROFILE SAVE ERROR:", error);

        status(
          "#profileStatus",
          error.message || "Unable to save profile."
        );

      } finally {
        if (saveButton) {
          saveButton.disabled = false;
          saveButton.textContent = originalText;
        }
      }
    });

  } else {
    console.error(
      "PROFILE FORM NOT FOUND: #profileForm"
    );
  }

  // START
  checkSession();

})();
