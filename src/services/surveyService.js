
import { apiGet, apiPost, apiPut } from "./api";

// ==========================================
// SURVEYOR APIs
// ==========================================

// Create a new survey draft
export const createSurvey = (surveyData) => {
  return apiPost("/api/surveys", surveyData);
};

// Update an existing survey draft
export const updateSurvey = (surveyId, surveyData) => {
  return apiPut(`/api/surveys/${surveyId}`, surveyData);
};

// Submit survey for Operation Head review
export const submitSurvey = (surveyId) => {
  return apiPost(`/api/surveys/${surveyId}/submit`);
};

// Get logged-in Surveyor's surveys
export const getMySurveys = () => {
  return apiGet("/api/surveys/my-surveys");
};

// Submit clarification response
export const submitClarificationResponse = (surveyId, response, attachments = []) => {
  return apiPost(
    `/api/surveys/${surveyId}/clarification-response`,
    {
      response,
      attachments,
    }
  );
};

// ==========================================
// OPERATION HEAD APIs
// ==========================================

// Get surveys waiting for Operation Head review
export const getOperationHeadSurveys = () => {
  return apiGet("/api/operation-head/surveys");
};

// Approve or request changes
export const submitOperationHeadDecision = (surveyId, decision, remarks = "") => {
  return apiPost(
    `/api/operation-head/surveys/${surveyId}/decision`,
    {
      decision,
      remarks,
    }
  );
};

// ==========================================
// CEO APIs
// ==========================================

// Get surveys waiting for CEO final approval
export const getCEOSurveys = () => {
  return apiGet("/api/ceo/surveys");
};

// Final approve or request changes
export const submitCEODecision = (surveyId, decision, remarks = "") => {
  return apiPost(
    `/api/ceo/surveys/${surveyId}/decision`,
    {
      decision,
      remarks,
    }
  );
};


// Add these four functions to src/services/surveyService.js.
// Existing imports and service functions should remain unchanged.


// ==========================================
// APPROVED & RETURNED SURVEYS APIs
// ==========================================

// Operation Head: Approved Surveys
export const getOperationHeadApprovedSurveys = () =>
  apiGet("/api/operation-head/approved-surveys");

// Operation Head: Returned Surveys
export const getOperationHeadReturnedSurveys = () =>
  apiGet("/api/operation-head/returned-surveys");

// CEO: Final Approved Surveys
export const getCEOApprovedSurveys = () =>
  apiGet("/api/ceo/approved-surveys");

// CEO: Returned Surveys
export const getCEOReturnedSurveys = () =>
  apiGet("/api/ceo/returned-surveys");

// DASHBOARD STATISTICS
export const getDashboardStats = () =>
  apiGet("/api/dashboard/stats");