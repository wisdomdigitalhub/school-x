export const API_BASE =
  "https://school-x-api.wisdomebubedaniel2009.workers.dev";

export class ApiError extends Error {
  constructor(message, status = 0, code = "API_ERROR", details = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export async function apiRequest(
  path,
  {
    user,
    method = "GET",
    body,
    headers = {},
    refreshToken = false,
    signal
  } = {}
) {
  if (!user) {
    throw new ApiError(
      "Your session has expired. Please sign in again.",
      401,
      "AUTH_REQUIRED"
    );
  }

  if (typeof path !== "string" || !path.startsWith("/")) {
    throw new ApiError(
      "Invalid API request path.",
      400,
      "INVALID_API_PATH"
    );
  }

  const token = await user.getIdToken(refreshToken);

  const requestHeaders = {
    Authorization: `Bearer ${token}`,
    Accept: "application/json",
    ...headers
  };

  const options = {
    method: String(method).toUpperCase(),
    headers: requestHeaders,
    signal
  };

  if (body !== undefined) {
    requestHeaders["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }

  let response;

  try {
    response = await fetch(`${API_BASE}${path}`, options);
  } catch (error) {
    if (error.name === "AbortError") throw error;

    throw new ApiError(
      "Unable to contact SCHOOL X. Check your internet connection.",
      0,
      "NETWORK_ERROR"
    );
  }

  let result;

  try {
    result = await response.json();
  } catch {
    throw new ApiError(
      `The server returned an unreadable response (${response.status}).`,
      response.status,
      "INVALID_SERVER_RESPONSE"
    );
  }

  if (!response.ok || result?.success === false) {
    throw new ApiError(
      result?.message ||
      result?.error ||
      `The request failed (${response.status}).`,
      response.status,
      result?.code || result?.error || "REQUEST_FAILED",
      result
    );
  }

  return result;
}
