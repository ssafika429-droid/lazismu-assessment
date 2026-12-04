export function getNotificationDestination(notification) {
  const explicitPath = [
    notification?.targetRoute,
    notification?.link,
    notification?.route,
  ].find((path) => typeof path === "string" && path.length > 0);

  if (explicitPath) return { path: explicitPath };

  const assessmentId = notification?.assessment_id;
  const validAssessmentId =
    (typeof assessmentId === "number" &&
      Number.isSafeInteger(assessmentId) &&
      assessmentId > 0) ||
    (typeof assessmentId === "string" && /^[1-9]\d*$/.test(assessmentId));

  return validAssessmentId
    ? { path: "/detail-asesmen", state: { assessmentId } }
    : null;
}
