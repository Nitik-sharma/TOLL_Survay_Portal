import { useEffect, useState } from "react";
import {
  ClipboardList,
  RefreshCw,
  Eye,
  CalendarDays,
  User,
  MapPin,
  AlertCircle,
  CheckCircle2,
  LoaderCircle,
  Send,
  X,
} from "lucide-react";

import {
  getOperationHeadSurveys,
  submitOperationHeadDecision,
} from "../services/surveyService";

const getPlazaName = (survey) =>
  survey?.sections?.generalInformation?.["Project/Plaza Name"] ||
  survey?.plazaName ||
  survey?.surveyId ||
  "Untitled Survey";

const getSurveyorName = (survey) =>
  survey?.surveyorName ||
  survey?.createdByName ||
  survey?.surveyorEmail ||
  "Surveyor";

function DetailSection({ number, title, children }) {
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="border-b bg-slate-50 px-5 py-3">
        <h3 className="font-bold text-[#195480]">
          Section {number} – {title}
        </h3>
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

function DetailGrid({ data }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {Object.entries(data || {}).map(([label, value]) => (
        <div key={label} className="border-b border-slate-100 pb-3">
          <p className="text-xs font-medium text-slate-500">{label}</p>
          <p className="mt-1 whitespace-pre-wrap text-sm font-semibold text-slate-800">
            {typeof value === "object" ? JSON.stringify(value) : value || "—"}
          </p>
        </div>
      ))}
    </div>
  );
}

function AssessmentTable({ data, type }) {
  const entries = Object.entries(data || {});

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[500px] text-sm">
        <thead className="bg-slate-50 text-left text-slate-600">
          <tr>
            <th className="p-3">Item</th>
            {type === "hr" ? (
              <>
                <th className="p-3">Existing Strength</th>
                <th className="p-3">Required Strength</th>
              </>
            ) : (
              <th className="p-3">Rating</th>
            )}
            <th className="p-3">Remarks</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {entries.map(([name, item]) => (
            <tr key={name}>
              <td className="p-3 font-medium text-slate-700">{name}</td>
              {type === "hr" ? (
                <>
                  <td className="p-3">{item?.existingStrength || "—"}</td>
                  <td className="p-3">{item?.requiredStrength || "—"}</td>
                </>
              ) : (
                <td className="p-3">{item?.rating || "—"}</td>
              )}
              <td className="p-3">{item?.remarks || "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PhotoGallery({ photos }) {
  const categories = Object.entries(photos || {});

  return (
    <div className="space-y-5">
      {categories.map(([category, images]) => (
        <div key={category}>
          <h4 className="mb-3 font-semibold text-slate-700">{category}</h4>

          {Array.isArray(images) && images.length > 0 ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {images.map((photo, index) => (
                <a
                  key={photo.id || photo.publicId || index}
                  href={photo.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group overflow-hidden rounded-xl border border-slate-200"
                  title="Click to open full image"
                >
                  <img
                    src={photo.url}
                    alt={photo.originalFilename || category}
                    className="h-48 w-full object-cover transition duration-300 group-hover:scale-105"
                    loading="lazy"
                  />
                  <div className="p-3">
                    <p className="truncate text-sm font-medium text-slate-700">
                      {photo.originalFilename || `Photo ${index + 1}`}
                    </p>
                    <p className="mt-1 text-xs text-[#195480]">
                      Click to view full image ↗
                    </p>
                  </div>
                </a>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-400">No photos uploaded.</p>
          )}
        </div>
      ))}
    </div>
  );
}

function SurveyReport({ survey }) {
  const sections = survey?.sections || {};

  return (
    <div className="space-y-5">
      <DetailSection number="1" title="General Information">
        <DetailGrid data={sections.generalInformation} />
      </DetailSection>

      <DetailSection number="2" title="Toll Plaza Infrastructure Assessment">
        <AssessmentTable
          data={sections.infrastructureAssessment}
          type="rating"
        />
      </DetailSection>

      <DetailSection number="3" title="Human Resource Assessment">
        <AssessmentTable data={sections.humanResourceAssessment} type="hr" />
      </DetailSection>

      <DetailSection number="4" title="Risk Assessment">
        <AssessmentTable data={sections.riskAssessment} type="rating" />
      </DetailSection>

      <DetailSection number="5" title="Toll Bypass Route Inspection">
        <DetailGrid
          data={{
            "Unauthorized Route Available": sections.bypassInspection?.answer,
            Remarks: sections.bypassInspection?.remarks,
            "Route Details": sections.bypassInspection?.routeDetails,
          }}
        />
        {sections.bypassInspection?.photos?.length > 0 && (
          <div className="mt-4">
            <PhotoGallery
              photos={{
                "Bypass Route Photos": sections.bypassInspection.photos,
              }}
            />
          </div>
        )}
      </DetailSection>

      <DetailSection number="6" title="Photographic Evidence">
        <PhotoGallery photos={sections.photographicEvidence} />
      </DetailSection>

      <DetailSection number="7" title="Estimated Monthly Operating Cost">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50">
              <tr>
                <th className="p-3 text-left">Cost Head</th>
                <th className="p-3 text-right">Amount (₹)</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {Object.entries(sections.operatingCost || {}).map(
                ([head, amount]) => (
                  <tr key={head}>
                    <td className="p-3">{head}</td>
                    <td className="p-3 text-right font-medium">
                      ₹{Number(amount || 0).toLocaleString("en-IN")}
                    </td>
                  </tr>
                ),
              )}
            </tbody>
            <tfoot className="bg-slate-50 font-bold">
              <tr>
                <td className="p-3">Total Monthly Cost</td>
                <td className="p-3 text-right">
                  ₹
                  {Object.values(sections.operatingCost || {})
                    .reduce((sum, value) => sum + (Number(value) || 0), 0)
                    .toLocaleString("en-IN")}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </DetailSection>

      <DetailSection number="8" title="Major Observations / Deficiencies">
        <p className="whitespace-pre-wrap text-sm text-slate-700">
          {sections.majorObservations || "—"}
        </p>
      </DetailSection>

      <DetailSection number="9" title="Recommendation">
        <p className="font-semibold text-slate-800">
          {sections.recommendation?.selection || "—"}
        </p>
        {sections.recommendation?.conditions && (
          <p className="mt-2 text-sm text-slate-600">
            {sections.recommendation.conditions}
          </p>
        )}
      </DetailSection>

      <DetailSection number="10" title="Survey Report Verified By">
        <DetailGrid data={sections.verifiedBy} />
      </DetailSection>
    </div>
  );
}

const formatDate = (value) => {
  if (!value) return "Not available";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Not available";

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

export default function OperationHeadPendingSurveys() {
  const [surveys, setSurveys] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedSurvey, setSelectedSurvey] = useState(null);
  const [decisionRemarks, setDecisionRemarks] = useState("");
  const [decisionLoading, setDecisionLoading] = useState(false);
  const [decisionError, setDecisionError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const fetchSurveys = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await getOperationHeadSurveys();

      setSurveys(Array.isArray(response?.surveys) ? response.surveys : []);
    } catch (err) {
      setError(err.message || "Unable to load pending surveys.");
    } finally {
      setLoading(false);
    }
  };

  const handleDecision = async (decision) => {
    if (!selectedSurvey) return;

    const remarks = decisionRemarks.trim();

    if (decision === "REJECT" && !remarks) {
      setDecisionError(
        "Please enter clarification remarks before requesting changes.",
      );
      return;
    }

    const surveyId = selectedSurvey.surveyId || selectedSurvey.id;

    if (!surveyId) {
      setDecisionError("Survey ID is missing. Please refresh and try again.");
      return;
    }

    try {
      setDecisionLoading(true);
      setDecisionError("");

      const response = await submitOperationHeadDecision(
        surveyId,
        decision,
        remarks,
      );

      setSelectedSurvey(null);
      setDecisionRemarks("");
      setSuccessMessage(
        response?.message ||
          (decision === "APPROVE"
            ? "Survey approved and forwarded to CEO."
            : "Survey sent back to Surveyor for clarification."),
      );

      await fetchSurveys();
    } catch (err) {
      setDecisionError(
        err?.message || "Unable to save the decision. Please try again.",
      );
    } finally {
      setDecisionLoading(false);
    }
  };

  useEffect(() => {
    fetchSurveys();
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Pending Surveys</h1>
          <p className="mt-1 text-sm text-slate-500">
            Review surveys submitted by Surveyors.
          </p>
        </div>

        <button
          onClick={fetchSurveys}
          disabled={loading}
          className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-sm text-slate-500">Pending Reviews</p>
          <p className="mt-2 text-3xl font-bold text-[#195480]">
            {surveys.length}
          </p>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertCircle size={20} />
          <span>{error}</span>
        </div>
      )}

      {successMessage && (
        <div className="flex items-center gap-3 rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-800">
          <CheckCircle2 size={20} />
          <span>{successMessage}</span>
          <button
            onClick={() => setSuccessMessage("")}
            className="ml-auto text-green-700 hover:text-green-900"
            aria-label="Dismiss success message"
          >
            <X size={18} />
          </button>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center rounded-xl border bg-white p-12 text-slate-500">
          <LoaderCircle className="mr-2 animate-spin" size={20} />
          Loading surveys...
        </div>
      ) : surveys.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
          <ClipboardList size={42} className="mx-auto text-slate-300" />
          <h2 className="mt-4 text-lg font-semibold text-slate-700">
            No Pending Surveys
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            Submitted surveys will appear here for your review.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-5 py-4 font-semibold">Toll Plaza</th>
                  <th className="px-5 py-4 font-semibold">Survey ID</th>
                  <th className="px-5 py-4 font-semibold">Surveyor</th>
                  <th className="px-5 py-4 font-semibold">Submitted</th>
                  <th className="px-5 py-4 font-semibold">Status</th>
                  <th className="px-5 py-4 text-right font-semibold">Action</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {surveys.map((survey, index) => (
                  <tr
                    key={survey.surveyId || survey.id || index}
                    className="hover:bg-slate-50"
                  >
                    <td className="px-5 py-4 font-semibold text-slate-800">
                      {getPlazaName(survey)}
                    </td>

                    <td className="px-5 py-4 text-slate-600">
                      {survey.surveyId || survey.id || "N/A"}
                    </td>

                    <td className="px-5 py-4 text-slate-600">
                      {getSurveyorName(survey)}
                    </td>

                    <td className="px-5 py-4 text-slate-600">
                      {formatDate(survey.submittedAt || survey.createdAt)}
                    </td>

                    <td className="px-5 py-4">
                      <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
                        {survey.status || "SUBMITTED"}
                      </span>
                    </td>

                    <td className="px-5 py-4 text-right">
                      <button
                        onClick={() => setSelectedSurvey(survey)}
                        className="inline-flex items-center gap-2 rounded-lg bg-[#195480] px-3 py-2 text-xs font-semibold text-white hover:bg-[#123f61]"
                      >
                        <Eye size={15} />
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {selectedSurvey && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl bg-white shadow-xl">
            <div className="sticky top-0 flex items-center justify-between border-b bg-white p-5">
              <div>
                <h2 className="text-lg font-bold text-slate-800">
                  Survey Details
                </h2>
                <p className="text-xs text-slate-500">
                  {selectedSurvey.surveyId}
                </p>
              </div>

              <button
                onClick={() => setSelectedSurvey(null)}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-5 p-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex items-center gap-3">
                  <MapPin className="text-[#195480]" size={19} />
                  <div>
                    <p className="text-xs text-slate-500">Toll Plaza</p>
                    <p className="font-semibold text-slate-800">
                      {getPlazaName(selectedSurvey)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <User className="text-[#195480]" size={19} />
                  <div>
                    <p className="text-xs text-slate-500">Surveyor</p>
                    <p className="font-semibold text-slate-800">
                      {getSurveyorName(selectedSurvey)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <CalendarDays className="text-[#195480]" size={19} />
                  <div>
                    <p className="text-xs text-slate-500">Submission Date</p>
                    <p className="font-semibold text-slate-800">
                      {formatDate(
                        selectedSurvey.submittedAt || selectedSurvey.createdAt,
                      )}
                    </p>
                  </div>
                </div>
              </div>

              {/* Clarification History and Surveyor Response */}
              {Array.isArray(selectedSurvey.clarificationHistory) &&
                selectedSurvey.clarificationHistory.length > 0 && (
                  <section className="rounded-xl border border-blue-200 bg-blue-50 p-5">
                    <h3 className="text-lg font-bold text-[#195480]">
                      Clarification & Surveyor Response
                    </h3>

                    {selectedSurvey.clarificationHistory.map((item, index) => (
                      <div
                        key={`${item.requestedAt || index}-${index}`}
                        className="mt-4 rounded-lg border border-slate-200 bg-white p-4"
                      >
                        <p className="text-xs font-semibold uppercase text-slate-500">
                          {item.stage === "OPERATION_HEAD"
                            ? "Operation Head Remarks"
                            : "CEO Remarks"}
                        </p>

                        <p className="mt-2 whitespace-pre-wrap text-sm text-slate-800">
                          {item.remark || "No remarks available"}
                        </p>

                        <p className="mt-2 text-xs text-slate-500">
                          Requested: {formatDate(item.requestedAt)}
                        </p>

                        <div className="mt-4 border-t border-slate-100 pt-4">
                          <p className="text-xs font-semibold uppercase text-green-700">
                            Surveyor Response
                          </p>

                          <p className="mt-2 whitespace-pre-wrap text-sm text-slate-800">
                            {item.response || "Response not submitted yet"}
                          </p>

                          {item.respondedAt && (
                            <p className="mt-2 text-xs text-slate-500">
                              Responded: {formatDate(item.respondedAt)}
                            </p>
                          )}

                          {Array.isArray(item.attachments) &&
                            item.attachments.length > 0 && (
                              <div className="mt-3 space-y-2">
                                <p className="text-xs font-semibold text-slate-600">
                                  Response Attachments
                                </p>

                                {item.attachments.map(
                                  (url, attachmentIndex) => (
                                    <a
                                      key={attachmentIndex}
                                      href={url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="block text-sm font-medium text-blue-600 underline"
                                    >
                                      View Attachment {attachmentIndex + 1}
                                    </a>
                                  ),
                                )}
                              </div>
                            )}
                        </div>
                      </div>
                    ))}
                  </section>
                )}

              <SurveyReport survey={selectedSurvey} />

              <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-5">
                <div>
                  <h3 className="font-bold text-slate-800">Review Decision</h3>
                  <p className="mt-1 text-sm text-slate-500">
                    Add remarks if required. Clarification remarks are mandatory
                    when requesting changes.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="operation-head-remarks"
                    className="mb-2 block text-sm font-semibold text-slate-700"
                  >
                    Remarks
                  </label>
                  <textarea
                    id="operation-head-remarks"
                    value={decisionRemarks}
                    onChange={(event) => {
                      setDecisionRemarks(event.target.value);
                      if (decisionError) setDecisionError("");
                    }}
                    rows={4}
                    maxLength={2000}
                    placeholder="Enter review remarks or explain what the Surveyor needs to clarify..."
                    disabled={decisionLoading}
                    className="w-full resize-y rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-[#195480] focus:ring-2 focus:ring-[#195480]/15 disabled:bg-slate-100"
                  />
                  <p className="mt-1 text-right text-xs text-slate-400">
                    {decisionRemarks.length}/2000
                  </p>
                </div>

                {decisionError && (
                  <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                    <AlertCircle size={18} className="mt-0.5 shrink-0" />
                    <span>{decisionError}</span>
                  </div>
                )}

                <div className="flex flex-wrap justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => handleDecision("REJECT")}
                    disabled={decisionLoading}
                    className="inline-flex items-center gap-2 rounded-lg border border-amber-300 bg-white px-4 py-2.5 text-sm font-semibold text-amber-800 hover:bg-amber-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {decisionLoading ? (
                      <LoaderCircle size={16} className="animate-spin" />
                    ) : (
                      <Send size={16} />
                    )}
                    Request Changes
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDecision("APPROVE")}
                    disabled={decisionLoading}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#578A48] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#47743a] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {decisionLoading ? (
                      <LoaderCircle size={16} className="animate-spin" />
                    ) : (
                      <CheckCircle2 size={16} />
                    )}
                    Approve & Forward to CEO
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
