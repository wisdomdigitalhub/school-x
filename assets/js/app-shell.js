import {
  auth,
  onAuthStateChanged,
  signOut
} from "./firebase.js";

import {
  getSelectedSchool,
  schoolUrl,
  clearSelectedSchool
} from "./school-context.js";

const selectedSchool = getSelectedSchool();

function renderShell() {
  const mount = document.querySelector("[data-schoolx-shell]");
  if (!mount) return;

  const schoolLink = selectedSchool.schoolId
    ? `<a href="${schoolUrl("school-dashboard.html", selectedSchool)}">School Overview</a>`
    : "";

  mount.innerHTML = `
    <header class="topbar">
      <div class="wrap topbar-inner">
        <a class="brand" href="./dashboard.html">
          SCHOOL <span>X</span>
        </a>

        <nav class="toplinks" aria-label="Main navigation">
          <a href="./dashboard.html">My Workspaces</a>
          ${schoolLink}
          <a href="./school-setup.html">School Setup</a>
          <a href="./students.html">Students</a>
          <button type="button" id="schoolxSignOut" class="nav-signout">
            Sign out
          </button>
        </nav>
      </div>
    </header>
  `;

  document
    .getElementById("schoolxSignOut")
    ?.addEventListener("click", async () => {
      const button = document.getElementById("schoolxSignOut");

      if (button) {
        button.disabled = true;
        button.textContent = "Signing out…";
      }

      try {
        await signOut(auth);
      } finally {
        clearSelectedSchool();
        location.replace("./login.html");
      }
    });
}

renderShell();

export function requireAuthenticatedUser(callback) {
  return onAuthStateChanged(auth, user => {
    if (!user) {
      location.replace("./login.html");
      return;
    }

    callback(user);
  });
}


export function requireVerifiedUser(callback) {
  let redirecting = false;

  return onAuthStateChanged(auth, async (user) => {
    if (redirecting) return;

    if (!user) {
      location.replace("./login.html");
      return;
    }

    if (!user.emailVerified) {
      redirecting = true;

      try {
        await signOut(auth);
      } catch (error) {
        console.error("Could not sign out unverified account:", error);
      }

      location.replace("./login.html?verify=1");
      return;
    }

    callback(user);
  });
}

export async function secureSignOut() {
  try {
    await signOut(auth);
  } finally {
    clearSelectedSchool();
    location.replace("./login.html");
  }
}

if ("serviceWorker" in navigator && location.protocol === "https:") {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("./service-worker.js")
      .catch(error => {
        console.warn("SCHOOL X service worker registration failed:", error);
      });
  });
}
