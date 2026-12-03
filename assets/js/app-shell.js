
import { auth, onAuthStateChanged, signOut } from "./firebase.js";
import { getSelectedSchool, schoolUrl } from "./school-context.js";

const current = getSelectedSchool();
const mount = document.querySelector("[data-schoolx-shell]");
if (mount) {
  mount.innerHTML = `
    <header class="topbar"><div class="wrap topbar-inner">
      <a class="brand" href="./dashboard.html">SCHOOL <span>X</span></a>
      <nav class="toplinks">
        <a href="./dashboard.html">My Workspaces</a>
        ${current.schoolId ? `<a href="${schoolUrl("school-dashboard.html", current)}">School Overview</a>` : ""}
        <a href="./school-setup.html${current.schoolId ? `?schoolId=${encodeURIComponent(current.schoolId)}&schoolName=${encodeURIComponent(current.schoolName)}` : ""}">School Setup</a>
        <a href="./students.html${current.schoolId ? `?schoolId=${encodeURIComponent(current.schoolId)}&schoolName=${encodeURIComponent(current.schoolName)}` : ""}">Students</a>
        <button type="button" id="schoolxSignOut" class="nav-signout">Sign out</button>
      </nav>
    </div></header>`;
  document.getElementById("schoolxSignOut")?.addEventListener("click", async e => {
    e.preventDefault();
    await signOut(auth);
    location.replace("./login.html");
  });
}
export function requireVerifiedUser(callback) {
  return onAuthStateChanged(auth, user => {
    if (!user) { location.replace("./login.html"); return; }
    if (!user.emailVerified) { location.replace("./login.html?verify=1"); return; }
    callback(user);
  });
}

if ("serviceWorker" in navigator && location.protocol === "https:") { window.addEventListener("load", () => navigator.serviceWorker.register("./service-worker.js").catch(() => {})); }
