// Add these four functions to src/services/surveyService.js.
// Existing imports and service functions should remain unchanged.

export const getOperationHeadApprovedSurveys = () =>
  apiGet("/api/operation-head/approved-surveys");

export const getOperationHeadReturnedSurveys = () =>
  apiGet("/api/operation-head/returned-surveys");

export const getCEOApprovedSurveys = () =>
  apiGet("/api/ceo/approved-surveys");

export const getCEOReturnedSurveys = () =>
  apiGet("/api/ceo/returned-surveys");
