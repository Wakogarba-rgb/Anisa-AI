
/* =====================================================
   ANISA AI — PROFILE ACCOUNT UI
   ===================================================== */

function updateAccountUI() {
  const name =
    currentUser?.user_metadata?.full_name ||
    currentUser?.email?.split("@")[0] ||
    "Welcome";

  const email = currentUser?.email || "";
  const avatarUrl = currentUser?.user_metadata?.avatar_url || "";

  const accountName = $("account-name");
  const accountStatus = $("account-status");
  const accountAvatar = $("account-avatar");
  const profileName = $("profile-name");
  const profileEmail = $("profile-email");
  const profileAvatar = $("profile-avatar");

  if (accountName) accountName.textContent = name;

  if (accountStatus) {
    accountStatus.textContent = currentUser
      ? email
      : "Guest account · Sign in";
  }

  if (accountAvatar) {
    if (avatarUrl) {
      accountAvatar.textContent = "";
      accountAvatar.style.backgroundImage =
        `url("${avatarUrl}")`;
      accountAvatar.style.backgroundSize = "cover";
      accountAvatar.style.backgroundPosition = "center";
      accountAvatar.style.backgroundRepeat = "no-repeat";
    } else {
      accountAvatar.style.backgroundImage = "none";
      accountAvatar.textContent = name.charAt(0).toUpperCase();
    }
  }

  if (profileName) profileName.textContent = name;
  if (profileEmail) profileEmail.textContent = email;

  if (profileAvatar) {
    if (profileAvatar.tagName === "IMG") {
      if (avatarUrl) {
        profileAvatar.src = avatarUrl;
        profileAvatar.hidden = false;
      } else {
        profileAvatar.removeAttribute("src");
        profileAvatar.hidden = true;
      }
    } else {
      profileAvatar.style.backgroundImage = avatarUrl
        ? `url("${avatarUrl}")`
        : "none";

      profileAvatar.style.backgroundSize = "cover";
      profileAvatar.style.backgroundPosition = "center";

      if (!avatarUrl) {
        profileAvatar.textContent =
          name.charAt(0).toUpperCase();
      } else {
        profileAvatar.textContent = "";
      }
    }
  }

  updateProfilePicturePreview();
}


/* =====================================================
   PROFILE PICTURE CONTROLS
   ===================================================== */

function createProfilePictureControls() {
  const profile = $("profile-details");

  if (!profile) {
    console.error("ANISA AI: #profile-details hin argamne.");
    return;
  }

  if ($("avatar-upload-area")) return;

  const area = document.createElement("div");
  area.id = "avatar-upload-area";

  area.style.cssText = `
    display:flex;
    flex-direction:column;
    align-items:center;
    gap:12px;
    padding:20px;
    margin:15px 0;
    border-radius:16px;
    background:rgba(120,90,180,0.08);
  `;

  const heading = document.createElement("h3");
  heading.textContent = "Suuraa Profile";
  heading.style.cssText = "margin:0;font-size:18px;";

  const preview = document.createElement("img");
  preview.id = "avatar-upload-preview";
  preview.alt = "Profile picture preview";

  preview.style.cssText = `
    width:120px;
    height:120px;
    border-radius:50%;
    object-fit:cover;
    background:#ddd;
    border:3px solid #8b65d6;
  `;

  const input = document.createElement("input");
  input.type = "file";
  input.id = "avatar-file-input";
  input.accept = "image/jpeg,image/png,image/webp";
  input.hidden = true;

  const choose = document.createElement("button");
  choose.type = "button";
  choose.className = "anisa-friends-btn";
  choose.textContent = "📷 Suuraa Jijjiiri";

  choose.addEventListener("click", () => input.click());

  const upload = document.createElement("button");
  upload.type = "button";
  upload.id = "avatar-upload-button";
  upload.className = "anisa-friends-btn";
  upload.textContent = "Suuraa Olkaa'i";

  upload.addEventListener("click", uploadProfilePicture);

  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "anisa-friends-btn danger";
  remove.textContent = "Suuraa Haqi";

  remove.addEventListener("click", removeProfilePicture);

  const status = document.createElement("p");
  status.id = "avatar-upload-status";
  status.style.cssText = `
    margin:5px 0;
    text-align:center;
    font-size:14px;
  `;

  input.addEventListener("change", () => {
    const file = input.files?.[0];

    if (!file) return;

    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp"
    ];

    if (!allowedTypes.includes(file.type)) {
      showStatus(
        status,
        "JPEG, PNG ykn WEBP qofa filadhu.",
        "error"
      );
      input.value = "";
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      showStatus(
        status,
        "Suuraan 5MB ol ta'uu hin qabu.",
        "error"
      );
      input.value = "";
      return;
    }

    if (preview.dataset.previewUrl) {
      URL.revokeObjectURL(preview.dataset.previewUrl);
    }

    const previewUrl = URL.createObjectURL(file);

    preview.src = previewUrl;
    preview.dataset.previewUrl = previewUrl;

    hideStatus(status);
  });

  area.append(
    heading,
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


/* =====================================================
   UPDATE PROFILE PICTURE PREVIEW
   ===================================================== */

function updateProfilePicturePreview() {
  const preview = $("avatar-upload-preview");

  if (!preview) return;

  const oldPreviewUrl = preview.dataset.previewUrl;

  if (oldPreviewUrl) {
    URL.revokeObjectURL(oldPreviewUrl);
    delete preview.dataset.previewUrl;
  }

  const avatarUrl =
    currentUser?.user_metadata?.avatar_url || "";

  if (avatarUrl) {
    preview.src = avatarUrl;
  } else {
    preview.removeAttribute("src");
  }
}


/* =====================================================
   UPLOAD PROFILE PICTURE
   ===================================================== */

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
    showStatus(
      status,
      "Dura suuraa filadhu.",
      "error"
    );
    return;
  }

  const allowedTypes = [
    "image/jpeg",
    "image/png",
    "image/webp"
  ];

  if (
    !allowedTypes.includes(file.type) ||
    file.size > 5 * 1024 * 1024
  ) {
    showStatus(
      status,
      "Suuraa sirrii hanga 5MB filadhu.",
      "error"
    );
    return;
  }

  button.disabled = true;
  button.textContent = "Olkaa'aa jira...";

  try {
    const extension = {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp"
    }[file.type];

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

    if (!publicData?.publicUrl) {
      throw new Error("URL suuraa argachuun hin danda'amne.");
    }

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

    const { data: userData, error: userError } =
      await supabaseClient.auth.getUser();

    if (userError) throw userError;

    currentUser = userData.user;

    updateAccountUI();

    if (typeof loadFriendsData === "function") {
      await loadFriendsData();
    }

    if (input) input.value = "";

    showStatus(
      status,
      "Suuraan profile kee milkaa'inaan olkaa'ameera!",
      "success"
    );

  } catch (error) {
    console.error("ANISA AI Avatar Upload:", error);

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


/* =====================================================
   REMOVE PROFILE PICTURE
   ===================================================== */

async function removeProfilePicture() {
  if (!supabaseClient || !currentUser) {
    alert("Dura account kee seeni.");
    return;
  }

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

    const { data: userData, error: userError } =
      await supabaseClient.auth.getUser();

    if (userError) throw userError;

    currentUser = userData.user;

    updateAccountUI();

    if (typeof loadFriendsData === "function") {
      await loadFriendsData();
    }

    const input = $("avatar-file-input");
    if (input) input.value = "";

    showStatus(
      status,
      "Suuraan profile haqameera.",
      "success"
    );

  } catch (error) {
    console.error("ANISA AI Avatar Removal:", error);

    showStatus(
      status,
      error.message || "Suuraa haquun hin milkoofne.",
      "error"
    );
  }
}
