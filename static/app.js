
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

  if ($("profile-name")) {
    $("profile-name").textContent = currentUser ? name : "My Profile";
  }

  if ($("profile-email")) {
    $("profile-email").textContent = email;
  }

  const profileAvatar = $("profile-avatar");

  if (profileAvatar) {
    if (avatarUrl) {
      profileAvatar.src = avatarUrl;
      profileAvatar.hidden = false;
    } else {
      profileAvatar.removeAttribute("src");
      profileAvatar.hidden = true;
    }
  }

  const loginButton = $("auth-open");
  const profileButton = $("profile-open");
  const topProfileButton = $("profile-open-top");

  if (loginButton) {
    loginButton.hidden = !!currentUser;
  }

  if (profileButton) {
    profileButton.hidden = !currentUser;
  }

  if (topProfileButton) {
    topProfileButton.hidden = !currentUser;
  }

  updateProfilePicturePreview();
}
