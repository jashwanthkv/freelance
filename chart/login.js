const form = document.getElementById("academy-login-form");
const role = document.getElementById("account-role");
const destination = document.getElementById("role-destination");
const errorMessage = document.getElementById("sign-in-error");
const button = form.querySelector("button");

role.addEventListener("change", () => {
  if (role.value === "student") {
    destination.textContent = "Student Portal, Chart, Strategy Builder and Classroom";
  } else if (role.value === "admin") {
    destination.textContent = "Admin Portal, Rule Builder, Strategy Builder and Classroom";
  } else {
    destination.textContent = "Trainer Portal, Rule Builder, Strategy Builder and Classroom";
  }
});

form.addEventListener("submit", async event => {
  event.preventDefault();
  button.disabled = true;
  errorMessage.textContent = "";
  try {
    const response = await fetch("/api/classroom/login", {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify(Object.fromEntries(new FormData(form))),
    });
    if (!response.ok) {
      const payload = await response.json().catch(() => null);
      throw new Error(typeof payload?.detail === "string" ? payload.detail : "Sign-in failed. Try again.");
    }
    form.reset();
    location.replace("/");
  } catch (error) {
    errorMessage.textContent = error instanceof TypeError ? "Could not reach the academy. Try again." : error.message;
    button.disabled = false;
  }
});
