import { useEffect, useState } from "react";
import {
  ClipboardList,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Clock,
  FileText,
  Send,
  ChevronDown,
  ChevronUp,
  Paperclip,
  ExternalLink,
} from "lucide-react";

import {
  getMySurveys,
  submitClarificationResponse,
} from "../services/surveyService";

const CLARIFICATION_STATUSES = [
  "OH_CLARIFICATION_REQUIRED",
  "CEO_CLARIFICATION_REQUIRED",
];

const RESPONSE_STATUSES = ["OH_RESPONSE_SUBMITTED", "CEO_RESPONSE_SUBMITTED"];

const statusConfig = {
  DRAFT: {
    label: "Draft",
    className: "bg-gray-100 text-gray-700",
  },
  SUBMITTED: {
    label: "Submitted",
    className: "bg-blue-100 text-blue-700",
  },
  OH_CLARIFICATION_REQUIRED: {
    label: "Operation Head Clarification",
    className: "bg-orange-100 text-orange-700",
  },
  CEO_CLARIFICATION_REQUIRED: {
    label: "CEO Clarification",
    className: "bg-orange-100 text-orange-700",
  },
  OH_RESPONSE_SUBMITTED: {
    label: "Response Submitted - Operation Head",
    className: "bg-blue-100 text-blue-700",
  },
  CEO_RESPONSE_SUBMITTED: {
    label: "Response Submitted - CEO",
    className: "bg-blue-100 text-blue-700",
  },
  OPERATION_HEAD_APPROVED: {
    label: "Operation Head Approved",
    className: "bg-green-100 text-green-700",
  },
  APPROVED: {
    label: "Finally Approved",
    className: "bg-green-100 text-green-700",
  },
};

const getSurveyList = (response) => {
  if (Array.isArray(response)) return response;
  if (Array.isArray(response?.surveys)) return response.surveys;
  if (Array.isArray(response?.data?.surveys)) return response.data.surveys;
  if (Array.isArray(response?.data)) return response.data;

  return [];
};

const getPlazaName = (survey) => {
  return (
    survey?.sections?.generalInformation?.["Project/Plaza Name"] ||
    survey?.sections?.generalInformation?.plazaName ||
    survey?.plazaName ||
    "Toll Plaza"
  );
};

const formatDate = (date) => {
  if (!date) return "—";

  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) return "—";

  return parsedDate.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const getStatus = (status) => {
  return (
    statusConfig[status] || {
      label: status || "Unknown",
      className: "bg-gray-100 text-gray-700",
    }
  );
};

const getClarification = (survey) => {
  return (
    survey?.clarification ||
    survey?.currentClarification ||
    survey?.latestClarification ||
    null
  );
};

export default function MySurveys() {
  const [surveys, setSurveys] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [expandedSurvey, setExpandedSurvey] = useState(null);

  const [responses, setResponses] = useState({});
  const [submittingSurvey, setSubmittingSurvey] = useState(null);

  const [successMessage, setSuccessMessage] = useState("");
  const [submitError, setSubmitError] = useState("");

  const fetchSurveys = async (showRefresh = false) => {
    try {
      if (showRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError("");

      const result = await getMySurveys();
      setSurveys(getSurveyList(result));
    } catch (err) {
      console.error("My surveys fetch failed:", err);

      setError(
        err?.message || "Unable to load your surveys. Please try again.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchSurveys();
  }, []);

  const handleResponseChange = (surveyId, value) => {
    setResponses((previous) => ({
      ...previous,
      [surveyId]: value,
    }));
  };

  const handleSubmitResponse = async (survey) => {
    const surveyId = survey.surveyId;
    const responseText = responses[surveyId]?.trim() || "";

    if (!responseText) {
      setSubmitError("Please enter your clarification response.");
      return;
    }

    if (responseText.length > 5000) {
      setSubmitError("Response cannot exceed 5000 characters.");
      return;
    }

    try {
      setSubmittingSurvey(surveyId);
      setSubmitError("");
      setSuccessMessage("");

      await submitClarificationResponse(surveyId, responseText, []);

      setResponses((previous) => ({
        ...previous,
        [surveyId]: "",
      }));

      setSuccessMessage(
        `Clarification response submitted successfully for ${getPlazaName(survey)}.`,
      );

      await fetchSurveys(true);
    } catch (err) {
      console.error("Clarification response failed:", err);

      setSubmitError(
        err?.message || "Unable to submit your response. Please try again.",
      );
    } finally {
      setSubmittingSurvey(null);
    }
  };

  const clarificationCount = surveys.filter((survey) =>
    CLARIFICATION_STATUSES.includes(survey.status),
  ).length;

  const responseSubmittedCount = surveys.filter((survey) =>
    RESPONSE_STATUSES.includes(survey.status),
  ).length;

  if (loading) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-10 text-center">
        <RefreshCw
          size={28}
          className="animate-spin text-[#195480] mx-auto mb-3"
        />
        <p className="text-sm text-gray-500">Loading your surveys...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#263238]">My Surveys</h2>

          <p className="text-sm text-gray-500 mt-1">
            View your surveys and respond to clarification requests.
          </p>
        </div>

        <button
          type="button"
          onClick={() => fetchSurveys(true)}
          disabled={refreshing}
          className="flex items-center gap-2 px-4 py-2.5 rounded-lg border border-gray-200 bg-white text-sm font-semibold text-[#195480] hover:bg-blue-50 disabled:opacity-50"
        >
          <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />
          Refresh
        </button>
      </div>

      {/* Statistics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-gray-200 rounded-xl p-5">
          <p className="text-sm text-gray-500">Total Surveys</p>
          <h3 className="text-2xl font-bold text-[#263238] mt-2">
            {surveys.length}
          </h3>
        </div>

        <div className="bg-white border border-orange-200 rounded-xl p-5">
          <p className="text-sm text-gray-500">Clarification Required</p>
          <h3 className="text-2xl font-bold text-orange-600 mt-2">
            {clarificationCount}
          </h3>
        </div>

        <div className="bg-white border border-blue-200 rounded-xl p-5">
          <p className="text-sm text-gray-500">Responses Submitted</p>
          <h3 className="text-2xl font-bold text-blue-700 mt-2">
            {responseSubmittedCount}
          </h3>
        </div>
      </div>

      {/* Messages */}
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-4 text-sm">
          {error}
        </div>
      )}

      {successMessage && (
        <div className="bg-green-50 border border-green-200 text-green-700 rounded-lg p-4 text-sm flex items-center gap-2">
          <CheckCircle2 size={18} />
          {successMessage}
        </div>
      )}

      {/* Survey List */}
      {surveys.length === 0 ? (
        <div className="bg-white border border-gray-200 rounded-xl p-10 text-center">
          <ClipboardList size={38} className="text-gray-400 mx-auto mb-3" />

          <h3 className="font-bold text-[#263238]">No Surveys Found</h3>

          <p className="text-sm text-gray-500 mt-2">
            Your surveys will appear here after you create one.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {surveys.map((survey) => {
            const surveyId = survey.surveyId;
            const status = getStatus(survey.status);
            const isClarification = CLARIFICATION_STATUSES.includes(
              survey.status,
            );

            const isResponseSubmitted = RESPONSE_STATUSES.includes(
              survey.status,
            );

            const clarification = getClarification(survey);

            const isExpanded = expandedSurvey === surveyId;

            return (
              <div
                key={surveyId}
                className={`bg-white border rounded-xl overflow-hidden ${
                  isClarification ? "border-orange-300" : "border-gray-200"
                }`}
              >
                {/* Survey Information */}
                <div className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <h3 className="font-bold text-lg text-[#263238]">
                        {getPlazaName(survey)}
                      </h3>

                      <p className="text-xs text-gray-500 mt-1">
                        Survey ID: {surveyId}
                      </p>

                      <p className="text-xs text-gray-500 mt-1">
                        Created: {formatDate(survey.createdAt)}
                      </p>
                    </div>

                    <span
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold ${status.className}`}
                    >
                      {status.label}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 mt-5 pt-4 border-t border-gray-100">
                    <div className="flex items-center gap-2 text-sm text-gray-500">
                      <FileText size={17} />
                      Survey Report
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setExpandedSurvey(isExpanded ? null : surveyId)
                      }
                      className="flex items-center gap-2 text-sm font-semibold text-[#195480] hover:underline"
                    >
                      {isExpanded ? "Hide Details" : "View Details"}

                      {isExpanded ? (
                        <ChevronUp size={17} />
                      ) : (
                        <ChevronDown size={17} />
                      )}
                    </button>
                  </div>
                </div>

                {/* Expanded Survey Details */}
                {isExpanded && (
                  <div className="border-t border-gray-200 bg-gray-50 p-5 space-y-5">
                    <div>
                      <h4 className="font-bold text-[#263238] mb-3">
                        Survey Information
                      </h4>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {Object.entries(
                          survey.sections?.generalInformation || {},
                        ).map(([key, value]) => (
                          <div
                            key={key}
                            className="bg-white border border-gray-200 rounded-lg p-3"
                          >
                            <p className="text-xs text-gray-500">{key}</p>
                            <p className="text-sm font-medium text-gray-800 mt-1 break-words">
                              {typeof value === "object"
                                ? JSON.stringify(value)
                                : String(value ?? "—")}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>

                    {isClarification && (
                      <div className="bg-orange-50 border border-orange-200 rounded-xl p-4 space-y-4">
                        <div className="flex items-center gap-2">
                          <AlertCircle size={21} className="text-orange-600" />

                          <h4 className="font-bold text-orange-800">
                            Clarification Requested
                          </h4>
                        </div>

                        <div className="bg-white rounded-lg border border-orange-100 p-4">
                          <p className="text-xs font-semibold text-gray-500 mb-2">
                            Reviewer Remarks
                          </p>

                          <p className="text-sm text-gray-800 whitespace-pre-wrap">
                            {clarification?.remark ||
                              clarification?.remarks ||
                              "Please contact your reviewer for clarification details."}
                          </p>

                          <p className="text-xs text-gray-500 mt-3">
                            Review Stage:{" "}
                            {clarification?.stage === "CEO"
                              ? "CEO / Director"
                              : "Operation Head"}
                          </p>
                        </div>

                        <div>
                          <label className="block text-sm font-semibold text-gray-700 mb-2">
                            Your Clarification Response *
                          </label>

                          <textarea
                            rows={5}
                            maxLength={5000}
                            value={responses[surveyId] || ""}
                            onChange={(e) =>
                              handleResponseChange(surveyId, e.target.value)
                            }
                            placeholder="Write your response to the reviewer's remarks..."
                            className="w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-sm outline-none focus:border-[#195480] focus:ring-2 focus:ring-blue-100"
                          />

                          <p className="text-xs text-gray-400 text-right mt-1">
                            {(responses[surveyId] || "").length}/5000 characters
                          </p>
                        </div>

                        {submitError && (
                          <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 text-sm">
                            {submitError}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <p className="text-xs text-gray-500">
                            Please address the reviewer's remarks before
                            submitting.
                          </p>

                          <button
                            type="button"
                            onClick={() => handleSubmitResponse(survey)}
                            disabled={submittingSurvey === surveyId}
                            className="flex items-center justify-center gap-2 bg-[#195480] hover:bg-[#123e60] text-white px-5 py-2.5 rounded-lg text-sm font-semibold disabled:opacity-50"
                          >
                            <Send size={16} />

                            {submittingSurvey === surveyId
                              ? "Submitting..."
                              : "Submit Response"}
                          </button>
                        </div>
                      </div>
                    )}

                    {isResponseSubmitted && (
                      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 flex items-start gap-3">
                        <Clock size={20} className="text-blue-700 mt-0.5" />

                        <div>
                          <h4 className="font-semibold text-blue-800">
                            Response Submitted
                          </h4>

                          <p className="text-sm text-blue-700 mt-1">
                            Your clarification response has been submitted. It
                            is now waiting for reviewer action.
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
