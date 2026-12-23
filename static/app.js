
function updateAccountUI() {
  const name =
    currentUser?.user_metadata?.full_name ||
    currentUser?.email?.split("@")[0] ||
    "Welcome";

  const email = currentUser?.email || "";
  const avatarUrl = currentUser?.user_metadata?.avatar_url || "";

  if ($("account-name")) {
    $("account-name").textContent = name;
  }

  if ($("account-status")) {
    $("account-status").textContent = currentUser
      ? email
      : "Guest account · Sign in";
  }

  if ($("account-avatar")) {
    const accountAvatar = $("account-avatar");

    if (avatarUrl) {
      accountAvatar.textContent = "";
      accountAvatar.style.backgroundImage = `url("${avatarUrl}")`;
      accountAvatar.style.backgroundSize = "cover";
      accountAvatar.style.backgroundPosition = "center";
    } else {
      accountAvatar.style.backgroundImage = "none";
      accountAvatar.textContent = name.charAt(0).toUpperCase();
    }
  }

  if ($("profile-name")) {
    $("profile-name").textContent = name;
  }

  if ($("profile-email")) {
    $("profile-email").textContent = email;
  }

  const avatar = $("profile-avatar");

  if (avatar) {
    if (avatarUrl) {
      avatar.src = avatarUrl;
      avatar.hidden = false;
    } else {
      avatar.removeAttribute("src");
      avatar.hidden = true;
    }
  }

  updateProfilePicturePreview();
}

/* =====================================================
   PROFILE PICTURE SYSTEM
   ===================================================== */

function createProfilePictureControls() {
  const profile = $("profile-details");

  if (!profile || $("avatar-upload-area")) return;

  const area = createElement("div", "");
  area.id = "avatar-upload-area";

  area.style.cssText =
    "display:flex;flex-direction:column;align-items:center;gap:12px;margin:15px 0;";

  const preview = document.createElement("img");
  preview.id = "avatar-upload-preview";
  preview.alt = "Profile picture";

  preview.style.cssText =
    "width:110px;height:110px;border-radius:50%;object-fit:cover;background:#eee;";

  const input = document.createElement("input");
  input.type = "file";
  input.id = "avatar-file-input";
  input.accept = "image/jpeg,image/png,image/webp";
  input.hidden = true;

  const choose = createElement(
    "button",
    "anisa-friends-btn",
    "📷 Suuraa Jijjiiri"
  );

  choose.type = "button";

  choose.addEventListener("click", () => input.click());

  const upload = createElement(
    "button",
    "anisa-friends-btn",
    "Suuraa Olkaa'i"
  );

  upload.type = "button";
  upload.id = "avatar-upload-button";

  upload.addEventListener("click", uploadProfilePicture);

  const remove = createElement(
    "button",
    "anisa-friends-btn danger",
    "Suuraa Haqi"
  );

  remove.type = "button";
  remove.addEventListener("click", removeProfilePicture);

  const status = createElement("p", "");
  status.id = "avatar-upload-status";

  input.addEventListener("change", () => {
    const file = input.files?.[0];

    if (!file) return;

    if (!file.type.startsWith("image/")) {
      showStatus(status, "Maaloo suuraa filadhu.", "error");
      input.value = "";
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      showStatus(status, "Suuraan 5MB ol ta'uu hin qabu.", "error");
      input.value = "";
      return;
    }

    const previewUrl = URL.createObjectURL(file);

    preview.src = previewUrl;
    preview.dataset.previewUrl = previewUrl;

    hideStatus(status);
  });

  area.append(
    preview,
    input,
    choose,
    upload,
    remove,
    status
  );

  profile.prepend(area);

  updateProfilePicturePreview();
}

function updateProfilePicturePreview() {
  const preview = $("avatar-upload-preview");

  if (!preview) return;

  const oldPreview = preview.dataset.previewUrl;

  if (oldPreview) {
    URL.revokeObjectURL(oldPreview);
    delete preview.dataset.previewUrl;
  }

  const url = currentUser?.user_metadata?.avatar_url;

  if (url) {
    preview.src = url;
  } else {
    preview.removeAttribute("src");
  }
}

async function uploadProfilePicture() {
  if (!supabaseClient || !currentUser) {
    alert("Dura account kee seeni.");
    return;
  }

  const input = $("avatar-file-input");
  const file = input?.files?.[0];
  const status = $("avatar-upload-status");
  const button = $("avatar-upload-button");

  if (!file) {
    showStatus(status, "Dura suuraa filadhu.", "error");
    return;
  }

  if (!file.type.startsWith("image/") ||
      file.size > 5 * 1024 * 1024) {
    showStatus(status, "Suuraa sirrii filadhu (hanga 5MB).", "error");
    return;
  }

  button.disabled = true;
  button.textContent = "Olkaa'aa jira...";

  try {
    const extension =
      file.type === "image/png" ? "png" :
      file.type === "image/webp" ? "webp" : "jpg";

    const filePath =
      `${currentUser.id}/${Date.now()}.${extension}`;

    const { error: uploadError } = await supabaseClient
      .storage
      .from("avatars")
      .upload(filePath, file, {
        contentType: file.type,
        upsert: false
      });

    if (uploadError) throw uploadError;

    const { data: publicData } = supabaseClient
      .storage
      .from("avatars")
      .getPublicUrl(filePath);

    const avatarUrl = publicData.publicUrl;

    const { error: authError } =
      await supabaseClient.auth.updateUser({
        data: {
          avatar_url: avatarUrl
        }
      });

    if (authError) throw authError;

    const { error: profileError } = await supabaseClient
      .from("profiles")
      .update({
        avatar_url: avatarUrl,
        updated_at: new Date().toISOString()
      })
      .eq("id", currentUser.id);

    if (profileError) throw profileError;

    const { data: userData } =
      await supabaseClient.auth.getUser();

    currentUser = userData.user;

    updateAccountUI();

    await loadFriendsData();

    showStatus(
      status,
      "Suuraan profile kee milkaa'inaan jijjiirameera!",
      "success"
    );

    input.value = "";

  } catch (error) {
    console.error("Avatar upload error:", error);

    showStatus(
      status,
      error.message || "Suuraa olkaa'uun hin milkoofne.",
      "error"
    );

  } finally {
    button.disabled = false;
    button.textContent = "Suuraa Olkaa'i";
  }
}

async function removeProfilePicture() {
  if (!supabaseClient || !currentUser) return;

  if (!confirm("Suuraa profile kee haquu barbaaddaa?")) {
    return;
  }

  const status = $("avatar-upload-status");

  try {
    const { error: authError } =
      await supabaseClient.auth.updateUser({
        data: {
          avatar_url: null
        }
      });

    if (authError) throw authError;

    const { error: profileError } = await supabaseClient
      .from("profiles")
      .update({
        avatar_url: null,
        updated_at: new Date().toISOString()
      })
      .eq("id", currentUser.id);

    if (profileError) throw profileError;

    const { data: userData } =
      await supabaseClient.auth.getUser();

    currentUser = userData.user;

    updateAccountUI();

    await loadFriendsData();

    showStatus(status, "Suuraan profile haqameera.", "success");

  } catch (error) {
    console.error("Avatar removal error:", error);

    showStatus(
      status,
      error.message || "Suuraa haquun hin milkoofne.",
      "error"
    );
  }
}
