function getReturnPath() {
  const requestedPath = new URLSearchParams(window.location.search).get("returnTo");

  if (requestedPath && requestedPath.startsWith("/") && !requestedPath.startsWith("//")) {
    return requestedPath;
  }

  return "/dashboard.html";
}

function connectAuthForm(formId, endpoint) {
  const form = document.getElementById(formId);
  if (!form) return;

  const message = document.getElementById("form-message");

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const submitButton = form.querySelector("button[type='submit']");
    submitButton.disabled = true;
    window.MatchupLab.showMessage(message, "Working...");

    try {
      const body = Object.fromEntries(new FormData(form).entries());
      await window.MatchupLab.apiRequest(`/api/auth/${endpoint}`, {
        method: "POST",
        body: JSON.stringify(body)
      });
      window.location.assign(getReturnPath());
    } catch (error) {
      window.MatchupLab.showMessage(message, error.message, true);
      submitButton.disabled = false;
    }
  });
}

connectAuthForm("login-form", "login");
connectAuthForm("signup-form", "signup");
