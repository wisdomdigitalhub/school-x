
export const SELECTED_ID = "schoolXSelectedSchoolId";
export const SELECTED_NAME = "schoolXSelectedSchoolName";

export function saveSelectedSchool(school) {
  if (!school?.schoolId) throw new Error("The school record did not include a school ID.");
  sessionStorage.setItem(SELECTED_ID, school.schoolId);
  sessionStorage.setItem(SELECTED_NAME, school.schoolName || "My School");
}
export function clearSelectedSchool() {
  sessionStorage.removeItem(SELECTED_ID);
  sessionStorage.removeItem(SELECTED_NAME);
}
export function getSelectedSchool() {
  const params = new URLSearchParams(location.search);
  const schoolId = params.get("schoolId") || sessionStorage.getItem(SELECTED_ID);
  const schoolName = params.get("schoolName") || sessionStorage.getItem(SELECTED_NAME) || "My School";
  if (schoolId) {
    sessionStorage.setItem(SELECTED_ID, schoolId);
    sessionStorage.setItem(SELECTED_NAME, schoolName);
  }
  return { schoolId, schoolName };
}
export function schoolUrl(page, school) {
  const params = new URLSearchParams();
  if (school?.schoolId) params.set("schoolId", school.schoolId);
  if (school?.schoolName) params.set("schoolName", school.schoolName);
  return `./${page}${params.size ? `?${params.toString()}` : ""}`;
}
