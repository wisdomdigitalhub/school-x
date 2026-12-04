
const SCHOOL_X_ORIGIN = "https://wisdomdigitalhub.github.io";
const PROJECT_ID = "school-x-7177b";
const API_VERSION = "1.12.0";

const SECURITY_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Cache-Control": "no-store"
};

let googleToken = null;
let googleTokenExpiry = 0;

/* =====================================================
   RESPONSE AND CORS
===================================================== */

function respond(data, status = 200, origin = null) {
  const headers = { ...SECURITY_HEADERS };

  if (origin === SCHOOL_X_ORIGIN) {
    headers["Access-Control-Allow-Origin"] = SCHOOL_X_ORIGIN;
    headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
    headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization";
    headers["Access-Control-Max-Age"] = "86400";
    headers["Vary"] = "Origin";
  }

  return new Response(JSON.stringify(data), {
    status,
    headers
  });
}

/* =====================================================
   ENCODING
===================================================== */

function base64UrlEncode(value) {
  const bytes = typeof value === "string"
    ? new TextEncoder().encode(value)
    : value;

  let binary = "";

  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }

  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function pemToArrayBuffer(pem) {
  const base64 = pem
    .replace(/-----BEGIN PRIVATE KEY-----/g, "")
    .replace(/-----END PRIVATE KEY-----/g, "")
    .replace(/\s/g, "");

  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);

  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  return bytes.buffer;
}

/* =====================================================
   GOOGLE SERVICE ACCOUNT ACCESS TOKEN
===================================================== */

async function getGoogleAccessToken(env) {
  if (googleToken && Date.now() < googleTokenExpiry) {
    return googleToken;
  }

  if (!env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    throw new Error("SERVICE_ACCOUNT_SECRET_MISSING");
  }

  let account;

  try {
    account = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_JSON);
  } catch {
    throw new Error("SERVICE_ACCOUNT_INVALID");
  }

  if (
    account.project_id !== PROJECT_ID ||
    !account.client_email ||
    !account.private_key
  ) {
    throw new Error("SERVICE_ACCOUNT_CONFIGURATION_INVALID");
  }

  const now = Math.floor(Date.now() / 1000);

  const header = base64UrlEncode(JSON.stringify({
    alg: "RS256",
    typ: "JWT"
  }));

  const claim = base64UrlEncode(JSON.stringify({
    iss: account.client_email,
    scope: "https://www.googleapis.com/auth/datastore",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600
  }));

  const unsigned = `${header}.${claim}`;

  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemToArrayBuffer(account.private_key),
    {
      name: "RSASSA-PKCS1-v1_5",
      hash: "SHA-256"
    },
    false,
    ["sign"]
  );

  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key,
    new TextEncoder().encode(unsigned)
  );

  const assertion =
    `${unsigned}.${base64UrlEncode(new Uint8Array(signature))}`;

  const response = await fetch(
    "https://oauth2.googleapis.com/token",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion
      })
    }
  );

  if (!response.ok) {
    console.error("Google token request failed:", response.status);
    throw new Error("GOOGLE_TOKEN_REQUEST_FAILED");
  }

  const result = await response.json();

  if (!result.access_token) {
    throw new Error("GOOGLE_ACCESS_TOKEN_MISSING");
  }

  googleToken = result.access_token;
  googleTokenExpiry =
    Date.now() + Math.max(60, result.expires_in - 60) * 1000;

  return googleToken;
}


/* =====================================================
   CLOUDINARY SIGNED UPLOAD SUPPORT
   Secrets remain in Cloudflare Worker environment only.
===================================================== */

function bytesToHex(bytes) {
  return Array.from(new Uint8Array(bytes))
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function cloudinarySignature(parameters, apiSecret) {
  const canonical = Object.keys(parameters)
    .filter(key => parameters[key] !== undefined && parameters[key] !== null && parameters[key] !== "")
    .sort()
    .map(key => `${key}=${parameters[key]}`)
    .join("&");

  const input = new TextEncoder().encode(canonical + apiSecret);
  const digest = await crypto.subtle.digest("SHA-1", input);
  return bytesToHex(digest);
}

async function authorizeCloudinaryAsset(user, schoolId, assetType, env) {
  if (!/^[a-zA-Z0-9_-]{8,100}$/.test(schoolId)) throw new Error("INVALID_SCHOOL_ID");
  const school = await readDocument(env, `schools/${encodeURIComponent(schoolId)}`);
  if (!school || stringField(school, "status") !== "active") throw new Error("SCHOOL_NOT_FOUND");
  const member = await readDocument(env, `schools/${encodeURIComponent(schoolId)}/members/${encodeURIComponent(user.uid)}`);
  if (!member || stringField(member, "status") !== "active") throw new Error("SCHOOL_ACCESS_DENIED");
  const role = stringField(member, "role");
  const adminRoles = ["school_owner", "school_admin"];
  const teacherRoles = ["teacher"];
  if (assetType === "school-logo") {
    if (!adminRoles.includes(role)) throw new Error("MEDIA_UPLOAD_PERMISSION_DENIED");
    return { folder: `school-x/${schoolId}/school-logos`, deliveryType: "upload" };
  }
  if (assetType === "teacher-signature") {
    if (![...adminRoles, ...teacherRoles].includes(role)) throw new Error("MEDIA_UPLOAD_PERMISSION_DENIED");
    return { folder: `school-x/${schoolId}/teacher-signatures/${user.uid}`, deliveryType: "authenticated" };
  }
  if (assetType === "official-signature") {
    if (!adminRoles.includes(role)) throw new Error("MEDIA_UPLOAD_PERMISSION_DENIED");
    return { folder: `school-x/${schoolId}/official-signatures`, deliveryType: "authenticated" };
  }
  throw new Error("UNSUPPORTED_MEDIA_ASSET_TYPE");
}

async function completeCloudinaryUpload(user, input, env) {
  if (!env.CLOUDINARY_CLOUD_NAME || !env.CLOUDINARY_API_KEY || !env.CLOUDINARY_API_SECRET) {
    throw new Error("CLOUDINARY_CONFIGURATION_MISSING");
  }
  const schoolId = textInput(input.schoolId, 100);
  const assetType = textInput(input.assetType, 40);
  const publicId = textInput(input.publicId, 220);
  const authorization = await authorizeCloudinaryAsset(user, schoolId, assetType, env);
  const expectedPrefix = `${assetType.replace(/-/g, "_")}_`;
  if (!publicId || publicId.includes("..") || publicId.startsWith("/") || !publicId.split("/").pop().startsWith(expectedPrefix)) {
    throw new Error("INVALID_PUBLIC_ID");
  }
  const encodedPublicId = publicId.split("/").map(encodeURIComponent).join("/");
  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(env.CLOUDINARY_CLOUD_NAME)}/resources/image/${authorization.deliveryType}/${encodedPublicId}`;
  const cloudinaryResponse = await fetch(endpoint, {
    method: "GET",
    headers: { Authorization: `Basic ${btoa(`${env.CLOUDINARY_API_KEY}:${env.CLOUDINARY_API_SECRET}`)}` }
  });
  if (cloudinaryResponse.status === 404) throw new Error("CLOUDINARY_ASSET_NOT_FOUND");
  if (!cloudinaryResponse.ok) {
    console.error("Cloudinary asset verification failed:", cloudinaryResponse.status);
    throw new Error("CLOUDINARY_ASSET_VERIFICATION_FAILED");
  }
  const asset = await cloudinaryResponse.json();
  const allowedFormats = ["jpg", "jpeg", "png", "webp"];
  // Cloudinary returns `folder` in legacy fixed-folder mode and `asset_folder`
  // in dynamic-folder mode. Accept either field, but require an exact match.
  const verifiedFolder = typeof asset.asset_folder === "string" && asset.asset_folder
    ? asset.asset_folder
    : asset.folder;
  const scopeMismatch = {
    resourceType: asset.resource_type !== "image",
    deliveryType: asset.type !== authorization.deliveryType,
    folder: verifiedFolder !== authorization.folder,
    publicId: asset.public_id !== publicId
  };
  if (Object.values(scopeMismatch).some(Boolean)) {
    console.error("Cloudinary asset scope verification mismatch:", {
      mismatches: Object.keys(scopeMismatch).filter(key => scopeMismatch[key]),
      folderField: asset.asset_folder ? "asset_folder" : (asset.folder ? "folder" : "missing")
    });
    throw new Error("CLOUDINARY_ASSET_SCOPE_MISMATCH");
  }
  if (!allowedFormats.includes(String(asset.format || "").toLowerCase())) throw new Error("UNSUPPORTED_MEDIA_FORMAT");
  if (!Number.isFinite(asset.bytes) || asset.bytes <= 0 || asset.bytes > 5 * 1024 * 1024) throw new Error("MEDIA_FILE_SIZE_EXCEEDED");

  const now = new Date().toISOString();
  const assetId = crypto.randomUUID();
  const record = {
    id: assetId,
    schoolId,
    assetType,
    publicId: asset.public_id,
    assetId: asset.asset_id || "",
    resourceType: asset.resource_type,
    deliveryType: asset.type,
    folder: verifiedFolder,
    format: asset.format,
    bytes: asset.bytes,
    width: Number(asset.width) || 0,
    height: Number(asset.height) || 0,
    version: Number(asset.version) || 0,
    createdByUid: user.uid,
    createdAt: now,
    status: "active"
  };
  const documentPath = `projects/${PROJECT_ID}/databases/(default)/documents/schools/${encodeURIComponent(schoolId)}/mediaAssets/${assetId}`;
  const auditId = crypto.randomUUID();
  const auditPath = `projects/${PROJECT_ID}/databases/(default)/documents/schools/${encodeURIComponent(schoolId)}/auditLogs/${auditId}`;
  const audit = { id: auditId, schoolId, actorUid: user.uid, action: "media_upload_verified", module: "mediaAssets", recordId: assetId, assetType, createdAt: now };
  const write = await firestoreRequest(env, "documents:commit", {
    method: "POST",
    body: JSON.stringify({ writes: [
      { update: { name: documentPath, fields: academicFields(record) }, currentDocument: { exists: false } },
      { update: { name: auditPath, fields: academicFields(audit) }, currentDocument: { exists: false } }
    ] })
  });
  if (!write.ok) throw new Error("MEDIA_METADATA_SAVE_FAILED");
  return { asset: record, message: "Upload verified and asset metadata saved." };
}

async function createCloudinaryUploadSignature(user, input, env) {
  if (!env.CLOUDINARY_CLOUD_NAME || !env.CLOUDINARY_API_KEY || !env.CLOUDINARY_API_SECRET) {
    throw new Error("CLOUDINARY_CONFIGURATION_MISSING");
  }

  const schoolId = textInput(input.schoolId, 100);
  const assetType = textInput(input.assetType, 40);
  if (!/^[a-zA-Z0-9_-]{8,100}$/.test(schoolId)) throw new Error("INVALID_SCHOOL_ID");

  const authorization = await authorizeCloudinaryAsset(user, schoolId, assetType, env);
  const { folder, deliveryType } = authorization;

  const timestamp = Math.floor(Date.now() / 1000);
  const randomId = crypto.randomUUID().replace(/-/g, "");
  const publicId = `${assetType.replace(/-/g, "_")}_${randomId}`;
  const parameters = {
    folder,
    overwrite: "false",
    public_id: publicId,
    timestamp: String(timestamp),
    type: deliveryType
  };
  const signature = await cloudinarySignature(parameters, env.CLOUDINARY_API_SECRET);

  return {
    cloudName: env.CLOUDINARY_CLOUD_NAME,
    apiKey: env.CLOUDINARY_API_KEY,
    timestamp,
    signature,
    folder,
    publicId,
    deliveryType,
    uploadUrl: `https://api.cloudinary.com/v1_1/${encodeURIComponent(env.CLOUDINARY_CLOUD_NAME)}/image/upload`,
    assetType,
    schoolId,
    signatureValiditySeconds: 3600,
    allowedFormats: ["jpg", "jpeg", "png", "webp"],
    maxBytes: 5 * 1024 * 1024
  };
}

/* =====================================================
   FIREBASE AUTHENTICATION
===================================================== */

async function verifyFirebaseUser(idToken, env) {
  if (!env.FIREBASE_WEB_API_KEY) {
    throw new Error("FIREBASE_WEB_API_KEY_MISSING");
  }

  const response = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(env.FIREBASE_WEB_API_KEY)}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ idToken })
    }
  );

  if (!response.ok) return null;

  const result = await response.json();
  const user = result.users?.[0];

  if (
    !user ||
    !user.localId ||
    user.emailVerified !== true ||
    user.disabled === true
  ) {
    return null;
  }

  return {
    uid: user.localId,
    email: user.email || null
  };
}

async function getAuthenticatedUser(request, env) {
  const authorization = request.headers.get("Authorization") || "";

  if (!authorization.startsWith("Bearer ")) {
    return null;
  }

  const token = authorization.slice(7).trim();

  if (!token || token.length > 10000) {
    return null;
  }

  return verifyFirebaseUser(token, env);
}


/* =====================================================
   SCHOOL ID LOGIN
   Login ID index: schoolLoginIds/{normalizedSchoolId}
   Fields: uid, email, schoolId, status ("active")
   This index is written only by trusted account-provisioning code.
===================================================== */

function normalizeSchoolLoginId(value) {
  return String(value || "").trim().toUpperCase().replace(/\s+/g, "");
}

async function createFirebaseCustomToken(uid, additionalClaims, env) {
  let account;
  try {
    account = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_JSON || "{}");
  } catch {
    throw new Error("SERVICE_ACCOUNT_INVALID");
  }
  if (!account.client_email || !account.private_key) {
    throw new Error("SERVICE_ACCOUNT_CONFIGURATION_INVALID");
  }

  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = base64UrlEncode(JSON.stringify({
    iss: account.client_email,
    sub: account.client_email,
    aud: "https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit",
    iat: now,
    exp: now + 3600,
    uid,
    claims: additionalClaims || {}
  }));
  const unsigned = `${header}.${claim}`;
  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemToArrayBuffer(account.private_key),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key,
    new TextEncoder().encode(unsigned)
  );
  return `${unsigned}.${base64UrlEncode(new Uint8Array(signature))}`;
}

async function signInUsingSchoolId(input, env) {
  const schoolLoginId = normalizeSchoolLoginId(input.identifier);
  const password = typeof input.password === "string" ? input.password : "";

  if (!/^[A-Z0-9][A-Z0-9_-]{3,39}$/.test(schoolLoginId)) {
    throw new Error("INVALID_SCHOOL_LOGIN_ID");
  }
  if (password.length < 1 || password.length > 256) {
    throw new Error("INVALID_LOGIN_CREDENTIALS");
  }
  if (!env.FIREBASE_WEB_API_KEY) throw new Error("FIREBASE_WEB_API_KEY_MISSING");

  // This document is a private lookup index. It must never be readable by browsers.
  const identity = await readDocument(env, `schoolLoginIds/${encodeURIComponent(schoolLoginId)}`);
  if (!identity || stringField(identity, "status") !== "active") {
    throw new Error("INVALID_LOGIN_CREDENTIALS");
  }

  const uid = stringField(identity, "uid");
  const email = stringField(identity, "email").trim().toLowerCase();
  const schoolId = stringField(identity, "schoolId");
  if (!uid || !email || !schoolId) throw new Error("INVALID_LOGIN_CREDENTIALS");

  const school = await readDocument(env, `schools/${encodeURIComponent(schoolId)}`);
  if (!school || stringField(school, "status") !== "active") {
    throw new Error("INVALID_LOGIN_CREDENTIALS");
  }

  const member = await readDocument(
    env,
    `schools/${encodeURIComponent(schoolId)}/members/${encodeURIComponent(uid)}`
  );
  if (!member || stringField(member, "status") !== "active") {
    throw new Error("INVALID_LOGIN_CREDENTIALS");
  }

  // Verify the password with Firebase Identity Toolkit. Never compare or store passwords here.
  const response = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(env.FIREBASE_WEB_API_KEY)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, returnSecureToken: true })
    }
  );
  if (!response.ok) throw new Error("INVALID_LOGIN_CREDENTIALS");

  const authResult = await response.json();
  if (
    authResult.localId !== uid ||
    authResult.emailVerified !== true ||
    !authResult.idToken
  ) {
    throw new Error("INVALID_LOGIN_CREDENTIALS");
  }

  const role = stringField(member, "role");
  const customToken = await createFirebaseCustomToken(uid, {
    schoolId,
    schoolRole: role,
    schoolLoginId
  }, env);

  return { customToken };
}

/* =====================================================
   FIRESTORE CONNECTION
===================================================== */

async function firestoreRequest(env, path, options = {}) {
  const token = await getGoogleAccessToken(env);

  const base =
    `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)`;

  const endpoint = path === "documents:commit"
    ? `${base}/documents:commit`
    : `${base}/documents/${path}`;

  return fetch(endpoint, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });
}

function stringField(document, field) {
  return document?.fields?.[field]?.stringValue || "";
}

function booleanField(document, field) {
  return document?.fields?.[field]?.booleanValue;
}

async function readDocument(env, path) {
  const response = await firestoreRequest(env, path, {
    method: "GET"
  });

  if (response.status === 404) {
    return null;
  }

  if (!response.ok) {
    const body = await response.text();

    console.error("Firestore document read failed:", JSON.stringify({
      status: response.status,
      path,
      body: body.slice(0, 2000)
    }));

    throw new Error("FIRESTORE_READ_FAILED");
  }

  return response.json();
}

async function getPlatformSettings(env) {
  const settings = await readDocument(env, "platform/settings");

  if (!settings) {
    throw new Error("PLATFORM_SETTINGS_NOT_FOUND");
  }

  return settings;
}

async function checkFirestore(env) {
  const settings = await readDocument(env, "platform/settings");

  return {
    connected: true,
    documentExists: !!settings
  };
}

/* =====================================================
   FIRESTORE VALUE HELPERS
===================================================== */

function decodeFirestoreValue(value) {
  if (!value) return null;

  if (Object.prototype.hasOwnProperty.call(value, "stringValue")) {
    return value.stringValue;
  }

  if (Object.prototype.hasOwnProperty.call(value, "booleanValue")) {
    return value.booleanValue;
  }

  if (Object.prototype.hasOwnProperty.call(value, "integerValue")) {
    return Number(value.integerValue);
  }

  if (Object.prototype.hasOwnProperty.call(value, "doubleValue")) {
    return value.doubleValue;
  }

  if (Object.prototype.hasOwnProperty.call(value, "timestampValue")) {
    return value.timestampValue;
  }

  if (value.arrayValue) {
    return (value.arrayValue.values || []).map(decodeFirestoreValue);
  }

  if (value.mapValue) {
    return decodeFirestoreFields(value.mapValue.fields || {});
  }

  return null;
}

function decodeFirestoreFields(fields = {}) {
  const output = {};

  for (const [key, value] of Object.entries(fields)) {
    output[key] = decodeFirestoreValue(value);
  }

  return output;
}

function textInput(value, maxLength = 200) {
  return typeof value === "string"
    ? value.trim().slice(0, maxLength)
    : "";
}

/* =====================================================
   SCHOOL MEMBERSHIP AND SETUP ACCESS
===================================================== */

async function getSchoolSetupAccess(user, schoolId, env) {
  if (!/^[a-zA-Z0-9_-]{8,100}$/.test(schoolId)) {
    throw new Error("INVALID_SCHOOL_ID");
  }

  const safeSchoolId = encodeURIComponent(schoolId);
  const safeUid = encodeURIComponent(user.uid);

  const school = await readDocument(
    env,
    `schools/${safeSchoolId}`
  );

  if (!school || stringField(school, "status") !== "active") {
    throw new Error("SCHOOL_NOT_FOUND");
  }

  const member = await readDocument(
    env,
    `schools/${safeSchoolId}/members/${safeUid}`
  );

  if (
    !member ||
    stringField(member, "status") !== "active"
  ) {
    throw new Error("SCHOOL_ACCESS_DENIED");
  }

  const role = stringField(member, "role");

  if (!["school_owner", "school_admin"].includes(role)) {
    throw new Error("SCHOOL_SETUP_PERMISSION_DENIED");
  }

  return { school, member, role };
}

/* =====================================================
   STUDENT ACCESS CONTROL
===================================================== */

async function getStudentAccess(user, schoolId, env, action = "read") {
  if (!/^[a-zA-Z0-9_-]{8,100}$/.test(schoolId)) {
    throw new Error("INVALID_SCHOOL_ID");
  }

  const safeSchoolId = encodeURIComponent(schoolId);
  const safeUid = encodeURIComponent(user.uid);

  const school = await readDocument(
    env,
    `schools/${safeSchoolId}`
  );

  if (!school || stringField(school, "status") !== "active") {
    throw new Error("SCHOOL_NOT_FOUND");
  }

  const member = await readDocument(
    env,
    `schools/${safeSchoolId}/members/${safeUid}`
  );

  if (
    !member ||
    stringField(member, "status") !== "active"
  ) {
    throw new Error("SCHOOL_ACCESS_DENIED");
  }

  const role = stringField(member, "role");

  const readRoles = [
    "school_owner",
    "school_admin",
    "registrar",
    "teacher"
  ];

  const writeRoles = [
    "school_owner",
    "school_admin",
    "registrar"
  ];

  if (
    action === "write" &&
    !writeRoles.includes(role)
  ) {
    throw new Error("STUDENT_WRITE_PERMISSION_DENIED");
  }

  if (
    action === "read" &&
    !readRoles.includes(role)
  ) {
    throw new Error("STUDENT_READ_PERMISSION_DENIED");
  }

  return { school, member, role };
}

/* =====================================================
   SCHOOL SETUP VALIDATION
===================================================== */

function validateSchoolSetup(input) {
  const schoolId = textInput(input.schoolId, 100);
  const phone = textInput(input.phone, 30);
  const email = textInput(input.email, 120);
  const website = textInput(input.website, 180);
  const address = textInput(input.address, 250);
  const city = textInput(input.city, 100);
  const state = textInput(input.state, 100);
  const country = textInput(input.country, 100);
  const ownershipType = textInput(input.ownershipType, 50);
  const description = textInput(input.description, 1000);
  const academicYear = textInput(input.academicYear, 30);
  const currency = textInput(input.currency, 10) || "NGN";

  if (!schoolId) throw new Error("SCHOOL_ID_REQUIRED");
  if (phone.length < 7) throw new Error("INVALID_SCHOOL_PHONE");

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("INVALID_SCHOOL_EMAIL");
  }

  if (address.length < 5) throw new Error("INVALID_SCHOOL_ADDRESS");
  if (city.length < 2) throw new Error("INVALID_SCHOOL_CITY");
  if (state.length < 2) throw new Error("INVALID_SCHOOL_STATE");
  if (country.length < 2) throw new Error("INVALID_SCHOOL_COUNTRY");

  if (!["public", "private", "mission", "government", "other"].includes(ownershipType)) {
    throw new Error("INVALID_OWNERSHIP_TYPE");
  }

  if (academicYear.length < 4) {
    throw new Error("INVALID_ACADEMIC_YEAR");
  }

  if (!/^[A-Z]{3,10}$/.test(currency)) {
    throw new Error("INVALID_CURRENCY");
  }

  if (website && !/^https?:\/\/.+/i.test(website)) {
    throw new Error("INVALID_SCHOOL_WEBSITE");
  }

  const educationLevels = Array.isArray(input.educationLevels)
    ? [...new Set(
        input.educationLevels
          .map(value => textInput(value, 60))
          .filter(Boolean)
      )]
    : [];

  if (educationLevels.length > 20) {
    throw new Error("TOO_MANY_EDUCATION_LEVELS");
  }

  if (
    !Array.isArray(input.academicPeriods) ||
    input.academicPeriods.length < 1 ||
    input.academicPeriods.length > 4
  ) {
    throw new Error("INVALID_ACADEMIC_PERIODS");
  }

  const academicPeriods = input.academicPeriods.map(period => {
    const name = textInput(period?.name, 50);
    const startDate = textInput(period?.startDate, 10);
    const endDate = textInput(period?.endDate, 10);

    if (
      !name ||
      !/^\d{4}-\d{2}-\d{2}$/.test(startDate) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(endDate) ||
      startDate > endDate
    ) {
      throw new Error("INVALID_ACADEMIC_PERIOD");
    }

    return { name, startDate, endDate };
  });

  return {
    schoolId,
    phone,
    email,
    website,
    address,
    city,
    state,
    country,
    ownershipType,
    description,
    academicYear,
    currency,
    educationLevels,
    academicPeriods
  };
}

/* =====================================================
   SAVE SCHOOL SETUP
===================================================== */

async function saveSchoolSetup(user, input, env) {
  const setup = validateSchoolSetup(input);

  const { school } = await getSchoolSetupAccess(
    user,
    setup.schoolId,
    env
  );

  const now = new Date().toISOString();

  const fields = {
    contactPhone: { stringValue: setup.phone },
    contactEmail: { stringValue: setup.email },
    address: { stringValue: setup.address },
    city: { stringValue: setup.city },
    state: { stringValue: setup.state },
    country: { stringValue: setup.country },
    ownershipType: { stringValue: setup.ownershipType },
    schoolDescription: { stringValue: setup.description },
    academicYear: { stringValue: setup.academicYear },
    currency: { stringValue: setup.currency },

    educationLevels: {
      arrayValue: {
        values: setup.educationLevels.map(value => ({
          stringValue: value
        }))
      }
    },

    academicPeriods: {
      arrayValue: {
        values: setup.academicPeriods.map(period => ({
          mapValue: {
            fields: {
              name: { stringValue: period.name },
              startDate: { stringValue: period.startDate },
              endDate: { stringValue: period.endDate }
            }
          }
        }))
      }
    },

    setupCompleted: { booleanValue: true },
    updatedAt: { timestampValue: now }
  };

  if (setup.website) {
    fields.website = { stringValue: setup.website };
  }

  const updateMask = new URLSearchParams();

  for (const field of Object.keys(fields)) {
    updateMask.append("updateMask.fieldPaths", field);
  }

  const response = await firestoreRequest(
    env,
    `schools/${encodeURIComponent(setup.schoolId)}?${updateMask.toString()}`,
    {
      method: "PATCH",
      body: JSON.stringify({ fields })
    }
  );

  if (!response.ok) {
    const body = await response.text();

    console.error("School setup save failed:", JSON.stringify({
      status: response.status,
      body: body.slice(0, 3000)
    }));

    throw new Error("SCHOOL_SETUP_SAVE_FAILED");
  }

  return {
    schoolId: setup.schoolId,
    schoolName: stringField(school, "schoolName"),
    setupCompleted: true,
    updatedAt: now
  };
}

/* =====================================================
   READ SCHOOL SETUP
===================================================== */

async function readSchoolSetup(user, schoolId, env) {
  const { school, role } = await getSchoolSetupAccess(
    user,
    schoolId,
    env
  );

  return {
    schoolId,
    schoolName: stringField(school, "schoolName"),
    institutionType: stringField(school, "institutionType"),
    setupCompleted: booleanField(school, "setupCompleted") === true,
    role,
    profile: decodeFirestoreFields(school.fields || {})
  };
}

/* =====================================================
   SCHOOL DIRECTORY
===================================================== */

async function listUserSchools(user, env) {
  const collection =
    `users/${encodeURIComponent(user.uid)}/schoolMemberships`;

  const memberships = [];
  let pageToken = "";

  for (let page = 0; page < 10; page++) {
    const params = new URLSearchParams({
      pageSize: "100"
    });

    if (pageToken) params.set("pageToken", pageToken);

    const response = await firestoreRequest(
      env,
      `${collection}?${params.toString()}`,
      { method: "GET" }
    );

    if (!response.ok) {
      const body = await response.text();

      console.error("School directory listing failed:", JSON.stringify({
        status: response.status,
        body: body.slice(0, 2000)
      }));

      throw new Error("SCHOOL_DIRECTORY_READ_FAILED");
    }

    const result = await response.json();

    memberships.push(...(result.documents || []));
    pageToken = result.nextPageToken || "";

    if (!pageToken) break;
  }

  const schools = [];

  for (const membership of memberships) {
    const schoolId =
      stringField(membership, "schoolId") ||
      membership.name?.split("/").pop();

    if (!schoolId || stringField(membership, "status") !== "active") {
      continue;
    }

    const safeSchoolId = encodeURIComponent(schoolId);
    const safeUid = encodeURIComponent(user.uid);

    const school = await readDocument(
      env,
      `schools/${safeSchoolId}`
    );

    if (!school) continue;

    const member = await readDocument(
      env,
      `schools/${safeSchoolId}/members/${safeUid}`
    );

    if (!member) continue;

    if (
      stringField(school, "status") !== "active" ||
      stringField(member, "status") !== "active"
    ) {
      continue;
    }

    schools.push({
      schoolId,
      schoolName: stringField(school, "schoolName"),
      institutionType: stringField(school, "institutionType"),
      country: stringField(school, "country"),
      state: stringField(school, "state") || null,
      role: stringField(member, "role"),
      status: stringField(school, "status"),
      subscriptionPlan: stringField(school, "subscriptionPlan") || "free",
      setupCompleted: booleanField(school, "setupCompleted") === true,
      createdAt: school.fields?.createdAt?.timestampValue || null
    });
  }

  return schools;
}

/* =====================================================
   CREATE SCHOOL WORKSPACE
===================================================== */

async function createSchoolWorkspace(user, input, env) {
  const settings = await getPlatformSettings(env);

  if (
    booleanField(settings, "registrationEnabled") !== true ||
    booleanField(settings, "maintenanceMode") !== false ||
    stringField(settings, "platformStatus") !== "active"
  ) {
    throw new Error("SCHOOL_REGISTRATION_UNAVAILABLE");
  }

  const schoolName = textInput(input.schoolName, 120);

  const allowedTypes = [
    "nursery_primary_secondary",
    "higher_education",
    "vocational_training",
    "other"
  ];

  const institutionType = textInput(input.institutionType, 60);

  const country = textInput(
    input.country || stringField(settings, "defaultCountry") || "Nigeria",
    80
  );

  const state = textInput(input.state, 80);

  if (schoolName.length < 3) throw new Error("INVALID_SCHOOL_NAME");
  if (!allowedTypes.includes(institutionType)) throw new Error("INVALID_INSTITUTION_TYPE");
  if (country.length < 2) throw new Error("INVALID_COUNTRY");
  if (state.length > 80) throw new Error("INVALID_STATE");

  const schoolId = crypto.randomUUID();
  const now = new Date().toISOString();

  const schoolPath =
    `projects/${PROJECT_ID}/databases/(default)/documents/schools/${schoolId}`;

  const memberPath =
    `${schoolPath}/members/${user.uid}`;

  const directoryPath =
    `projects/${PROJECT_ID}/databases/(default)/documents/users/${user.uid}/schoolMemberships/${schoolId}`;

  const schoolFields = {
    schoolId: { stringValue: schoolId },
    schoolName: { stringValue: schoolName },
    institutionType: { stringValue: institutionType },
    country: { stringValue: country },
    createdByUid: { stringValue: user.uid },
    ownerUid: { stringValue: user.uid },
    status: { stringValue: "active" },
    subscriptionPlan: { stringValue: "free" },
    setupCompleted: { booleanValue: false },
    createdAt: { timestampValue: now },
    updatedAt: { timestampValue: now }
  };

  if (state) {
    schoolFields.state = { stringValue: state };
  }

  const memberFields = {
    uid: { stringValue: user.uid },
    email: { stringValue: user.email || "" },
    role: { stringValue: "school_owner" },
    status: { stringValue: "active" },
    createdAt: { timestampValue: now }
  };

  const directoryFields = {
    schoolId: { stringValue: schoolId },
    schoolName: { stringValue: schoolName },
    institutionType: { stringValue: institutionType },
    role: { stringValue: "school_owner" },
    status: { stringValue: "active" },
    joinedAt: { timestampValue: now }
  };

  const writes = [
    {
      update: {
        name: schoolPath,
        fields: schoolFields
      },
      currentDocument: { exists: false }
    },
    {
      update: {
        name: memberPath,
        fields: memberFields
      },
      currentDocument: { exists: false }
    },
    {
      update: {
        name: directoryPath,
        fields: directoryFields
      },
      currentDocument: { exists: false }
    }
  ];

  const response = await firestoreRequest(
    env,
    "documents:commit",
    {
      method: "POST",
      body: JSON.stringify({ writes })
    }
  );

  if (!response.ok) {
    const body = await response.text();

    console.error("Firestore school commit failed:", JSON.stringify({
      status: response.status,
      body: body.slice(0, 4000)
    }));

    throw new Error("SCHOOL_WORKSPACE_CREATION_FAILED");
  }

  return {
    schoolId,
    schoolName,
    institutionType,
    country,
    state: state || null,
    role: "school_owner",
    status: "active",
    createdAt: now
  };
}

/* =====================================================
   STUDENT VALIDATION
===================================================== */

function validateStudent(input) {
  const firstName = textInput(input.firstName, 80);
  const middleName = textInput(input.middleName, 80);
  const lastName = textInput(input.lastName, 80);
  const gender = textInput(input.gender, 20).toLowerCase();
  const dateOfBirth = textInput(input.dateOfBirth, 10);
  const className = textInput(input.className, 100);
  const classId = textInput(input.classId, 100);
  const section = textInput(input.section, 50);
  const guardianName = textInput(input.guardianName, 150);
  const guardianPhone = textInput(input.guardianPhone, 30);
  const guardianEmail = textInput(input.guardianEmail, 120);
  const address = textInput(input.address, 300);
  const admissionDate = textInput(input.admissionDate, 10);

  if (firstName.length < 2) {
    throw new Error("INVALID_STUDENT_FIRST_NAME");
  }

  if (lastName.length < 2) {
    throw new Error("INVALID_STUDENT_LAST_NAME");
  }

  if (!["male", "female", "other"].includes(gender)) {
    throw new Error("INVALID_STUDENT_GENDER");
  }

  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth) ||
    Number.isNaN(Date.parse(dateOfBirth))
  ) {
    throw new Error("INVALID_STUDENT_DATE_OF_BIRTH");
  }

  if (guardianPhone.length < 7) {
    throw new Error("INVALID_GUARDIAN_PHONE");
  }

  if (
    guardianEmail &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guardianEmail)
  ) {
    throw new Error("INVALID_GUARDIAN_EMAIL");
  }

  if (
    admissionDate &&
    (
      !/^\d{4}-\d{2}-\d{2}$/.test(admissionDate) ||
      Number.isNaN(Date.parse(admissionDate))
    )
  ) {
    throw new Error("INVALID_ADMISSION_DATE");
  }

  return {
    firstName,
    middleName,
    lastName,
    gender,
    dateOfBirth,
    className,
    classId,
    section,
    guardianName,
    guardianPhone,
    guardianEmail,
    address,
    admissionDate: admissionDate || new Date().toISOString().slice(0, 10)
  };
}

/* =====================================================
   CREATE STUDENT
===================================================== */

async function createStudent(user, input, env) {
  const schoolId = textInput(input.schoolId, 100);

  if (!schoolId) {
    throw new Error("SCHOOL_ID_REQUIRED");
  }

  await getStudentAccess(user, schoolId, env, "write");

  const student = validateStudent(input);

  const studentId = crypto.randomUUID();
  const now = new Date().toISOString();
  const year = new Date().getFullYear();

  const admissionNumber =
    `SX-${year}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

  const documentPath =
    `projects/${PROJECT_ID}/databases/(default)/documents/schools/${schoolId}/students/${studentId}`;

  const fields = {
    studentId: { stringValue: studentId },
    schoolId: { stringValue: schoolId },
    admissionNumber: { stringValue: admissionNumber },

    firstName: { stringValue: student.firstName },
    middleName: { stringValue: student.middleName },
    lastName: { stringValue: student.lastName },
    gender: { stringValue: student.gender },
    dateOfBirth: { stringValue: student.dateOfBirth },

    className: { stringValue: student.className },
    classId: { stringValue: student.classId },
    section: { stringValue: student.section },

    guardianName: { stringValue: student.guardianName },
    guardianPhone: { stringValue: student.guardianPhone },
    guardianEmail: { stringValue: student.guardianEmail },
    address: { stringValue: student.address },

    admissionDate: { stringValue: student.admissionDate },
    studentStatus: { stringValue: "active" },

    createdByUid: { stringValue: user.uid },
    createdAt: { timestampValue: now },
    updatedAt: { timestampValue: now }
  };

  const response = await firestoreRequest(
    env,
    "documents:commit",
    {
      method: "POST",
      body: JSON.stringify({
        writes: [{
          update: {
            name: documentPath,
            fields
          },
          currentDocument: { exists: false }
        }]
      })
    }
  );

  if (!response.ok) {
    const body = await response.text();

    console.error("Student creation failed:", JSON.stringify({
      status: response.status,
      body: body.slice(0, 2000)
    }));

    throw new Error("STUDENT_CREATION_FAILED");
  }

  return {
    studentId,
    schoolId,
    admissionNumber,
    ...student,
    studentStatus: "active",
    createdAt: now
  };
}

/* =====================================================
   TEACHER IDENTITY AND CLASS SCOPE
===================================================== */

async function getTeacherScope(user, schoolId, env) {
  const email = String(user.email || "").trim().toLowerCase();
  if (!email) return { teacherIds: new Set(), classIds: new Set(), courseIds: new Set() };
  const teachers = await readAllAcademicRecords(schoolId, "teachers", env);
  const own = teachers.filter(t => String(t.email || "").trim().toLowerCase() === email && t.status === "active");
  const teacherIds = new Set(own.map(t => t.id));
  const assignments = await readAllAcademicRecords(schoolId, "courseTeacherAssignments", env);
  const active = assignments.filter(a => teacherIds.has(a.teacherId) && a.status === "active");
  return {
    teacherIds,
    classIds: new Set(active.map(a => a.classId)),
    courseIds: new Set(active.map(a => a.courseId))
  };
}

/* =====================================================
   LIST STUDENTS
===================================================== */

async function listSchoolStudents(user, schoolId, env) {
  const access = await getStudentAccess(user, schoolId, env, "read");

  const safeSchoolId = encodeURIComponent(schoolId);

  const response = await firestoreRequest(
    env,
    `schools/${safeSchoolId}/students?pageSize=100`,
    { method: "GET" }
  );

  if (!response.ok) {
    const body = await response.text();

    console.error("Student listing failed:", JSON.stringify({
      status: response.status,
      body: body.slice(0, 2000)
    }));

    throw new Error("STUDENT_LIST_FAILED");
  }

  const result = await response.json();

  let students = (result.documents || []).map(document => {
    const fields = decodeFirestoreFields(document.fields || {});
    return { ...fields, studentId: fields.studentId || document.name.split("/").pop() };
  });
  if (access.role === "teacher") {
    const scope = await getTeacherScope(user, schoolId, env);
    students = students.filter(student => scope.classIds.has(student.classId));
  }

  return {
    schoolId,
    count: students.length,
    students,
    nextPageToken: result.nextPageToken || null
  };
}

/* =====================================================
   READ ONE STUDENT
===================================================== */

async function readSchoolStudent(user, schoolId, studentId, env) {
  const access = await getStudentAccess(user, schoolId, env, "read");

  if (!/^[a-zA-Z0-9_-]{8,100}$/.test(studentId)) {
    throw new Error("INVALID_STUDENT_ID");
  }

  const document = await readDocument(
    env,
    `schools/${encodeURIComponent(schoolId)}/students/${encodeURIComponent(studentId)}`
  );

  if (!document) {
    throw new Error("STUDENT_NOT_FOUND");
  }

  const fields = decodeFirestoreFields(document.fields || {});
  if (access.role === "teacher") {
    const scope = await getTeacherScope(user, schoolId, env);
    if (!scope.classIds.has(fields.classId)) throw new Error("TEACHER_STUDENT_SCOPE_DENIED");
  }

  return {
    ...fields,
    studentId: fields.studentId || studentId,
    schoolId
  };
}

/* =====================================================
   REQUEST BODY READER
===================================================== */

async function readJsonBody(request, maxLength = 12000) {
  const contentType = request.headers.get("Content-Type") || "";

  if (!contentType.toLowerCase().includes("application/json")) {
    throw new Error("JSON_CONTENT_TYPE_REQUIRED");
  }

  const rawBody = await request.text();

  if (rawBody.length > maxLength) {
    throw new Error("REQUEST_TOO_LARGE");
  }

  let input;

  try {
    input = JSON.parse(rawBody);
  } catch {
    throw new Error("INVALID_JSON");
  }

  if (
    !input ||
    typeof input !== "object" ||
    Array.isArray(input)
  ) {
    throw new Error("INVALID_REQUEST_BODY");
  }

  return input;
}


/* =====================================================
   ACADEMIC MANAGEMENT API HELPERS
===================================================== */

async function getAcademicAccess(user, schoolId, env, action = "read", adminOnly = false) {
  if (!/^[a-zA-Z0-9_-]{8,100}$/.test(schoolId)) {
    throw new Error("INVALID_SCHOOL_ID");
  }

  const safeSchoolId = encodeURIComponent(schoolId);
  const safeUid = encodeURIComponent(user.uid);
  const school = await readDocument(env, `schools/${safeSchoolId}`);

  if (!school || stringField(school, "status") !== "active") {
    throw new Error("SCHOOL_NOT_FOUND");
  }

  const member = await readDocument(env, `schools/${safeSchoolId}/members/${safeUid}`);
  if (!member || stringField(member, "status") !== "active") {
    throw new Error("SCHOOL_ACCESS_DENIED");
  }

  const role = stringField(member, "role");
  const readRoles = ["school_owner", "school_admin", "principal", "headteacher", "registrar", "teacher"];
  const writeRoles = ["school_owner", "school_admin", "registrar"];
  const adminRoles = ["school_owner", "school_admin"];

  if (!readRoles.includes(role)) throw new Error("ACADEMIC_READ_PERMISSION_DENIED");
  if (action === "write" && !(adminOnly ? adminRoles : writeRoles).includes(role)) {
    throw new Error("ACADEMIC_WRITE_PERMISSION_DENIED");
  }

  return { school, member, role };
}

function encodeFirestoreValue(value) {
  if (value === null || value === undefined) return { nullValue: null };
  if (typeof value === "boolean") return { booleanValue: value };
  if (typeof value === "number") {
    return Number.isInteger(value)
      ? { integerValue: String(value) }
      : { doubleValue: value };
  }
  if (Array.isArray(value)) {
    return { arrayValue: { values: value.map(encodeFirestoreValue) } };
  }
  if (typeof value === "object") {
    const fields = {};
    for (const [key, item] of Object.entries(value)) {
      fields[key] = encodeFirestoreValue(item);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(value) };
}

function academicFields(data) {
  const fields = {};
  for (const [key, value] of Object.entries(data)) {
    if (key === "undefined" || value === undefined) continue;
    fields[key] = encodeFirestoreValue(value);
  }
  return fields;
}

function academicText(input, key, max = 160, required = true) {
  const value = textInput(input[key], max);
  if (required && !value) throw new Error(`INVALID_${key.replace(/[A-Z]/g, c => "_" + c).toUpperCase()}`);
  return value;
}

async function getAcademicDocument(env, schoolId, collection, id) {
  if (!/^[a-zA-Z0-9_-]{8,100}$/.test(id)) throw new Error("INVALID_RECORD_ID");
  return readDocument(env, `schools/${encodeURIComponent(schoolId)}/${collection}/${encodeURIComponent(id)}`);
}

async function readAllAcademicRecords(schoolId, collection, env) {
  const records = [];
  let pageToken = "";
  for (let page = 0; page < 10; page++) {
    const params = new URLSearchParams({ pageSize: "100" });
    if (pageToken) params.set("pageToken", pageToken);
    const response = await firestoreRequest(
      env,
      `schools/${encodeURIComponent(schoolId)}/${collection}?${params.toString()}`,
      { method: "GET" }
    );
    if (!response.ok) {
      const body = await response.text();
      console.error("Academic list failed:", response.status, body.slice(0, 1500));
      throw new Error("ACADEMIC_LIST_FAILED");
    }
    const result = await response.json();
    records.push(...(result.documents || []).map(document => ({
      ...decodeFirestoreFields(document.fields || {}),
      id: document.name.split("/").pop()
    })));
    pageToken = result.nextPageToken || "";
    if (!pageToken) break;
  }
  return records;
}

async function listAcademicRecords(user, schoolId, collection, env) {
  const access = await getAcademicAccess(user, schoolId, env, "read");
  let records = await readAllAcademicRecords(schoolId, collection, env);

  // A teacher account is matched only to a verified school directory email.
  // The browser cannot nominate a teacherId or widen this scope.
  if (access.role === "teacher") {
    const allowedCollections = ["teachers", "courseTeacherAssignments", "courses", "classes", "courseEnrolments"];
    if (!allowedCollections.includes(collection)) throw new Error("TEACHER_SCOPE_RESTRICTED");
    const email = String(user.email || "").trim().toLowerCase();
    if (!email) return { schoolId, count: 0, records: [], nextPageToken: null };
    const profiles = await readAllAcademicRecords(schoolId, "teachers", env);
    const ownProfiles = profiles.filter(t => String(t.email || "").trim().toLowerCase() === email && t.status === "active");
    const ownIds = new Set(ownProfiles.map(t => t.id));
    if (collection === "teachers") records = ownProfiles;
    else {
      const assignments = await readAllAcademicRecords(schoolId, "courseTeacherAssignments", env);
      const ownAssignments = assignments.filter(a => ownIds.has(a.teacherId) && a.status === "active");
      const courseIds = new Set(ownAssignments.map(a => a.courseId));
      const classIds = new Set(ownAssignments.map(a => a.classId));
      if (collection === "courseTeacherAssignments") records = ownAssignments;
      if (collection === "courses") records = records.filter(r => courseIds.has(r.id));
      if (collection === "classes") records = records.filter(r => classIds.has(r.id));
      if (collection === "courseEnrolments") records = records.filter(r => courseIds.has(r.courseId));
    }
  }
  return { schoolId, count: records.length, records, nextPageToken: null };
}

async function saveAcademicRecord(user, input, collection, env) {
  const schoolId = textInput(input.schoolId, 100);
  if (!schoolId) throw new Error("SCHOOL_ID_REQUIRED");

  const adminOnly = collection === "teachers" || collection === "courseTeacherAssignments";
  await getAcademicAccess(user, schoolId, env, "write", adminOnly);

  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  let record = { id, schoolId, createdByUid: user.uid, createdAt: now, updatedAt: now, status: "active" };

  if (collection === "classes") {
    record.name = academicText(input, "name", 100);
    record.code = textInput(input.code, 40);
    record.category = academicText(input, "category", 50);
    record.arm = textInput(input.arm, 40);
    record.academicYear = academicText(input, "academicYear", 30);
    record.capacity = Number.isFinite(Number(input.capacity)) ? Math.max(0, Math.min(100000, Number(input.capacity))) : 0;
    record.description = textInput(input.description, 500);
  } else if (collection === "courses") {
    record.name = academicText(input, "name", 120);
    record.code = textInput(input.code, 40);
    record.classId = academicText(input, "classId", 100);
    record.type = textInput(input.type, 30) || "core";
    record.units = Number.isFinite(Number(input.units)) ? Math.max(0, Math.min(100, Number(input.units))) : 0;
    record.description = textInput(input.description, 500);
    const parent = await getAcademicDocument(env, schoolId, "classes", record.classId);
    if (!parent || stringField(parent, "status") !== "active") throw new Error("CLASS_NOT_FOUND");
    record.className = stringField(parent, "name");
  } else if (collection === "teachers") {
    record.firstName = academicText(input, "firstName", 80);
    record.lastName = academicText(input, "lastName", 80);
    record.middleName = textInput(input.middleName, 80);
    record.fullName = `${record.firstName} ${record.middleName ? record.middleName + " " : ""}${record.lastName}`;
    record.email = academicText(input, "email", 120).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(record.email)) throw new Error("INVALID_TEACHER_EMAIL");
    const existingTeachers = await readAllAcademicRecords(schoolId, "teachers", env);
    if (existingTeachers.some(t => String(t.email || "").trim().toLowerCase() === record.email && t.status === "active")) {
      throw new Error("TEACHER_EMAIL_ALREADY_REGISTERED");
    }
    record.phone = textInput(input.phone, 30);
    record.gender = textInput(input.gender, 20);
    record.staffId = textInput(input.staffId, 50);
    record.department = textInput(input.department, 100);
    record.qualification = textInput(input.qualification, 150);
    record.employmentType = textInput(input.employmentType, 40);
  } else if (collection === "courseEnrolments") {
    record.studentId = academicText(input, "studentId", 100);
    record.studentName = academicText(input, "studentName", 180);
    record.courseId = academicText(input, "courseId", 100);
    record.courseName = academicText(input, "courseName", 120);
    record.classId = academicText(input, "classId", 100);
    record.academicYear = academicText(input, "academicYear", 30);
    const student = await getAcademicDocument(env, schoolId, "students", record.studentId);
    const course = await getAcademicDocument(env, schoolId, "courses", record.courseId);
    if (!student || stringField(student, "studentStatus") !== "active") throw new Error("STUDENT_NOT_FOUND");
    if (!course || stringField(course, "status") !== "active") throw new Error("COURSE_NOT_FOUND");
    const courseClassId = stringField(course, "classId");
    if (record.classId !== courseClassId) throw new Error("ENROLMENT_CLASS_MISMATCH");
    if (stringField(student, "classId") && stringField(student, "classId") !== courseClassId) throw new Error("STUDENT_CLASS_MISMATCH");
    record.studentName = [stringField(student, "firstName"), stringField(student, "middleName"), stringField(student, "lastName")].filter(Boolean).join(" ") || stringField(student, "fullName") || record.studentName;
    record.courseName = stringField(course, "name");
    record.classId = courseClassId;
    record.className = stringField(course, "className");
  } else if (collection === "courseTeacherAssignments") {
    record.teacherId = academicText(input, "teacherId", 100);
    record.teacherName = academicText(input, "teacherName", 180);
    record.courseId = academicText(input, "courseId", 100);
    record.courseName = academicText(input, "courseName", 120);
    record.classId = academicText(input, "classId", 100);
    record.academicYear = academicText(input, "academicYear", 30);
    const teacher = await getAcademicDocument(env, schoolId, "teachers", record.teacherId);
    const course = await getAcademicDocument(env, schoolId, "courses", record.courseId);
    if (!teacher || stringField(teacher, "status") !== "active") throw new Error("TEACHER_NOT_FOUND");
    if (!course || stringField(course, "status") !== "active") throw new Error("COURSE_NOT_FOUND");
    const courseClassId = stringField(course, "classId");
    if (record.classId !== courseClassId) throw new Error("ASSIGNMENT_CLASS_MISMATCH");
    record.teacherName = stringField(teacher, "fullName");
    record.courseName = stringField(course, "name");
    record.classId = courseClassId;
    record.className = stringField(course, "className");
    record.teacherEmail = stringField(teacher, "email").toLowerCase();
  } else {
    throw new Error("ACADEMIC_COLLECTION_INVALID");
  }

  const path = `projects/${PROJECT_ID}/databases/(default)/documents/schools/${schoolId}/${collection}/${id}`;
  const response = await firestoreRequest(env, "documents:commit", {
    method: "POST",
    body: JSON.stringify({
      writes: [{
        update: { name: path, fields: academicFields(record) },
        currentDocument: { exists: false }
      }]
    })
  });

  if (!response.ok) {
    const body = await response.text();
    console.error("Academic record save failed:", response.status, body.slice(0, 1500));
    throw new Error("ACADEMIC_SAVE_FAILED");
  }
  return record;
}

/* =====================================================
   MAIN WORKER
===================================================== */

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");

    /* CORS PROTECTION */

    if (origin && origin !== SCHOOL_X_ORIGIN) {
      return respond({
        success: false,
        error: "ORIGIN_NOT_ALLOWED"
      }, 403);
    }

    if (request.method === "OPTIONS") {
      if (origin !== SCHOOL_X_ORIGIN) {
        return new Response(null, {
          status: 403,
          headers: SECURITY_HEADERS
        });
      }

      return new Response(null, {
        status: 204,
        headers: {
          ...SECURITY_HEADERS,
          "Access-Control-Allow-Origin": SCHOOL_X_ORIGIN,
          "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type, Authorization",
          "Access-Control-Max-Age": "86400",
          "Vary": "Origin"
        }
      });
    }

    /* ROOT */

    if (url.pathname === "/" && request.method === "GET") {
      return respond({
        success: true,
        service: "SCHOOL X API",
        version: API_VERSION,
        status: "operational"
      }, 200, origin);
    }

    /* HEALTH */

    if (url.pathname === "/health" && request.method === "GET") {
      return respond({
        success: true,
        service: "SCHOOL X API",
        status: "healthy",
        version: API_VERSION,
        timestamp: new Date().toISOString(),
        services: {
          cloudflareWorker: "operational",
          firebaseIdentityVerification: "configured",
          firestoreConnectionTest: "available",
          schoolWorkspaceCreation: "available",
          schoolDirectory: "available",
          schoolWorkspaceSetup: "available",
          studentManagement: "available",
          studentRegistration: "available",
          moduleRecords: "available",
          cloudinarySignedUploads: "available",
          teacherEmailIdentityScope: "available"
        }
      }, 200, origin);
    }

    /* CLOUDINARY SIGNED UPLOAD CONFIGURATION */
    if (url.pathname === "/api/media/sign-upload" && request.method === "POST") {
      try {
        const user = await getAuthenticatedUser(request, env);
        if (!user) return respond({ success: false, error: "AUTHENTICATION_REQUIRED" }, 401, origin);
        const input = await readJsonBody(request, 5000);
        const result = await createCloudinaryUploadSignature(user, input, env);
        return respond({ success: true, upload: result }, 200, origin);
      } catch (error) {
        console.error("Cloudinary signing failed:", error.message);
        const badRequest = error.message.startsWith("INVALID_") ||
          ["JSON_CONTENT_TYPE_REQUIRED", "INVALID_JSON", "INVALID_REQUEST_BODY", "REQUEST_TOO_LARGE", "UNSUPPORTED_MEDIA_ASSET_TYPE"].includes(error.message);
        const notFound = error.message === "SCHOOL_NOT_FOUND";
        const forbidden = error.message.includes("PERMISSION") || error.message === "SCHOOL_ACCESS_DENIED";
        const missingConfig = error.message === "CLOUDINARY_CONFIGURATION_MISSING";
        const status = badRequest ? 400 : notFound ? 404 : forbidden ? 403 : missingConfig ? 503 : 500;
        return respond({
          success: false,
          error: status === 500 ? "MEDIA_UPLOAD_SETUP_FAILED" : error.message,
          message: status === 503 ? "Cloudinary is not fully configured on the server." : undefined
        }, status, origin);
      }
    }

    /* VERIFY CLOUDINARY UPLOAD AND SAVE SCHOOL-SCOPED METADATA */
    if (url.pathname === "/api/media/complete-upload" && request.method === "POST") {
      try {
        const user = await getAuthenticatedUser(request, env);
        if (!user) return respond({ success: false, error: "AUTHENTICATION_REQUIRED" }, 401, origin);
        const input = await readJsonBody(request, 5000);
        const result = await completeCloudinaryUpload(user, input, env);
        return respond({ success: true, ...result }, 201, origin);
      } catch (error) {
        console.error("Cloudinary completion failed:", error.message);
        const badRequest = error.message.startsWith("INVALID_") || [
          "UNSUPPORTED_MEDIA_ASSET_TYPE", "UNSUPPORTED_MEDIA_FORMAT", "MEDIA_FILE_SIZE_EXCEEDED"
        ].includes(error.message);
        const notFound = ["SCHOOL_NOT_FOUND", "CLOUDINARY_ASSET_NOT_FOUND"].includes(error.message);
        const forbidden = error.message.includes("PERMISSION") || error.message === "SCHOOL_ACCESS_DENIED";
        const missingConfig = error.message === "CLOUDINARY_CONFIGURATION_MISSING";
        const status = badRequest ? 400 : notFound ? 404 : forbidden ? 403 : missingConfig ? 503 : 500;
        return respond({
          success: false,
          error: status === 500 ? "MEDIA_UPLOAD_VERIFICATION_FAILED" : error.message,
          message: status === 500 ? "The uploaded file could not be verified or recorded." : undefined
        }, status, origin);
      }
    }

    /* FIRESTORE CONNECTION TEST */

    if (
      url.pathname === "/api/setup/firestore-check" &&
      request.method === "POST"
    ) {
      try {
        const user = await getAuthenticatedUser(request, env);

        if (!user) {
          return respond({
            success: false,
            error: "INVALID_OR_UNVERIFIED_USER"
          }, 401, origin);
        }

        const firestore = await checkFirestore(env);

        return respond({
          success: true,
          message: "Authenticated Firestore connectivity test completed.",
          authenticated: true,
          emailVerified: true,
          firestoreConnected: firestore.connected,
          settingsDocumentExists: firestore.documentExists
        }, 200, origin);

      } catch (error) {
        console.error("SCHOOL X setup check failed:", error.message);

        return respond({
          success: false,
          error: "BACKEND_CONNECTION_FAILED"
        }, 500, origin);
      }
    }


    /* UNIVERSAL LOGIN USING A SCHOOL-ISSUED ID */
    if (url.pathname === "/api/auth/school-id-login" && request.method === "POST") {
      try {
        const input = await readJsonBody(request, 3000);
        const result = await signInUsingSchoolId(input, env);
        return respond({ success: true, customToken: result.customToken }, 200, origin);
      } catch (error) {
        const expected = [
          "INVALID_SCHOOL_LOGIN_ID",
          "INVALID_LOGIN_CREDENTIALS",
          "JSON_CONTENT_TYPE_REQUIRED",
          "INVALID_JSON",
          "INVALID_REQUEST_BODY",
          "REQUEST_TOO_LARGE"
        ];
        const status = expected.includes(error.message) ? 400 :
          error.message === "FIREBASE_WEB_API_KEY_MISSING" ? 503 : 500;
        if (status === 500) console.error("School ID sign-in failed:", error.message);
        return respond({
          success: false,
          error: status === 500 ? "SCHOOL_ID_LOGIN_UNAVAILABLE" : error.message,
          message: status === 400 ? "The School ID or password is incorrect, or the account is not active." : undefined
        }, status, origin);
      }
    }

    /* SCHOOL DIRECTORY */

    if (
      url.pathname === "/api/schools" &&
      request.method === "GET"
    ) {
      try {
        const user = await getAuthenticatedUser(request, env);

        if (!user) {
          return respond({
            success: false,
            error: "AUTHENTICATION_REQUIRED"
          }, 401, origin);
        }

        const schools = await listUserSchools(user, env);

        return respond({
          success: true,
          count: schools.length,
          schools
        }, 200, origin);

      } catch (error) {
        console.error("SCHOOL X directory request failed:", error.message);

        return respond({
          success: false,
          error: "SCHOOL_DIRECTORY_UNAVAILABLE",
          message: "Your school directory could not be loaded."
        }, 500, origin);
      }
    }

    /* READ SCHOOL SETUP */

    if (
      url.pathname === "/api/schools/setup" &&
      request.method === "GET"
    ) {
      try {
        const user = await getAuthenticatedUser(request, env);

        if (!user) {
          return respond({
            success: false,
            error: "AUTHENTICATION_REQUIRED"
          }, 401, origin);
        }

        const schoolId = textInput(
          url.searchParams.get("schoolId"),
          100
        );

        if (!schoolId) {
          return respond({
            success: false,
            error: "SCHOOL_ID_REQUIRED"
          }, 400, origin);
        }

        const setup = await readSchoolSetup(user, schoolId, env);

        return respond({
          success: true,
          setup
        }, 200, origin);

      } catch (error) {
        console.error("School setup read failed:", error.message);

        const status =
          error.message === "SCHOOL_NOT_FOUND" ? 404 :
          error.message.includes("PERMISSION") ||
          error.message === "SCHOOL_ACCESS_DENIED" ? 403 : 500;

        return respond({
          success: false,
          error: status === 500
            ? "SCHOOL_SETUP_READ_FAILED"
            : error.message
        }, status, origin);
      }
    }

    /* SAVE SCHOOL SETUP */

    if (
      url.pathname === "/api/schools/setup" &&
      request.method === "POST"
    ) {
      try {
        const user = await getAuthenticatedUser(request, env);

        if (!user) {
          return respond({
            success: false,
            error: "AUTHENTICATION_REQUIRED"
          }, 401, origin);
        }

        const input = await readJsonBody(request, 20000);
        const result = await saveSchoolSetup(user, input, env);

        return respond({
          success: true,
          message: "School workspace setup saved successfully.",
          school: result
        }, 200, origin);

      } catch (error) {
        console.error("School setup save failed:", error.message);

        const validationErrors = [
          "INVALID_SCHOOL_ID",
          "SCHOOL_ID_REQUIRED",
          "INVALID_SCHOOL_PHONE",
          "INVALID_SCHOOL_EMAIL",
          "INVALID_SCHOOL_ADDRESS",
          "INVALID_SCHOOL_CITY",
          "INVALID_SCHOOL_STATE",
          "INVALID_SCHOOL_COUNTRY",
          "INVALID_OWNERSHIP_TYPE",
          "INVALID_ACADEMIC_YEAR",
          "INVALID_CURRENCY",
          "INVALID_SCHOOL_WEBSITE",
          "TOO_MANY_EDUCATION_LEVELS",
          "INVALID_ACADEMIC_PERIODS",
          "INVALID_ACADEMIC_PERIOD"
        ];

        if (
          validationErrors.includes(error.message) ||
          error.message === "JSON_CONTENT_TYPE_REQUIRED" ||
          error.message === "INVALID_JSON" ||
          error.message === "INVALID_REQUEST_BODY" ||
          error.message === "REQUEST_TOO_LARGE"
        ) {
          return respond({
            success: false,
            error: error.message
          }, 400, origin);
        }

        if (error.message === "SCHOOL_NOT_FOUND") {
          return respond({
            success: false,
            error: error.message
          }, 404, origin);
        }

        if (
          error.message === "SCHOOL_ACCESS_DENIED" ||
          error.message === "SCHOOL_SETUP_PERMISSION_DENIED"
        ) {
          return respond({
            success: false,
            error: error.message
          }, 403, origin);
        }

        if (error.message === "AUTHENTICATION_REQUIRED") {
          return respond({
            success: false,
            error: error.message
          }, 401, origin);
        }

        return respond({
          success: false,
          error: "SCHOOL_SETUP_SAVE_FAILED",
          message: "The school setup could not be saved. Please try again."
        }, 500, origin);
      }
    }

    /* STUDENT API: LIST OR READ ONE */

    if (
      url.pathname === "/api/students" &&
      request.method === "GET"
    ) {
      try {
        const user = await getAuthenticatedUser(request, env);

        if (!user) {
          return respond({
            success: false,
            error: "AUTHENTICATION_REQUIRED"
          }, 401, origin);
        }

        const schoolId = textInput(
          url.searchParams.get("schoolId"),
          100
        );

        const studentId = textInput(
          url.searchParams.get("studentId"),
          100
        );

        if (!schoolId) {
          return respond({
            success: false,
            error: "SCHOOL_ID_REQUIRED"
          }, 400, origin);
        }

        if (studentId) {
          const student = await readSchoolStudent(
            user,
            schoolId,
            studentId,
            env
          );

          return respond({
            success: true,
            student
          }, 200, origin);
        }

        const result = await listSchoolStudents(
          user,
          schoolId,
          env
        );

        return respond({
          success: true,
          ...result
        }, 200, origin);

      } catch (error) {
        console.error("Student read failed:", error.message);

        const status =
          error.message === "SCHOOL_NOT_FOUND" ||
          error.message === "STUDENT_NOT_FOUND" ? 404 :
          error.message.includes("PERMISSION") ||
          error.message === "SCHOOL_ACCESS_DENIED" ||
          error.message === "TEACHER_STUDENT_SCOPE_DENIED" ? 403 :
          error.message.startsWith("INVALID_") ||
          error.message === "SCHOOL_ID_REQUIRED" ? 400 : 500;

        return respond({
          success: false,
          error: status === 500
            ? "STUDENT_READ_FAILED"
            : error.message
        }, status, origin);
      }
    }

    /* STUDENT API: REGISTER */

    if (
      url.pathname === "/api/students" &&
      request.method === "POST"
    ) {
      try {
        const user = await getAuthenticatedUser(request, env);

        if (!user) {
          return respond({
            success: false,
            error: "AUTHENTICATION_REQUIRED"
          }, 401, origin);
        }

        const input = await readJsonBody(request, 12000);
        const student = await createStudent(user, input, env);

        return respond({
          success: true,
          message: "Student registered successfully.",
          student
        }, 201, origin);

      } catch (error) {
        console.error("Student registration failed:", error.message);

        const validationErrors = [
          "INVALID_SCHOOL_ID",
          "SCHOOL_ID_REQUIRED",
          "INVALID_STUDENT_FIRST_NAME",
          "INVALID_STUDENT_LAST_NAME",
          "INVALID_STUDENT_GENDER",
          "INVALID_STUDENT_DATE_OF_BIRTH",
          "INVALID_GUARDIAN_PHONE",
          "INVALID_GUARDIAN_EMAIL",
          "INVALID_ADMISSION_DATE"
        ];

        if (
          validationErrors.includes(error.message) ||
          error.message === "JSON_CONTENT_TYPE_REQUIRED" ||
          error.message === "INVALID_JSON" ||
          error.message === "INVALID_REQUEST_BODY" ||
          error.message === "REQUEST_TOO_LARGE"
        ) {
          return respond({
            success: false,
            error: error.message
          }, 400, origin);
        }

        if (error.message === "SCHOOL_NOT_FOUND") {
          return respond({
            success: false,
            error: error.message
          }, 404, origin);
        }

        if (
          error.message === "SCHOOL_ACCESS_DENIED" ||
          error.message === "STUDENT_WRITE_PERMISSION_DENIED" ||
          error.message === "TEACHER_STUDENT_SCOPE_DENIED"
        ) {
          return respond({
            success: false,
            error: error.message
          }, 403, origin);
        }

        return respond({
          success: false,
          error: "STUDENT_CREATION_FAILED",
          message: "The student could not be registered. Please try again."
        }, 500, origin);
      }
    }

    /* CREATE SCHOOL */

    if (
      url.pathname === "/api/schools/create" &&
      request.method === "POST"
    ) {
      try {
        const user = await getAuthenticatedUser(request, env);

        if (!user) {
          return respond({
            success: false,
            error: "AUTHENTICATION_REQUIRED"
          }, 401, origin);
        }

        const input = await readJsonBody(request, 10000);
        const school = await createSchoolWorkspace(user, input, env);

        return respond({
          success: true,
          message: "School workspace created successfully.",
          school
        }, 201, origin);

      } catch (error) {
        console.error("SCHOOL X workspace creation failed:", error.message);

        if (error.message === "SCHOOL_REGISTRATION_UNAVAILABLE") {
          return respond({
            success: false,
            error: "REGISTRATION_UNAVAILABLE",
            message: "School registration is currently unavailable."
          }, 403, origin);
        }

        const validationErrors = [
          "INVALID_SCHOOL_NAME",
          "INVALID_INSTITUTION_TYPE",
          "INVALID_COUNTRY",
          "INVALID_STATE"
        ];

        if (
          validationErrors.includes(error.message) ||
          error.message === "JSON_CONTENT_TYPE_REQUIRED" ||
          error.message === "INVALID_JSON" ||
          error.message === "INVALID_REQUEST_BODY" ||
          error.message === "REQUEST_TOO_LARGE"
        ) {
          return respond({
            success: false,
            error: error.message
          }, 400, origin);
        }

        return respond({
          success: false,
          error: "SCHOOL_WORKSPACE_CREATION_FAILED",
          message: "The school workspace could not be created. Please try again later."
        }, 500, origin);
      }
    }


    /* ACADEMIC MANAGEMENT: CLASSES, COURSES, TEACHERS, ENROLMENTS, ASSIGNMENTS */
    const academicRoutes = {
      "/api/classes": { collection: "classes", key: "classes" },
      "/api/courses": { collection: "courses", key: "courses" },
      "/api/teachers": { collection: "teachers", key: "teachers" },
      "/api/course-enrolments": { collection: "courseEnrolments", key: "enrolments" },
      "/api/course-teacher-assignments": { collection: "courseTeacherAssignments", key: "assignments" }
    };

    const academicRoute = academicRoutes[url.pathname];
    if (academicRoute && (request.method === "GET" || request.method === "POST")) {
      try {
        const user = await getAuthenticatedUser(request, env);
        if (!user) {
          return respond({ success: false, error: "AUTHENTICATION_REQUIRED" }, 401, origin);
        }

        if (request.method === "GET") {
          const schoolId = textInput(url.searchParams.get("schoolId"), 100);
          if (!schoolId) {
            return respond({ success: false, error: "SCHOOL_ID_REQUIRED" }, 400, origin);
          }
          const result = await listAcademicRecords(user, schoolId, academicRoute.collection, env);
          return respond({
            success: true,
            schoolId,
            count: result.count,
            [academicRoute.key]: result.records,
            nextPageToken: result.nextPageToken
          }, 200, origin);
        }

        const input = await readJsonBody(request, 16000);
        const record = await saveAcademicRecord(user, input, academicRoute.collection, env);
        const singular = {
          classes: "class",
          courses: "course",
          teachers: "teacher",
          courseEnrolments: "enrolment",
          courseTeacherAssignments: "assignment"
        }[academicRoute.collection];

        return respond({
          success: true,
          message: `${singular[0].toUpperCase()}${singular.slice(1)} saved successfully.`,
          [singular]: record
        }, 201, origin);

      } catch (error) {
        console.error("Academic API failed:", academicRoute.collection, error.message);
        const badRequest = error.message.startsWith("INVALID_") ||
          ["SCHOOL_ID_REQUIRED", "JSON_CONTENT_TYPE_REQUIRED", "INVALID_JSON",
           "INVALID_REQUEST_BODY", "REQUEST_TOO_LARGE"].includes(error.message);
        const notFound = ["SCHOOL_NOT_FOUND", "CLASS_NOT_FOUND", "COURSE_NOT_FOUND",
          "STUDENT_NOT_FOUND", "TEACHER_NOT_FOUND"].includes(error.message);
        const forbidden = error.message.includes("PERMISSION") ||
          error.message === "SCHOOL_ACCESS_DENIED" ||
          error.message === "TEACHER_SCOPE_RESTRICTED";
        const status = badRequest ? 400 : notFound ? 404 : forbidden ? 403 : 500;
        return respond({
          success: false,
          error: status === 500 ? "ACADEMIC_API_FAILED" : error.message,
          message: status === 500 ? "The academic request could not be completed." : undefined
        }, status, origin);
      }
    }


    /* SCHOOL X MODULE RECORDS API — version 1.12.0 */
    const MODULE_DEFINITIONS = {"admissions":{"collection":"admissions","fields":["applicantName","applicationNumber","email","phone","dateOfBirth","programme","className","applicationDate","status","notes"],"required":["applicantName","applicationNumber"]},"attendance":{"collection":"attendance","fields":["recordDate","className","classId","studentId","studentName","status","remarks"],"required":["recordDate","studentName","status"]},"timetable":{"collection":"timetable","fields":["day","startTime","endTime","className","subject","teacherName","room","academicYear"],"required":["day","startTime","endTime","className","subject"]},"examinations":{"collection":"examinations","fields":["name","examType","className","subject","startDate","endDate","academicYear","maximumScore","status"],"required":["name","examType"]},"grading":{"collection":"gradingRules","fields":["grade","minimumScore","maximumScore","gradePoint","remark"],"required":["grade","minimumScore","maximumScore"]},"results":{"collection":"results","fields":["studentId","studentName","className","subject","assessment","score","maximumScore","grade","academicYear","term"],"required":["studentName","subject","score","maximumScore"]},"report-cards":{"collection":"reportCards","fields":["studentId","studentName","className","academicYear","term","teacherRemark","principalRemark","attendanceSummary","promotionStatus"],"required":["studentName","academicYear","term"]},"promotion":{"collection":"promotions","fields":["studentId","studentName","fromClass","toClass","academicYear","decision","remarks"],"required":["studentName","fromClass","toClass"]},"graduation":{"collection":"graduations","fields":["studentId","studentName","programme","completionDate","award","status"],"required":["studentName","completionDate"]},"fees":{"collection":"feeStructures","fields":["name","category","className","classId","amount","currency","academicYear","term","dueDate","lateFeeAmount","targetScope","studentIds","discountAllowed","description"],"required":["name","category","className","amount","academicYear","term"]},"payments":{"collection":"payments","fields":["studentId","studentName","className","academicYear","term","selectedFeeIds","reference","amount","currency","paymentDate","paymentMethod","receiptReference","verificationStatus","notes"],"required":["studentName","amount","paymentDate","term","academicYear"]},"expenses":{"collection":"expenses","fields":["description","category","amount","currency","expenseDate","vendor","reference","notes"],"required":["description","category","amount","expenseDate"]},"parents":{"collection":"parents","fields":["fullName","phone","email","address","relationship","studentIds","schoolParentReference","accountStatus"],"required":["fullName","phone"]},"announcements":{"collection":"announcements","fields":["title","message","audience","publishDate","status"],"required":["title","message","audience"]},"library":{"collection":"libraryItems","fields":["title","author","isbn","category","copies","availableCopies","shelf","status"],"required":["title","author"]},"transport":{"collection":"transport","fields":["vehicleNumber","vehicleType","driverName","driverPhone","route","capacity","status"],"required":["vehicleNumber","vehicleType"]},"inventory":{"collection":"inventory","fields":["itemName","category","quantity","unit","supplier","reorderLevel","location"],"required":["itemName","quantity"]},"staff-attendance":{"collection":"staffAttendance","fields":["recordDate","staffId","staffName","department","status","remarks"],"required":["recordDate","staffName","status"]},"staff":{"collection":"staff","fields":["fullName","employeeId","email","phone","department","position","qualification","employmentDate","status"],"required":["fullName","position"]},"school-reports":{"collection":"schoolReports","fields":["reportName","reportType","periodStart","periodEnd","description"],"required":["reportName","reportType"]},"school-settings":{"collection":"schoolSettings","fields":["settingName","settingValue","description"],"required":["settingName","settingValue"]},"financial-reports":{"collection":"financialReports","fields":["reportName","periodStart","periodEnd","totalIncome","totalExpenses","notes"],"required":["reportName","periodStart","periodEnd"]},"schemes-of-work":{"collection":"schemesOfWork","fields":["academicYear","term","className","subject","teacherName","weekNumber","topic","learningObjectives","learningActivities","resources","assessmentPlan"],"required":["academicYear","term","className","subject","weekNumber","topic"]},"lesson-plans":{"collection":"lessonPlans","fields":["lessonDate","academicYear","term","className","subject","teacherName","topic","durationMinutes","learningObjectives","lessonActivities","teachingResources","assessment","homework"],"required":["lessonDate","className","subject","topic"]},"cbt-examinations":{"collection":"cbtExaminations","fields":["title","subject","className","examType","academicYear","term","durationMinutes","totalMarks","instructions","questionCount","status"],"required":["title","subject","className","examType"]},"gate-management":{"collection":"gateEvents","fields":["eventDate","eventTime","studentId","studentName","className","eventType","authorizedPickupName","authorizedPickupPhone","verifiedBy","notes"],"required":["eventDate","studentName","eventType"]},"staff-leave":{"collection":"staffLeave","fields":["staffId","staffName","leaveType","leaveStart","leaveEnd","reason","status","reviewedBy","reviewNotes"],"required":["staffName","leaveType","leaveStart","leaveEnd"]},"payroll":{"collection":"payrollRecords","fields":["staffId","staffName","payPeriod","basicSalary","allowances","deductions","netSalary","paymentDate","paymentReference","status","notes"],"required":["staffName","payPeriod","basicSalary"]},"website-builder":{"collection":"websiteSettings","fields":["siteTitle","tagline","publicEmail","publicPhone","address","aboutText","admissionsUrl","themeColor","publishedStatus"],"required":["siteTitle"]}};
    const moduleMatch = url.pathname.match(/^\/api\/modules\/([a-z-]+)$/);
    if (moduleMatch && (request.method === "GET" || request.method === "POST")) {
      try {
        const user = await getAuthenticatedUser(request, env);
        if (!user) return respond({ success: false, error: "AUTHENTICATION_REQUIRED" }, 401, origin);
        const moduleKey = moduleMatch[1];
        const definition = MODULE_DEFINITIONS[moduleKey];
        if (!definition) return respond({ success: false, error: "MODULE_NOT_SUPPORTED" }, 404, origin);
        const schoolId = request.method === "GET"
          ? textInput(url.searchParams.get("schoolId"), 100)
          : null;
        let input = null;
        let targetSchoolId = schoolId;
        if (request.method === "POST") {
          input = await readJsonBody(request, 18000);
          targetSchoolId = textInput(input.schoolId, 100);
        }
        if (!targetSchoolId) throw new Error("SCHOOL_ID_REQUIRED");
        if (!/^[a-zA-Z0-9_-]{8,100}$/.test(targetSchoolId)) throw new Error("INVALID_SCHOOL_ID");

        const school = await readDocument(env, `schools/${encodeURIComponent(targetSchoolId)}`);
        if (!school || stringField(school, "status") !== "active") throw new Error("SCHOOL_NOT_FOUND");
        const member = await readDocument(env, `schools/${encodeURIComponent(targetSchoolId)}/members/${encodeURIComponent(user.uid)}`);
        if (!member || stringField(member, "status") !== "active") throw new Error("SCHOOL_ACCESS_DENIED");
        const role = stringField(member, "role");
        // Generic module lists are not yet assignment-scoped. Block teacher access
        // here rather than exposing every student's or class's records.
        if (role === "teacher") throw new Error("TEACHER_SCOPE_RESTRICTED");

        const readRolesByModule = {
          "admissions":["school_owner","school_admin","principal","headteacher","registrar"],
          "attendance":["school_owner","school_admin","principal","headteacher","registrar","teacher"],
          "timetable":["school_owner","school_admin","principal","headteacher","registrar","teacher"],
          "examinations":["school_owner","school_admin","principal","headteacher","registrar","teacher"],
          "grading":["school_owner","school_admin","principal","headteacher","teacher"],
          "results":["school_owner","school_admin","principal","headteacher","teacher"],
          "report-cards":["school_owner","school_admin","principal","headteacher","teacher"],
          "promotion":["school_owner","school_admin","principal","headteacher"],
          "graduation":["school_owner","school_admin","principal","headteacher","registrar"],
          "fees":["school_owner","school_admin","bursar","accountant"],
          "payments":["school_owner","school_admin","bursar","accountant"],
          "expenses":["school_owner","school_admin","bursar","accountant"],
          "financial-reports":["school_owner","school_admin","bursar","accountant"],
          "parents":["school_owner","school_admin","registrar"],
          "announcements":["school_owner","school_admin","principal","headteacher","registrar","teacher"],
          "library":["school_owner","school_admin","registrar","teacher"],
          "transport":["school_owner","school_admin","registrar"],
          "inventory":["school_owner","school_admin","bursar","accountant"],
          "staff-attendance":["school_owner","school_admin","principal","headteacher"],
          "staff":["school_owner","school_admin","principal","headteacher"],
          "school-reports":["school_owner","school_admin","principal","headteacher","bursar","accountant"],
          "school-settings":["school_owner","school_admin"],
          "schemes-of-work":["school_owner", "school_admin", "principal", "headteacher"],
          "lesson-plans":["school_owner", "school_admin", "principal", "headteacher"],
          "cbt-examinations":["school_owner", "school_admin", "principal", "headteacher"],
          "gate-management":["school_owner", "school_admin", "principal", "headteacher", "registrar"],
          "staff-leave":["school_owner", "school_admin", "principal", "headteacher", "registrar"],
          "payroll":["school_owner", "school_admin", "bursar", "accountant"],
          "website-builder":["school_owner", "school_admin"],
        };
        const writeRolesByModule = {
          "admissions":["school_owner","school_admin","principal","headteacher","registrar"],
          "attendance":["school_owner","school_admin","principal","headteacher","registrar","teacher"],
          "timetable":["school_owner","school_admin","principal","headteacher","registrar"],
          "examinations":["school_owner","school_admin","principal","headteacher","registrar","teacher"],
          "grading":["school_owner","school_admin","principal","headteacher"],
          "results":["school_owner","school_admin","principal","headteacher","teacher"],
          "report-cards":["school_owner","school_admin","principal","headteacher","teacher"],
          "promotion":["school_owner","school_admin","principal","headteacher"],
          "graduation":["school_owner","school_admin","principal","headteacher","registrar"],
          "fees":["school_owner","school_admin","bursar","accountant"],
          "payments":["school_owner","school_admin","bursar","accountant"],
          "expenses":["school_owner","school_admin","bursar","accountant"],
          "financial-reports":["school_owner","school_admin","bursar","accountant"],
          "parents":["school_owner","school_admin","registrar"],
          "announcements":["school_owner","school_admin","principal","headteacher","registrar","teacher"],
          "library":["school_owner","school_admin","registrar","teacher"],
          "transport":["school_owner","school_admin","registrar"],
          "inventory":["school_owner","school_admin","bursar","accountant"],
          "staff-attendance":["school_owner","school_admin","principal","headteacher"],
          "staff":["school_owner","school_admin","principal","headteacher"],
          "school-reports":["school_owner","school_admin","principal","headteacher","bursar","accountant"],
          "school-settings":["school_owner","school_admin"],
          "schemes-of-work":["school_owner", "school_admin", "principal", "headteacher"],
          "lesson-plans":["school_owner", "school_admin", "principal", "headteacher"],
          "cbt-examinations":["school_owner", "school_admin", "principal", "headteacher"],
          "gate-management":["school_owner", "school_admin", "principal", "headteacher", "registrar"],
          "staff-leave":["school_owner", "school_admin", "principal", "headteacher", "registrar"],
          "payroll":["school_owner", "school_admin", "bursar", "accountant"],
          "website-builder":["school_owner", "school_admin"],
        };
        if (!(readRolesByModule[moduleKey] || []).includes(role)) throw new Error("MODULE_READ_PERMISSION_DENIED");

        if (request.method === "GET") {
          const response = await firestoreRequest(env, `schools/${encodeURIComponent(targetSchoolId)}/${definition.collection}?pageSize=100`, { method: "GET" });
          if (!response.ok) throw new Error("MODULE_LIST_FAILED");
          const result = await response.json();
          const records = (result.documents || []).map(doc => ({ ...decodeFirestoreFields(doc.fields || {}), id: doc.name.split("/").pop() }));
          return respond({ success: true, module: moduleKey, schoolId: targetSchoolId, count: records.length, records, nextPageToken: result.nextPageToken || null }, 200, origin);
        }

        if (!(writeRolesByModule[moduleKey] || []).includes(role)) throw new Error("MODULE_WRITE_PERMISSION_DENIED");
        const data = input.data;
        if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("INVALID_MODULE_DATA");
        const allowed = new Set(definition.fields);
        for (const key of Object.keys(data)) if (!allowed.has(key)) throw new Error("INVALID_MODULE_FIELD");
        const record = {};
        for (const key of definition.fields) {
          const value = data[key];
          if (key === "verificationStatus" && value && String(value).toLowerCase() !== "pending") throw new Error("PAYMENT_VERIFICATION_SERVER_ONLY");
          if (moduleKey === "admissions" && key === "status" && value && String(value).toLowerCase() !== "pending") throw new Error("INVALID_MODULE_STATUS");
          if (moduleKey === "announcements" && key === "status" && value && String(value).toLowerCase() !== "draft") throw new Error("INVALID_MODULE_STATUS");
          if (value === undefined || value === null || value === "") {
            if (definition.required.includes(key)) throw new Error("INVALID_REQUIRED_FIELD");
            continue;
          }
          if (["amount","maximumScore","score","minimumScore","gradePoint","copies","availableCopies","capacity","quantity","reorderLevel","lateFeeAmount","salary","basicSalary","allowances","deductions","netSalary","durationMinutes","questionCount","weekNumber","totalMarks"].includes(key)) {
            const number = Number(value);
            if (!Number.isFinite(number) || number < 0) throw new Error("INVALID_NUMERIC_FIELD");
            record[key] = number;
           } else if (["studentIds","selectedFeeIds","classIds","subjectIds"].includes(key)) {
            if (!Array.isArray(value) || value.length > 100) throw new Error("INVALID_LIST_FIELD");
            record[key] = value.map(v => textInput(v, 100)).filter(Boolean);
          } else {
            if (typeof value !== "string" && typeof value !== "number" && typeof value !== "boolean") throw new Error("INVALID_FIELD_TYPE");
            const str = String(value).trim();
            if (str.length > 2000) throw new Error("FIELD_TOO_LONG");
            record[key] = str;
          }
        }
        const now = new Date().toISOString();
        const id = crypto.randomUUID();
        record.id = id;
        record.schoolId = targetSchoolId;
        record.createdByUid = user.uid;
        record.createdAt = now;
        record.updatedAt = now;
        record.status = record.status || "active";
        if (moduleKey === "payments") record.verificationStatus = "pending";
        if (moduleKey === "admissions") record.status = "pending";
        if (moduleKey === "announcements") record.status = "draft";
        const path = `projects/${PROJECT_ID}/databases/(default)/documents/schools/${encodeURIComponent(targetSchoolId)}/${definition.collection}/${id}`;
        const auditId = crypto.randomUUID();
        const auditPath = `projects/${PROJECT_ID}/databases/(default)/documents/schools/${encodeURIComponent(targetSchoolId)}/auditLogs/${auditId}`;
        const auditRecord = {
          id: auditId,
          schoolId: targetSchoolId,
          actorUid: user.uid,
          action: "create",
          module: moduleKey,
          recordId: id,
          createdAt: now
        };
        const write = await firestoreRequest(env, "documents:commit", {
          method: "POST",
          body: JSON.stringify({ writes: [
            { update: { name: path, fields: academicFields(record) }, currentDocument: { exists: false } },
            { update: { name: auditPath, fields: academicFields(auditRecord) }, currentDocument: { exists: false } }
          ] })
        });
        if (!write.ok) throw new Error("MODULE_SAVE_FAILED");
        return respond({ success: true, message: "Record created.", record }, 201, origin);
      } catch (error) {
        console.error("Module API failed:", moduleMatch[1], error.message);
        const status = error.message.startsWith("INVALID_") || ["SCHOOL_ID_REQUIRED","INVALID_REQUIRED_FIELD","INVALID_NUMERIC_FIELD","FIELD_TOO_LONG","PAYMENT_VERIFICATION_SERVER_ONLY","INVALID_MODULE_STATUS"].includes(error.message) ? 400
          : error.message === "SCHOOL_NOT_FOUND" ? 404
          : error.message.includes("PERMISSION") || error.message === "SCHOOL_ACCESS_DENIED" || error.message === "TEACHER_SCOPE_RESTRICTED" ? 403
          : error.message === "AUTHENTICATION_REQUIRED" ? 401 : 500;
        return respond({ success: false, error: status === 500 ? "MODULE_REQUEST_FAILED" : error.message,
          message: status === 500 ? "The request could not be completed." : undefined }, status, origin);
      }
    }

    /* UNKNOWN ROUTE */

    return respond({
      success: false,
      error: "ENDPOINT_NOT_FOUND"
    }, 404, origin);
  }
};
