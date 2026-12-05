export const SELECTED_ID = "schoolXSelectedSchoolId";
export const SELECTED_NAME = "schoolXSelectedSchoolName";

function cleanText(value, maxLength = 160) {
  return String(value || "")
    .trim()
    .slice(0, maxLength);
}

export function saveSelectedSchool(school) {
  const schoolId = cleanText(school?.schoolId, 120);

  if (!schoolId) {
    throw new Error("The school record did not include a valid school ID.");
  }

  const schoolName = cleanText(school?.schoolName, 160) || "My School";

  sessionStorage.setItem(SELECTED_ID, schoolId);
  sessionStorage.setItem(SELECTED_NAME, schoolName);

  return { schoolId, schoolName };
}

export function clearSelectedSchool() {
  sessionStorage.removeItem(SELECTED_ID);
  sessionStorage.removeItem(SELECTED_NAME);
}

export function getSelectedSchool() {
  const params = new URLSearchParams(location.search);

  const queryId = cleanText(params.get("schoolId"), 120);
  const queryName = cleanText(params.get("schoolName"), 160);

  const storedId = cleanText(
    sessionStorage.getItem(SELECTED_ID),
    120
  );

  const storedName = cleanText(
    sessionStorage.getItem(SELECTED_NAME),
    160
  );

  const schoolId = queryId || storedId;
  const schoolName = queryName || storedName || "My School";

  if (schoolId) {
    sessionStorage.setItem(SELECTED_ID, schoolId);
    sessionStorage.setItem(SELECTED_NAME, schoolName);
  }

  return { schoolId, schoolName };
}

export function schoolUrl(page, school) {
  const params = new URLSearchParams();

  if (school?.schoolId) {
    params.set("schoolId", cleanText(school.schoolId, 120));
  }

  if (school?.schoolName) {
    params.set("schoolName", cleanText(school.schoolName, 160));
  }

  const query = params.toString();

  return `./${page}${query ? `?${query}` : ""}`;
}
