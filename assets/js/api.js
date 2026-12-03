
export const API_BASE = "https://school-x-api.wisdomebubedaniel2009.workers.dev";

export async function apiRequest(path, { user, method = "GET", body } = {}) {
  if (!user) throw new Error("Your session has expired. Please sign in again.");
  const token = await user.getIdToken();
  const response = await fetch(`${API_BASE}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body !== undefined ? { "Content-Type": "application/json" } : {})
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {})
  });
  let result;
  try { result = await response.json(); }
  catch { throw new Error(`The server returned an unreadable response (${response.status}).`); }
  if (!response.ok || result?.success === false) {
    throw new Error(result?.message || result?.error || `Request failed (${response.status}).`);
  }
  return result;
}
