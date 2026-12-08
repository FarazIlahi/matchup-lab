async function apiRequest(url, options = {}) {
  const response = await fetch(url, {
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    ...options
  });

  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.error || "The request could not be completed.");
  }

  return result;
}

async function getSignedInUser() {
  const result = await apiRequest("/api/auth/me");
  return result.user;
}

function showMessage(element, message, isError = false) {
  element.textContent = message;
  element.classList.toggle("error", isError);
}

document.addEventListener("DOMContentLoaded", async () => {
  const protectedPage = document.body.dataset.protected === "true";

  if (protectedPage) {
    try {
      const user = await getSignedInUser();
      document.querySelectorAll("[data-user-name]").forEach((element) => {
        element.textContent = user.username;
      });
      document.body.classList.remove("auth-pending");
    } catch {
      const returnTo = `${window.location.pathname}${window.location.search}`;
      window.location.replace(`/login.html?returnTo=${encodeURIComponent(returnTo)}`);
      return;
    }
  }

  const logoutButton = document.querySelector("[data-logout]");
  if (logoutButton) {
    logoutButton.addEventListener("click", async () => {
      try {
        await apiRequest("/api/auth/logout", { method: "POST" });
        window.location.assign("/");
      } catch (error) {
        const message = document.querySelector("[data-page-message]");
        if (message) showMessage(message, error.message, true);
      }
    });
  }
});

window.MatchupLab = { apiRequest, getSignedInUser, showMessage };
