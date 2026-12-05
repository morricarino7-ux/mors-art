
(() => {
  "use strict";

  // =========================================
  // MORS ART ADMIN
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

  // =========================================
  // SETTINGS
  // =========================================

  const ADMIN_EMAIL = "morricarino7@gmail.com";
  const BUCKET = "portfolio-images";
  const ORIGINAL_BUCKET = "artwork-originals";

  let currentUser = null;
  let currentKind = "artworks";
  let currentItem = null;
  let dashboardLoading = false;

  // =========================================
  // HELPERS
  // =========================================

  const $ = (selector) => document.querySelector(selector);

  const editorDialog = $("#editorDialog");
  const editorForm = $("#editorForm");

  const esc = (value = "") =>
    String(value).replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[char]);

  function setStatus(target, message, type = "") {
    const element = typeof target === "string" ? $(target) : target;

    if (!element) return;

    element.textContent = message;
    element.className = "form-status";

    if (type) {
      element.classList.add(type);
    }
  }

  function imageUrl(path) {
    if (!path || !db) return "";

    return db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  }

  function formatDate(value) {
    if (!value) return "";

    return new Date(value).toLocaleDateString("en-PH", {
      year: "numeric",
      month: "short",
      day: "numeric"
    });
  }

  function setField(name, value) {
    if (!editorForm) return;

    const field = editorForm.elements.namedItem(name);

    if (!field) return;

    if (field.type === "checkbox") {
      field.checked = Boolean(value);
    } else if (field.type !== "file") {
      field.value = value ?? "";
    }
  }

  function getField(name) {
    return editorForm?.elements.namedItem(name) || null;
  }

  function getValue(name) {
    return getField(name)?.value?.trim() || "";
  }

  function isChecked(name) {
    return Boolean(getField(name)?.checked);
  }

  function setButtonLoading(button, loading, originalText = "SAVE") {
    if (!button) return;

    button.disabled = loading;
    button.textContent = loading ? "SAVING..." : originalText;
  }

  // =========================================
  // AUTHORIZATION
  // =========================================

  async function ensureAdminUser() {
    if (!db) {
      throw new Error("Supabase configuration is missing.");
    }

    const { data, error } = await db.auth.getUser();

    if (error) throw error;

    const user = data?.user;

    if (!user) {
      throw new Error("Please sign in first.");
    }

    if (
      String(user.email || "").toLowerCase() !==
      ADMIN_EMAIL.toLowerCase()
    ) {
      await db.auth.signOut();
      throw new Error("This Google account is not authorized.");
    }

    currentUser = user;

    return user;
  }

  // =========================================
  // STORAGE UPLOAD
  // =========================================

  async function upload(file) {
    return uploadToBucket(file, BUCKET);
  }

  async function uploadToBucket(file, bucket) {
    if (!file) return null;
    if (!file.type || !file.type.startsWith("image/")) throw new Error("Please select a valid image file.");
    if (file.size > 8 * 1024 * 1024) throw new Error("Image exceeds the 8 MB limit.");
    const user = currentUser || await ensureAdminUser();
    const extension = file.type === "image/webp" ? "webp" : (file.name?.split(".").pop()?.toLowerCase() || "jpg");
    const safeExtension = /^[a-z0-9]+$/.test(extension) ? extension : "jpg";
    const path = `${user.id}/${crypto.randomUUID()}.${safeExtension}`;
    const { error } = await db.storage.from(bucket).upload(path, file, { cacheControl: "3600", upsert: false, contentType: file.type });
    if (error) throw error;
    return path;
  }

  async function createBlurredArtworkFile(source) {
    const bitmap = await createImageBitmap(source);
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) { bitmap.close?.(); throw new Error("Could not prepare blurred preview."); }
    context.filter = "blur(28px)";
    const pad = 56;
    context.drawImage(bitmap, -pad, -pad, canvas.width + pad * 2, canvas.height + pad * 2);
    bitmap.close?.();
    const blob = await new Promise((resolve, reject) => canvas.toBlob((value) => value ? resolve(value) : reject(new Error("Could not create blurred preview.")), "image/webp", 0.86));
    return new File([blob], "upcoming-preview.webp", { type: "image/webp", lastModified: Date.now() });
  }

  async function createArtworkPublicVariant(originalBlob, displayStatus) {
    const file = displayStatus === "upcoming_release"
      ? await createBlurredArtworkFile(originalBlob)
      : new File([originalBlob], `artwork-original.${(originalBlob.type || "image/jpeg").split("/")[1] || "jpg"}`, { type: originalBlob.type || "image/jpeg", lastModified: Date.now() });
    return uploadToBucket(file, BUCKET);
  }

  async function downloadPrivateOriginal(path) {
    if (!path) throw new Error("Private original missing. Edit this artwork and re-upload its main image first.");
    const { data, error } = await db.storage.from(ORIGINAL_BUCKET).download(path);
    if (error) throw error;
    if (!data) throw new Error("Private original image could not be found.");
    return data;
  }

  async function uploadArtworkImageAssets(file, displayStatus) {
    let originalPath = null;
    let publicPath = null;
    try {
      originalPath = await uploadToBucket(file, ORIGINAL_BUCKET);
      publicPath = await createArtworkPublicVariant(file, displayStatus);
      return { originalPath, publicPath };
    } catch (error) {
      if (publicPath) await removeStorageFiles([publicPath]);
      if (originalPath) await removeOriginalFiles([originalPath]);
      throw error;
    }
  }

  async function removeOriginalFiles(paths) {
    const validPaths = [...new Set((paths || []).filter(Boolean))];
    if (!validPaths.length) return;
    const { error } = await db.storage.from(ORIGINAL_BUCKET).remove(validPaths);
    if (error) console.warn("Private original cleanup warning:", error.message);
  }


  async function removeStorageFiles(paths) {
    const validPaths = [...new Set((paths || []).filter(Boolean))];

    if (!validPaths.length) return;

    const { error } = await db.storage
      .from(BUCKET)
      .remove(validPaths);

    if (error) {
      console.warn("Storage cleanup warning:", error.message);
    }
  }

  // =========================================
  // ARTWORK ADDITIONAL PHOTOS
  // =========================================

  async function loadArtworkImages(artworkId) {
    const container = $("#existingArtworkImages");

    if (!container) return;

    if (!artworkId) {
      container.innerHTML =
        '<p class="muted">Save the artwork first before managing its additional photos.</p>';
      return;
    }

    container.innerHTML = '<p class="muted">Loading photos...</p>';

    const { data, error } = await db
      .from("artwork_images")
      .select("*")
      .eq("artwork_id", artworkId)
      .order("sort_order", { ascending: true });

    if (error) {
      container.innerHTML =
        `<p class="form-status">Unable to load photos: ${esc(error.message)}</p>`;
      return;
    }

    if (!data || data.length === 0) {
      container.innerHTML =
        '<p class="muted">No additional photos uploaded yet.</p>';
      return;
    }

    container.innerHTML = data.map((photo) => {
      const url = imageUrl(photo.image_path);

      return `
        <div class="existing-artwork-image" data-image-id="${esc(photo.id)}">
          <img
            src="${esc(url)}"
            alt="${esc(photo.image_alt || "Artwork detail")}"
            loading="lazy"
          >

          <div class="existing-artwork-image-info">
            <span>${esc(photo.image_alt || "Artwork photo")}</span>

            <button
              type="button"
              class="button button-outline remove-artwork-image"
              data-image-id="${esc(photo.id)}"
              data-image-path="${esc(photo.image_path)}"
            >
              REMOVE
            </button>
          </div>
        </div>
      `;
    }).join("");
  }

  async function saveAdditionalImages(artworkId, files) {
    const selectedFiles = Array.from(files || []);

    if (!selectedFiles.length) return;

    const uploadedPaths = [];

    try {
      // Get the current highest sort_order so new photos
      // continue after existing photos.
      const { data: existingPhotos, error: readError } = await db
        .from("artwork_images")
        .select("sort_order")
        .eq("artwork_id", artworkId)
        .order("sort_order", { ascending: false })
        .limit(1);

      if (readError) throw readError;

      let nextSortOrder =
        Number(existingPhotos?.[0]?.sort_order || 0) + 1;

      for (const file of selectedFiles) {
        const path = await upload(file);

        if (!path) continue;

        uploadedPaths.push(path);

        const { error } = await db
          .from("artwork_images")
          .insert({
            artwork_id: artworkId,
            image_path: path,
            image_alt: file.name.replace(/\.[^/.]+$/, ""),
            sort_order: nextSortOrder
          });

        if (error) throw error;

        nextSortOrder++;
      }

    } catch (error) {
      await removeStorageFiles(uploadedPaths);
      throw error;
    }
  }

  async function loadBehindCanvasImages(artworkId) {
    const container = $("#existingBehindCanvasImages");
    if (!container) return;
    if (!artworkId) {
      container.innerHTML = '<p class="muted">Save the artwork first before managing Behind the Canvas photos.</p>';
      return;
    }
    container.innerHTML = '<p class="muted">Loading Behind the Canvas photos...</p>';
    const { data, error } = await db.from("behind_canvas_images")
      .select("*").eq("artwork_id", artworkId).order("sort_order", { ascending: true });
    if (error) {
      container.innerHTML = `<p class="form-status">Unable to load photos: ${esc(error.message)}</p>`;
      return;
    }
    if (!data?.length) {
      container.innerHTML = '<p class="muted">No Behind the Canvas photos uploaded yet.</p>';
      return;
    }
    container.innerHTML = data.map((photo) => {
      const url = imageUrl(photo.image_path);
      return `
        <div class="existing-artwork-image" data-behind-image-id="${esc(photo.id)}">
          <img src="${esc(url)}" alt="${esc(photo.caption || "Behind the Canvas photo")}" loading="lazy">
          <div class="existing-artwork-image-info">
            <span>${esc(photo.caption || "Behind the Canvas photo")}</span>
            <button type="button" class="button button-outline remove-behind-canvas-image"
              data-image-id="${esc(photo.id)}" data-image-path="${esc(photo.image_path)}">REMOVE</button>
          </div>
        </div>`;
    }).join("");
  }

  async function saveBehindCanvasImages(artworkId, files) {
    const selectedFiles = Array.from(files || []);
    if (!selectedFiles.length) return;
    const uploadedPaths = [];
    try {
      const { data: existing, error: readError } = await db.from("behind_canvas_images")
        .select("sort_order").eq("artwork_id", artworkId)
        .order("sort_order", { ascending: false }).limit(1);
      if (readError) throw readError;
      let nextOrder = Number(existing?.[0]?.sort_order || 0) + 1;
      for (const file of selectedFiles) {
        const path = await upload(file);
        uploadedPaths.push(path);
        const caption = file.name.replace(/\\.[^/.]+$/, "").replace(/[-_]+/g, " ");
        const { error } = await db.from("behind_canvas_images").insert({
          artwork_id: artworkId, image_path: path, caption, sort_order: nextOrder++
        });
        if (error) throw error;
      }
    } catch (error) {
      await removeStorageFiles(uploadedPaths);
      throw error;
    }
  }

  async function deleteBehindCanvasImage(imageId, imagePath) {
    if (!confirm("Remove this Behind the Canvas photo?")) return;
    try {
      const { error } = await db.from("behind_canvas_images").delete().eq("id", imageId);
      if (error) throw error;
      await removeStorageFiles([imagePath]);
      await loadBehindCanvasImages(currentItem?.id);
      setStatus("#editorStatus", "Behind the Canvas photo removed.", "success");
    } catch (error) {
      setStatus("#editorStatus", error.message, "error");
    }
  }

  async function deleteArtworkImage(imageId, imagePath) {
    if (!confirm("Remove this additional artwork photo?")) return;

    try {
      const { error } = await db
        .from("artwork_images")
        .delete()
        .eq("id", imageId);

      if (error) throw error;

      await removeStorageFiles([imagePath]);

      await loadArtworkImages(currentItem?.id);

      setStatus(
        "#editorStatus",
        "Photo removed successfully.",
        "success"
      );

    } catch (error) {
      setStatus("#editorStatus", error.message, "error");
    }
  }

  // =========================================
  // EDITOR MODE
  // =========================================

  function setMode(kind, item = null) {
    if (!editorForm) return;

    currentKind = kind;
    currentItem = item;

    editorForm.reset();

    setStatus("#editorStatus", "");

    const artworkFields = $("#artworkFields");
    const storyFields = $("#storyFields");
    const awardFields = $("#awardFields");

    if (artworkFields) artworkFields.hidden = kind !== "artworks";
    if (storyFields) storyFields.hidden = kind !== "stories";
    if (awardFields) awardFields.hidden = kind !== "awards";

    $("#editorTitle").textContent =
      item
        ? `Edit ${kind === "artworks" ? "artwork" : kind.slice(0, -1)}`
        : `Add ${kind === "artworks" ? "artwork" : kind.slice(0, -1)}`;

    setField("id", item?.id || "");
    setField("title", item?.title || "");
    setField("published", item?.published ?? true);

    if (kind === "artworks") {
      setField("category", item?.category || "Painting");
      setField("display_status", item?.display_status || "published");

      setField("artwork_year", item?.year || "");
      setField("dimensions", item?.dimensions || "");
      setField("medium", item?.medium || "");
      setField("image_alt", item?.image_alt || "");
      setField("artwork_description", item?.description || "");

      setField("price", item?.price || "");
      setField("current_holder", item?.current_holder || "");
      setField("artwork_status", item?.artwork_status || "");

      setField("youtube_url", item?.youtube_url || "");
      setField("facebook_url", item?.facebook_url || "");
      setField("instagram_url", item?.instagram_url || "");

      setField("show_price", item?.show_price ?? false);
      setField("show_current_holder", item?.show_current_holder ?? false);
      setField("show_status", item?.show_status ?? false);

      setField("show_gallery", item?.show_gallery ?? true);
      setField("show_description", item?.show_description ?? true);

      setField("show_youtube", item?.show_youtube ?? true);
      setField("show_facebook", item?.show_facebook ?? true);
      setField("show_instagram", item?.show_instagram ?? true);

      setField("show_inquiry", item?.show_inquiry ?? true);

      loadArtworkImages(item?.id || null);
      loadBehindCanvasImages(item?.id || null);

    } else if (kind === "stories") {
      setField("date_label", item?.date_label || "");
      setField("body", item?.body || "");

    } else if (kind === "awards") {
      setField("organization", item?.organization || "");
      setField("award_year", item?.year || "");
      setField("recognition", item?.recognition || "");
      setField("award_description", item?.description || "");
    }

    if (editorDialog && !editorDialog.open) {
      editorDialog.showModal();
    }
  }

  // =========================================
  // SHOW ALL / HIDE ALL VISIBILITY
  // =========================================

  function setAllArtworkVisibility(visible) {
    if (!editorForm) return;

    const controls = editorForm.querySelectorAll(
      '#artworkFields input[type="checkbox"][name^="show_"]'
    );

    controls.forEach((checkbox) => {
      checkbox.checked = visible;
    });
  }

  $("#showAllArtworkSettings")?.addEventListener("click", () => {
    setAllArtworkVisibility(true);
  });

  $("#hideAllArtworkSettings")?.addEventListener("click", () => {
    setAllArtworkVisibility(false);
  });

  // =========================================
  // ADMIN LISTS
  // =========================================

 
  function renderArtworkAdminActions(item) {
    if (item.display_status === "upcoming_release") {
      const categories = ["Painting", "Mixed Media", "Sculpture", "Digital Arts", "Beyond Canvas"];
      const options = categories.map((category) => `<option value="${esc(category)}" ${item.category === category ? "selected" : ""}>${esc(category)}</option>`).join("");
      return `<label class="release-category-label"><span class="muted">Release category</span><select class="release-category" data-id="${esc(item.id)}">${options}</select></label><button type="button" class="button button-dark release-artwork" data-id="${esc(item.id)}" ${item.original_image_path ? "" : "disabled title=\"Re-upload the main image in Edit first\""}>${item.original_image_path ? "RELEASE NOW" : "RE-UPLOAD IMAGE"}</button>`;
    }
    if (item.display_status === "published" && item.original_image_path) {
      return `<button type="button" class="button button-outline move-to-upcoming" data-id="${esc(item.id)}">MOVE TO UPCOMING</button>`;
    }
    return "";
  }
  async function list(table, target) {
    const container = $(target);

    if (!container) return;

    container.innerHTML = '<p class="muted">Loading...</p>';

    const { data, error } = await db
      .from(table)
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      container.innerHTML =
        `<p class="form-status">Unable to load ${esc(table)}: ${esc(error.message)}</p>`;
      return;
    }

    if (!data || data.length === 0) {
      container.innerHTML = '<p class="muted">No items yet.</p>';
      return;
    }

    container.innerHTML = data.map((item) => {
      const imagePath = item.image_path;
      const url = imagePath ? imageUrl(imagePath) : "";

      let meta = "";
      let badges = "";

      if (table === "artworks") {
        const displayStatusLabels = {
          published: "Published",
          upcoming_release: "Upcoming Release",
          work_in_progress: "Work in Progress",
          study_of_artworks: "Study of Artworks"
        };

        const categoryClasses = {
          "Painting": "category-painting",
          "Mixed Media": "category-mixed-media",
          "Sculpture": "category-sculpture",
          "Digital Arts": "category-digital-arts",
          "Beyond Canvas": "category-beyond-canvas"
        };

        const artworkStatusClasses = {
          "Available": "status-available",
          "Sold": "status-sold",
          "On Loan": "status-on-loan",
          "In Collection": "status-in-collection"
        };

        const categoryClass =
          categoryClasses[item.category] || "category-default";

        const statusClass =
          artworkStatusClasses[item.artwork_status] || "status-default";

        const categoryBadge = item.category
          ? `<span class="admin-badge ${categoryClass}">${esc(item.category)}</span>`
          : "";

        const statusBadge = item.artwork_status
          ? `<span class="admin-badge ${statusClass}">${esc(item.artwork_status)}</span>`
          : "";

        badges = `
          <div class="admin-badges">
            ${categoryBadge}
            ${statusBadge}
          </div>
        `;

        const displayStatus =
          displayStatusLabels[item.display_status] || "Published";

        meta = [
          item.year,
          item.medium,
          displayStatus,
          item.published ? "Website Visible" : "Draft / Hidden"
        ].filter(Boolean).join(" · ");

      } else if (table === "stories") {
        meta = [
          item.date_label,
          item.published ? "Published" : "Draft"
        ].filter(Boolean).join(" · ");

      } else {
        meta = [
          item.organization,
          item.year,
          item.recognition,
          item.published ? "Published" : "Draft"
        ].filter(Boolean).join(" · ");
      }

      return `
        <article class="admin-item" data-id="${esc(item.id)}">

          ${url ? `
            <img
              class="admin-thumb"
              src="${esc(url)}"
              alt=""
              loading="lazy"
            >
          ` : ""}

          <div class="admin-item-copy">
            <strong>${esc(item.title || "Untitled")}</strong>
            ${badges}
            <p class="muted">${esc(meta)}</p>
          </div>

          <div class="admin-item-actions">
            ${table === "artworks" ? renderArtworkAdminActions(item) : ""}
            <button
              type="button"
              class="button button-outline edit-item"
              data-id="${esc(item.id)}"
              data-kind="${esc(table)}"
            >
              EDIT
            </button>

            <button
              type="button"
              class="button button-outline delete-item"
              data-id="${esc(item.id)}"
              data-kind="${esc(table)}"
            >
              DELETE
            </button>
          </div>

        </article>
      `;
    }).join("");
  }

  
  async function releaseArtwork(id) {
    const card = document.querySelector(`.admin-item[data-id="${CSS.escape(id)}"]`);
    const category = card?.querySelector(".release-category")?.value || "Painting";
    if (!confirm("Release this artwork now? Its original image will become visible on the public website.")) return;
    try {
      await ensureAdminUser();
      const { data: artwork, error: readError } = await db.from("artworks").select("id,title,image_path,original_image_path").eq("id", id).single();
      if (readError) throw readError;
      const original = await downloadPrivateOriginal(artwork.original_image_path);
      const newPublicPath = await createArtworkPublicVariant(original, "published");
      const { error: updateError } = await db.from("artworks").update({ category, display_status: "published", published: true, image_path: newPublicPath }).eq("id", id);
      if (updateError) { await removeStorageFiles([newPublicPath]); throw updateError; }
      await removeStorageFiles([artwork.image_path]);
      await refresh();
      alert(`"${artwork.title}" has been released under ${category}.`);
    } catch (error) { alert(`Release failed: ${error.message}`); }
  }

  async function moveArtworkToUpcoming(id) {
    if (!confirm("Move this artwork back to Upcoming Release? The public image will become a blurred preview.")) return;
    try {
      await ensureAdminUser();
      const { data: artwork, error: readError } = await db.from("artworks").select("id,title,image_path,original_image_path").eq("id", id).single();
      if (readError) throw readError;
      const original = await downloadPrivateOriginal(artwork.original_image_path);
      const newPublicPath = await createArtworkPublicVariant(original, "upcoming_release");
      const { error: updateError } = await db.from("artworks").update({ display_status: "upcoming_release", image_path: newPublicPath }).eq("id", id);
      if (updateError) { await removeStorageFiles([newPublicPath]); throw updateError; }
      await removeStorageFiles([artwork.image_path]);
      await refresh();
      alert(`"${artwork.title}" is now back in Upcoming Release.`);
    } catch (error) { alert(`Unable to move artwork: ${error.message}`); }
  }
  async function refresh() {
    await Promise.all([
      list("artworks", "#artworkAdminList"),
      list("stories", "#storyAdminList"),
      list("awards", "#awardAdminList"),
      loadInquiries()
    ]);
  }


  // =========================================
  // DELETE CONTENT
  // =========================================

  async function deleteItem(table, id) {
    if (!confirm("Are you sure you want to delete this item?")) {
      return;
    }

    try {
      if (table === "artworks") {
        const { data: photos, error: photoError } = await db
          .from("artwork_images")
          .select("image_path")
          .eq("artwork_id", id);

        if (photoError) throw photoError;

        const { data: behindPhotos, error: behindPhotoError } = await db
          .from("behind_canvas_images")
          .select("image_path")
          .eq("artwork_id", id);

        if (behindPhotoError) throw behindPhotoError;

        const { data: artwork, error: artworkError } = await db
          .from("artworks")
          .select("image_path, original_image_path")
          .eq("id", id)
          .single();

        if (artworkError) throw artworkError;

        const paths = [
          artwork?.image_path,
          ...(photos || []).map((photo) => photo.image_path),
          ...(behindPhotos || []).map((photo) => photo.image_path)
        ].filter(Boolean);

        const { error } = await db
          .from("artworks")
          .delete()
          .eq("id", id);

        if (error) throw error;

        await removeStorageFiles(paths);
        await removeOriginalFiles([artwork?.original_image_path]);

      } else {
        const { data: item, error: findError } = await db
          .from(table)
          .select("image_path")
          .eq("id", id)
          .maybeSingle();

        if (findError) throw findError;

        const { error } = await db
          .from(table)
          .delete()
          .eq("id", id);

        if (error) throw error;

        if (item?.image_path) {
          await removeStorageFiles([item.image_path]);
        }
      }

      await refresh();

    } catch (error) {
      alert(`Delete failed: ${error.message}`);
    }
  }

  // =========================================
  // SAVE CONTENT
  // =========================================

  async function saveItem() {
    const saveButton = $("#saveItem");

    setButtonLoading(saveButton, true);
    setStatus("#editorStatus", "Saving...");

    let pendingArtworkPublicPath = null;
    let pendingArtworkOriginalPath = null;
    let artworkAssetsCommitted = false;
    const oldArtworkPublicPath = currentItem?.image_path || null;
    const oldArtworkOriginalPath = currentItem?.original_image_path || null;

    try {
      await ensureAdminUser();

      const id = getValue("id");
      const title = getValue("title");

      if (!title) {
        throw new Error("Please enter a title.");
      }

      const table = currentKind;

      let payload = {
        title,
        published: isChecked("published")
      };

      if (currentKind === "artworks") {
        payload = {
          ...payload,

          category: getValue("category") || "Painting",
          display_status: getValue("display_status") || "published",

          year: getValue("artwork_year"),
          dimensions: getValue("dimensions"),
          medium: getValue("medium"),
          image_alt: getValue("image_alt"),
          description: getValue("artwork_description"),

          price: getValue("price"),
          current_holder: getValue("current_holder"),
          artwork_status: getValue("artwork_status"),

          youtube_url: getValue("youtube_url"),
          facebook_url: getValue("facebook_url"),
          instagram_url: getValue("instagram_url"),

          show_price: isChecked("show_price"),
          show_current_holder: isChecked("show_current_holder"),
          show_status: isChecked("show_status"),

          show_gallery: isChecked("show_gallery"),
          show_description: isChecked("show_description"),

          show_youtube: isChecked("show_youtube"),
          show_facebook: isChecked("show_facebook"),
          show_instagram: isChecked("show_instagram"),

          show_inquiry: isChecked("show_inquiry"),

          image_path: currentItem?.image_path || null,
          original_image_path: currentItem?.original_image_path || null
        };

        const mainImage = getField("artwork_image")?.files?.[0];
        const nextDisplayStatus = payload.display_status;

        if (mainImage) {
          const assets = await uploadArtworkImageAssets(mainImage, nextDisplayStatus);
          pendingArtworkPublicPath = assets.publicPath;
          pendingArtworkOriginalPath = assets.originalPath;
          payload.image_path = assets.publicPath;
          payload.original_image_path = assets.originalPath;
        } else if (currentItem?.original_image_path && currentItem.display_status !== nextDisplayStatus) {
          const original = await downloadPrivateOriginal(currentItem.original_image_path);
          pendingArtworkPublicPath = await createArtworkPublicVariant(original, nextDisplayStatus);
          payload.image_path = pendingArtworkPublicPath;
        } else if (nextDisplayStatus === "upcoming_release" && !currentItem?.original_image_path && currentItem?.image_path) {
          throw new Error("To secure this Upcoming Release image, re-upload its main artwork image. The website will then store a private original and a blurred public copy.");
        }

      } else if (currentKind === "stories") {
        payload = {
          ...payload,
          date_label: getValue("date_label"),
          body: getValue("body"),
          image_path: currentItem?.image_path || null
        };

        const storyImage = getField("story_image")?.files?.[0];

        if (storyImage) {
          payload.image_path = await upload(storyImage);
        }

      } else if (currentKind === "awards") {
        payload = {
          ...payload,
          organization: getValue("organization"),
          year: getValue("award_year"),
          recognition: getValue("recognition"),
          description: getValue("award_description")
        };
      }

      let savedItem;

      if (id) {
        const { data, error } = await db
          .from(table)
          .update(payload)
          .eq("id", id)
          .select()
          .single();

        if (error) throw error;

        savedItem = data;

      } else {
        const { data, error } = await db
          .from(table)
          .insert(payload)
          .select()
          .single();

        if (error) throw error;

        savedItem = data;
      }

      if (currentKind === "artworks") {
        artworkAssetsCommitted = true;
        if (pendingArtworkPublicPath && oldArtworkPublicPath && oldArtworkPublicPath !== pendingArtworkPublicPath) {
          await removeStorageFiles([oldArtworkPublicPath]);
        }
        if (pendingArtworkOriginalPath && oldArtworkOriginalPath && oldArtworkOriginalPath !== pendingArtworkOriginalPath) {
          await removeOriginalFiles([oldArtworkOriginalPath]);
        }
      }

      // Save additional artwork photos after the artwork exists.
      if (currentKind === "artworks") {
        const additionalFiles = getField("additional_images")?.files || [];
        if (additionalFiles.length) await saveAdditionalImages(savedItem.id, additionalFiles);

        const behindCanvasFiles = getField("behind_canvas_images")?.files || [];
        if (behindCanvasFiles.length) await saveBehindCanvasImages(savedItem.id, behindCanvasFiles);
      }

      currentItem = savedItem;

      await refresh();

      setStatus(
        "#editorStatus",
        "Saved successfully!",
        "success"
      );

      if (editorDialog?.open) {
        editorDialog.close();
      }

      editorForm?.reset();

    } catch (error) {
      if (currentKind === "artworks" && !artworkAssetsCommitted) {
        if (pendingArtworkPublicPath) await removeStorageFiles([pendingArtworkPublicPath]);
        if (pendingArtworkOriginalPath) await removeOriginalFiles([pendingArtworkOriginalPath]);
      }
      console.error("Save error:", error);

      setStatus(
        "#editorStatus",
        error.message || "Unable to save. Please try again.",
        "error"
      );

    } finally {
      setButtonLoading(saveButton, false, "SAVE");
    }
  }

  // =========================================
  // PROFILE
  // =========================================

  async function loadProfile() {
    const { data, error } = await db
      .from("site_profile")
      .select("*")
      .limit(1)
      .maybeSingle();

    if (error) {
      setStatus("#profileStatus", error.message, "error");
      return;
    }

    if (!data) return;

    setField("artist_name", data.artist_name || "");
    setField("hero_intro", data.hero_intro || "");
    setField("bio", data.bio || "");
  }

  async function loadSiteSettings() {
    const { data, error } = await db
      .from("site_profile")
      .select("show_behind_canvas")
      .limit(1)
      .maybeSingle();

    if (error) {
      setStatus("#siteSettingsStatus", error.message, "error");
      return;
    }

    const checkbox = $("#siteSettingsForm [name='show_behind_canvas']");
    if (checkbox) checkbox.checked = data?.show_behind_canvas !== false;
  }

  async function saveSiteSettings(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector('button[type="submit"]');
    setButtonLoading(button, true, "SAVE SETTINGS");
    setStatus("#siteSettingsStatus", "Saving settings...");

    try {
      await ensureAdminUser();
      const { data: existing, error: readError } = await db
        .from("site_profile")
        .select("id")
        .limit(1)
        .maybeSingle();
      if (readError) throw readError;

      const payload = {
        show_behind_canvas: form.elements.show_behind_canvas.checked
      };
      const result = existing?.id
        ? await db.from("site_profile").update(payload).eq("id", existing.id)
        : await db.from("site_profile").insert(payload);
      if (result.error) throw result.error;

      setStatus("#siteSettingsStatus", "Website settings saved successfully!", "success");
    } catch (error) {
      setStatus("#siteSettingsStatus", error.message || "Unable to save settings.", "error");
    } finally {
      setButtonLoading(button, false, "SAVE SETTINGS");
    }
  }

  async function saveProfile(event) {
    event.preventDefault();

    const form = event.currentTarget;
    const button = form.querySelector(
      'button[type="submit"], button:not([type])'
    );

    setButtonLoading(button, true, "SAVE PROFILE");
    setStatus("#profileStatus", "Saving profile...");

    try {
      await ensureAdminUser();

      const { data: existing, error: readError } = await db
        .from("site_profile")
        .select("id")
        .limit(1)
        .maybeSingle();

      if (readError) throw readError;

      const payload = {
        artist_name: form.elements.artist_name.value.trim(),
        hero_intro: form.elements.hero_intro.value.trim(),
        bio: form.elements.bio.value.trim()
      };

      let result;

      if (existing?.id) {
        result = await db
          .from("site_profile")
          .update(payload)
          .eq("id", existing.id);

      } else {
        result = await db
          .from("site_profile")
          .insert(payload);
      }

      if (result.error) throw result.error;

      setStatus(
        "#profileStatus",
        "Profile saved successfully!",
        "success"
      );

    } catch (error) {
      setStatus("#profileStatus", error.message, "error");

    } finally {
      setButtonLoading(button, false, "SAVE PROFILE");
    }
  }

  // =========================================
  // INQUIRIES
  // =========================================

  async function loadInquiries() {
    const container = $("#inquiryList");

    if (!container) return;

    container.innerHTML = '<p class="muted">Loading messages...</p>';

    const { data, error } = await db
      .from("inquiries")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      container.innerHTML =
        `<p class="form-status">${esc(error.message)}</p>`;
      return;
    }

    if (!data || data.length === 0) {
      container.innerHTML = '<p class="muted">No messages yet.</p>';
      return;
    }

    const unread = data.filter((item) => !item.is_read).length;
    const priority = data.filter((item) => item.is_priority).length;

    container.innerHTML = `
      <div class="inquiry-summary">
        <p><strong>${unread}</strong> unread messages</p>
        <p><strong>${priority}</strong> priority messages</p>
      </div>

      ${data.map((item) => `
        <article class="admin-item inquiry-item">

          <div class="admin-item-copy">
            <strong>${esc(item.name || "Visitor")}</strong>

            <p class="muted">
              ${esc(item.email || "")}
              · ${esc(formatDate(item.created_at))}
            </p>

            <p><strong>${esc(item.subject || "General Inquiry")}</strong></p>

            <p>${esc(item.message || "")}</p>

            <p class="muted">
              ${item.is_read ? "READ" : "UNREAD"}
              ${item.is_priority ? " · PRIORITY" : ""}
            </p>

            <div class="inquiry-actions">
              <button
                type="button"
                class="button button-outline inquiry-read"
                data-id="${esc(item.id)}"
                data-value="${!item.is_read}"
              >
                ${item.is_read ? "MARK UNREAD" : "MARK READ"}
              </button>

              <button
                type="button"
                class="button button-outline inquiry-priority"
                data-id="${esc(item.id)}"
                data-value="${!item.is_priority}"
              >
                ${item.is_priority ? "REMOVE PRIORITY" : "MARK PRIORITY"}
              </button>

              <button
                type="button"
                class="button button-outline inquiry-delete"
                data-id="${esc(item.id)}"
              >
                DELETE
              </button>

              <a
                class="button button-outline"
                href="mailto:${esc(item.email || "")}?subject=${encodeURIComponent("Re: " + (item.subject || "Your inquiry"))}"
              >
                REPLY
              </a>
            </div>
          </div>

        </article>
      `).join("")}
    `;
  }

  async function updateInquiry(id, changes) {
    const { error } = await db
      .from("inquiries")
      .update(changes)
      .eq("id", id);

    if (error) {
      alert(error.message);
      return;
    }

    await loadInquiries();
  }

  async function deleteInquiry(id) {
    if (!confirm("Permanently delete this message?")) return;

    const { error } = await db
      .from("inquiries")
      .delete()
      .eq("id", id);

    if (error) {
      alert(error.message);
      return;
    }

    await loadInquiries();
  }


  // =========================================
  // DASHBOARD
  // =========================================

  function showDashboard(user) {
    $("#loginPanel").hidden = true;
    $("#dashboard").hidden = false;

    $("#userEmail").textContent = user.email || "";

    refresh();
  }

  async function checkSession() {
    if (!db) {
      setStatus(
        "#loginStatus",
        "Supabase is not configured. Check config.js.",
        "error"
      );
      return;
    }

    const { data, error } = await db.auth.getSession();

    if (error) {
      setStatus("#loginStatus", error.message, "error");
      return;
    }

    if (data?.session?.user) {
      try {
        await ensureAdminUser();
        showDashboard(currentUser);
      } catch (error) {
        setStatus("#loginStatus", error.message, "error");
      }
    }
  }

  // =========================================
  // GOOGLE LOGIN
  // =========================================

  $("#googleLogin")?.addEventListener("click", async () => {
    if (!db) {
      setStatus("#loginStatus", "Supabase is not configured.", "error");
      return;
    }

    setStatus("#loginStatus", "Connecting to Google...");

    const { error } = await db.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: window.location.origin + window.location.pathname
      }
    });

    if (error) {
      setStatus("#loginStatus", error.message, "error");
    }
  });

  // =========================================
  // LOGOUT
  // =========================================

  $("#logoutBtn")?.addEventListener("click", async () => {
    if (!db) return;

    await db.auth.signOut();

    currentUser = null;

    $("#dashboard").hidden = true;
    $("#loginPanel").hidden = false;
  });


  // =========================================
  // TAB NAVIGATION
  // =========================================

  document.querySelectorAll(".admin-tabs [data-tab]").forEach((button) => {
    button.addEventListener("click", async () => {
      const tab = button.dataset.tab;

      document.querySelectorAll(".admin-tabs .tab").forEach((item) => {
        item.classList.toggle("active", item === button);
      });

      document.querySelectorAll(".tab-panel").forEach((panel) => {
        panel.hidden = panel.id !== `panel-${tab}`;
      });

      if (tab === "profile") {
        await loadProfile();
      }

      if (tab === "inquiries") {
        await loadInquiries();
      }

      if (tab === "site-settings") {
        await loadSiteSettings();
      }
    });
  });


  // =========================================
  // NEW CONTENT BUTTONS
  // =========================================

  $("#newArtwork")?.addEventListener("click", () => {
    setMode("artworks");
  });

  $("#newStory")?.addEventListener("click", () => {
    setMode("stories");
  });

  $("#newAward")?.addEventListener("click", () => {
    setMode("awards");
  });

  // =========================================
  // EDIT / DELETE BUTTONS
  // =========================================

  document.addEventListener("click", async (event) => {
    const editButton = event.target.closest(".edit-item");

    if (editButton) {
      const table = editButton.dataset.kind;
      const id = editButton.dataset.id;

      const { data, error } = await db
        .from(table)
        .select("*")
        .eq("id", id)
        .single();

      if (error) {
        alert(error.message);
        return;
      }

      setMode(table, data);
      return;
    }

    const releaseButton = event.target.closest(".release-artwork");
    if (releaseButton) {
      await releaseArtwork(releaseButton.dataset.id);
      return;
    }

    const upcomingButton = event.target.closest(".move-to-upcoming");
    if (upcomingButton) {
      await moveArtworkToUpcoming(upcomingButton.dataset.id);
      return;
    }

    const deleteButton = event.target.closest(".delete-item");

    if (deleteButton) {
      await deleteItem(
        deleteButton.dataset.kind,
        deleteButton.dataset.id
      );
      return;
    }

    const removePhotoButton = event.target.closest(".remove-artwork-image");

    if (removePhotoButton) {
      await deleteArtworkImage(
        removePhotoButton.dataset.imageId,
        removePhotoButton.dataset.imagePath
      );
      return;
    }

    const removeBehindCanvasButton = event.target.closest(".remove-behind-canvas-image");
    if (removeBehindCanvasButton) {
      await deleteBehindCanvasImage(removeBehindCanvasButton.dataset.imageId, removeBehindCanvasButton.dataset.imagePath);
      return;
    }

    const readButton = event.target.closest(".inquiry-read");

    if (readButton) {
      await updateInquiry(readButton.dataset.id, {
        is_read: readButton.dataset.value === "true"
      });
      return;
    }

    const priorityButton = event.target.closest(".inquiry-priority");

    if (priorityButton) {
      await updateInquiry(priorityButton.dataset.id, {
        is_priority: priorityButton.dataset.value === "true"
      });
      return;
    }

    const inquiryDeleteButton = event.target.closest(".inquiry-delete");

    if (inquiryDeleteButton) {
      await deleteInquiry(inquiryDeleteButton.dataset.id);
    }
  });

  // =========================================
  // EDITOR CLOSE HANDLING
  // =========================================

  $("#closeDialog")?.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();

    if (editorDialog?.open) {
      editorDialog.close();
    }
  });

  // Prevent accidental backdrop closing.
  editorDialog?.addEventListener("click", (event) => {
    if (event.target === editorDialog) {
      event.preventDefault();
      event.stopPropagation();
    }
  });

  // Prevent Escape-key closing.
  editorDialog?.addEventListener("cancel", (event) => {
    event.preventDefault();
  });

  // Prevent native form submission.
  // Saving is handled by the SAVE button click listener.
  editorForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    event.stopImmediatePropagation();
  });

  // =========================================
  // SAVE BUTTON
  // =========================================

  $("#saveItem")?.addEventListener("click", (event) => {
    event.preventDefault();
    saveItem();
  });

  // =========================================
  // PROFILE SAVE
  // =========================================

  $("#profileForm")?.addEventListener("submit", saveProfile);
  $("#siteSettingsForm")?.addEventListener("submit", saveSiteSettings);

  // =========================================
  // AUTH STATE CHANGES
  // =========================================

  if (db) {
    db.auth.onAuthStateChange(async (event, session) => {
      if (event === "SIGNED_OUT") {
        currentUser = null;

        $("#dashboard").hidden = true;
        $("#loginPanel").hidden = false;
      }

      if (
        event === "SIGNED_IN" &&
        session?.user &&
        !dashboardLoading
      ) {
        dashboardLoading = true;

        try {
          await ensureAdminUser();
          showDashboard(currentUser);
        } catch (error) {
          setStatus("#loginStatus", error.message, "error");
        } finally {
          dashboardLoading = false;
        }
      }
    });
  }

  // =========================================
  // START
  // =========================================

  checkSession();

})();
