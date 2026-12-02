import { useEffect, useState } from "react";
import {
  ClipboardList,
  RefreshCw,
  Eye,
  CalendarDays,
  User,
  MapPin,
  AlertCircle,
  LoaderCircle,
  X,
  CheckCircle,
  MessageSquare,
} from "lucide-react";
import { generateApprovedSurveyPDF } from "../utils/generateApprovedSurveyPDF";

import { getCEOSurveys, submitCEODecision } from "../services/surveyService";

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

const formatDate = (value) => {
  if (!value) return "Not available";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Not available";

  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

function DetailSection({ title, children }) {
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="border-b bg-slate-50 px-5 py-3">
        <h3 className="font-bold text-[#195480]">{title}</h3>
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}


function RatingBadge({ value }) {
  const rating = String(value || "").toLowerCase();

  const styles = {
    good: "bg-green-100 text-green-700 border-green-200",
    average: "bg-amber-100 text-amber-700 border-amber-200",
    poor: "bg-red-100 text-red-700 border-red-200",
    low: "bg-green-100 text-green-700 border-green-200",
    medium: "bg-amber-100 text-amber-700 border-amber-200",
    high: "bg-red-100 text-red-700 border-red-200",
  };

  return (
    <span
      className={`inline-flex rounded-full border px-3 py-1 text-xs font-bold capitalize ${
        styles[rating] || "bg-slate-100 text-slate-700 border-slate-200"
      }`}
    >
      {String(value)}
    </span>
  );
}

function RenderValue({ value }) {
  if (value === null || value === undefined || value === "") {
    return <span className="text-slate-400">—</span>;
  }

  if (Array.isArray(value)) {
    if (value.length === 0) {
      return <span className="text-slate-400">—</span>;
    }

    return (
      <div className="space-y-2">
        {value.map((item, index) => (
          <div key={index} className="rounded-lg bg-slate-50 p-3">
            <RenderValue value={item} />
          </div>
        ))}
      </div>
    );
  }

  if (typeof value === "object") {
    if (value.rating !== undefined) {
      return (
        <div className="flex flex-wrap items-center gap-2">
          <RatingBadge value={value.rating} />

          {Object.entries(value)
            .filter(([key]) => key !== "rating")
            .map(([key, item]) => (
              <div key={key} className="w-full">
                <span className="text-xs font-medium text-slate-500">
                  {key}:{" "}
                </span>
                <RenderValue value={item} />
              </div>
            ))}
        </div>
      );
    }

    return (
      <div className="space-y-2">
        {Object.entries(value).map(([key, item]) => (
          <div
            key={key}
            className="border-b border-slate-100 pb-2 last:border-0"
          >
            <p className="text-xs font-medium text-slate-500">{key}</p>

            <div className="mt-1 text-sm font-semibold text-slate-800">
              <RenderValue value={item} />
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <span className="whitespace-pre-wrap break-words">{String(value)}</span>
  );
}

function ValueGrid({ data }) {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return <p className="text-sm text-slate-500">No information available.</p>;
  }

  return (
    <div className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
      {Object.entries(data).map(([label, value]) => (
        <div key={label} className="min-w-0 border-b border-slate-100 py-4">
          <p className="mb-2 text-xs font-medium text-slate-500">{label}</p>

          <div className="text-sm font-semibold text-slate-800">
            <RenderValue value={value} />
          </div>
        </div>
      ))}
    </div>
  );
}


function PhotoGallery({ data }) {
  const groups = [];

  const collectPhotos = (value, label = "Photos") => {
    if (Array.isArray(value)) {
      const photos = value.filter(
        (item) => item && typeof item === "object" && item.url,
      );

      if (photos.length) groups.push({ label, photos });
      return;
    }

    if (value && typeof value === "object") {
      Object.entries(value).forEach(([key, item]) => {
        collectPhotos(item, key);
      });
    }
  };

  collectPhotos(data);

  if (!groups.length) {
    return <p className="text-sm text-slate-400">No photos uploaded.</p>;
  }

  return (
    <div className="space-y-5">
      {groups.map((group) => (
        <div key={group.label}>
          <h4 className="mb-3 font-semibold text-slate-700">{group.label}</h4>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {group.photos.map((photo, index) => (
              <a
                key={photo.id || photo.publicId || index}
                href={photo.url}
                target="_blank"
                rel="noopener noreferrer"
                className="overflow-hidden rounded-xl border border-slate-200"
              >
                <img
                  src={photo.url}
                  alt={photo.originalFilename || group.label}
                  className="h-44 w-full object-cover"
                  loading="lazy"
                />
                <p className="truncate p-3 text-xs text-slate-600">
                  {photo.originalFilename || `Photo ${index + 1}`}
                </p>
              </a>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function SurveyReport({ survey }) {
  const sections = survey?.sections || {};

  const sectionLabels = [
    ["generalInformation", "1. General Information"],
    ["infrastructureAssessment", "2. Toll Plaza Infrastructure Assessment"],
    ["humanResourceAssessment", "3. Human Resource Assessment"],
    ["riskAssessment", "4. Risk Assessment"],
    ["bypassInspection", "5. Toll Bypass Route Inspection"],
    ["photographicEvidence", "6. Photographic Evidence"],
    ["operatingCost", "7. Estimated Monthly Operating Cost"],
    ["majorObservations", "8. Major Observations / Deficiencies"],
    ["recommendation", "9. Recommendation"],
    ["verifiedBy", "10. Survey Report Verified By"],
  ];

  return (
    <div className="space-y-4">
      {sectionLabels.map(([key, title]) => (
        <DetailSection key={key} title={title}>
          {key === "photographicEvidence" || key === "bypassInspection" ? (
            <>
              {key === "bypassInspection" && <ValueGrid data={sections[key]} />}
              <div className={key === "bypassInspection" ? "mt-4" : ""}>
                <PhotoGallery data={sections[key]} />
              </div>
            </>
          ) : key === "majorObservations" ? (
            <p className="whitespace-pre-wrap text-sm text-slate-700">
              {sections[key] || "—"}
            </p>
          ) : (
            <ValueGrid data={sections[key]} />
          )}
        </DetailSection>
      ))}
    </div>
  );
}

export default function CEOPendingFinalApproval() {
  const [surveys, setSurveys] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedSurvey, setSelectedSurvey] = useState(null);
  const [remarks, setRemarks] = useState("");
  const [processing, setProcessing] = useState(false);

  const fetchSurveys = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await getCEOSurveys();

      setSurveys(Array.isArray(response?.surveys) ? response.surveys : []);
    } catch (err) {
      setError(err.message || "Unable to load surveys for final approval.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSurveys();
  }, []);

  const handleDecision = async (decision) => {
    if (!selectedSurvey) return;

    if (decision === "REJECT" && !remarks.trim()) {
      setError(
        "Please enter clarification remarks before sending the survey back.",
      );
      return;
    }

    const confirmed = window.confirm(
      decision === "APPROVE"
        ? "Are you sure you want to give final approval to this survey?"
        : "Send this survey back to the Surveyor for clarification?",
    );

    if (!confirmed) return;

    try {
      setProcessing(true);
      setError("");

      const response = await submitCEODecision(
        selectedSurvey.surveyId || selectedSurvey.id,
        decision,
        remarks.trim(),
      );

      if (decision === "APPROVE") {
        const approvedSurvey = {
          ...selectedSurvey,
          status: "APPROVED",
          ceoRemarks: remarks.trim(),
          ceoReviewedAt:
            response?.result?.ceoReviewedAt ||
            response?.result?.reviewedAt ||
            new Date().toISOString(),
          ceoReviewerEmail:
            response?.result?.ceoReviewerEmail ||
            response?.result?.reviewerEmail ||
            "",
        };

        await generateApprovedSurveyPDF(approvedSurvey, response?.result || {});
      }

      setSelectedSurvey(null);
      setRemarks("");
      await fetchSurveys();

      setSelectedSurvey(null);
      setRemarks("");
      await fetchSurveys();
    } catch (err) {
      setError(err.message || "Unable to save CEO decision.");
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">
            Pending Final Approval
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Review surveys approved by the Operation Head.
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

      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <p className="text-sm text-slate-500">Awaiting CEO Decision</p>
        <p className="mt-2 text-3xl font-bold text-[#195480]">
          {surveys.length}
        </p>
      </div>

      {error && (
        <div className="flex items-center gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertCircle size={20} />
          <span>{error}</span>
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
            No Pending Final Approvals
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            Operation Head-approved surveys will appear here.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[750px] text-left text-sm">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-5 py-4">Toll Plaza</th>
                  <th className="px-5 py-4">Survey ID</th>
                  <th className="px-5 py-4">Surveyor</th>
                  <th className="px-5 py-4">Last Updated</th>
                  <th className="px-5 py-4">Status</th>
                  <th className="px-5 py-4 text-right">Action</th>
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
                      {formatDate(survey.updatedAt || survey.createdAt)}
                    </td>
                    <td className="px-5 py-4">
                      <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
                        {survey.status || "OPERATION_HEAD_APPROVED"}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-right">
                      <button
                        onClick={() => {
                          setSelectedSurvey(survey);
                          setRemarks("");
                          setError("");
                        }}
                        className="inline-flex items-center gap-2 rounded-lg bg-[#195480] px-3 py-2 text-xs font-semibold text-white hover:bg-[#123f61]"
                      >
                        <Eye size={15} />
                        Review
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
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-3 sm:p-5">
          <div className="max-h-[94vh] w-full max-w-5xl overflow-y-auto rounded-xl bg-[#F4F6F8] shadow-xl">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b bg-white p-5">
              <div>
                <h2 className="text-lg font-bold text-slate-800">
                  CEO Final Review
                </h2>
                <p className="text-xs text-slate-500">
                  {selectedSurvey.surveyId}
                </p>
              </div>

              <button
                onClick={() => setSelectedSurvey(null)}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-5 p-5">
              <div className="rounded-xl border border-slate-200 bg-white p-5">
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
                      <p className="text-xs text-slate-500">Survey Date</p>
                      <p className="font-semibold text-slate-800">
                        {formatDate(
                          selectedSurvey.submittedAt ||
                            selectedSurvey.createdAt,
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <CheckCircle className="text-green-600" size={19} />
                    <div>
                      <p className="text-xs text-slate-500">Current Stage</p>
                      <p className="font-semibold text-green-700">
                        Approved by Operation Head
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {selectedSurvey.approvalHistory?.length > 0 && (
                <DetailSection title="Approval History">
                  <div className="space-y-3">
                    {selectedSurvey.approvalHistory.map((item, index) => (
                      <div
                        key={item.id || index}
                        className="rounded-lg border border-slate-200 p-4"
                      >
                        <p className="font-semibold text-slate-800">
                          {item.stage || item.role || "Review"}
                        </p>
                        <p className="mt-1 text-sm text-slate-600">
                          Decision: {item.decision || "—"}
                        </p>
                        <p className="mt-1 text-sm text-slate-600">
                          Remarks: {item.remarks || "—"}
                        </p>
                        <p className="mt-1 text-xs text-slate-400">
                          {formatDate(item.reviewedAt || item.createdAt)}
                        </p>
                      </div>
                    ))}
                  </div>
                </DetailSection>
              )}

              {selectedSurvey.clarificationHistory?.length > 0 && (
                <DetailSection title="Clarification History">
                  <div className="space-y-3">
                    {selectedSurvey.clarificationHistory.map((item, index) => (
                      <div
                        key={item.id || index}
                        className="rounded-lg border border-slate-200 p-4"
                      >
                        <p className="font-semibold text-slate-800">
                          {item.stage || "Clarification"}
                        </p>
                        <p className="mt-2 text-sm text-slate-600">
                          Request: {item.remark || "—"}
                        </p>
                        <p className="mt-2 text-sm text-slate-600">
                          Surveyor Response: {item.response || "Not submitted"}
                        </p>
                        {item.attachments?.length > 0 && (
                          <div className="mt-2 space-y-1">
                            {item.attachments.map((url, attachmentIndex) => (
                              <a
                                key={attachmentIndex}
                                href={url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="block text-sm text-[#195480] underline"
                              >
                                View attachment {attachmentIndex + 1}
                              </a>
                            ))}
                          </div>
                        )}
                        <p className="mt-2 text-xs text-slate-400">
                          {formatDate(item.respondedAt || item.requestedAt)}
                        </p>
                      </div>
                    ))}
                  </div>
                </DetailSection>
              )}

              <SurveyReport survey={selectedSurvey} />

              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="mb-3 flex items-center gap-2">
                  <MessageSquare size={18} className="text-[#195480]" />
                  <h3 className="font-bold text-slate-800">CEO Remarks</h3>
                </div>

                <textarea
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  rows={4}
                  maxLength={2000}
                  placeholder="Enter clarification remarks if changes are required..."
                  className="w-full rounded-lg border border-slate-300 p-3 text-sm outline-none focus:border-[#195480] focus:ring-2 focus:ring-[#195480]/10"
                />
                <p className="mt-1 text-right text-xs text-slate-400">
                  {remarks.length}/2000
                </p>

                <div className="mt-4 flex flex-wrap justify-end gap-3">
                  <button
                    onClick={() => handleDecision("REJECT")}
                    disabled={processing}
                    className="rounded-lg border border-red-300 px-4 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                  >
                    Request Changes
                  </button>

                  <button
                    onClick={() => handleDecision("APPROVE")}
                    disabled={processing}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#578A48] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#456f39] disabled:opacity-50"
                  >
                    {processing ? (
                      <LoaderCircle size={17} className="animate-spin" />
                    ) : (
                      <CheckCircle size={17} />
                    )}
                    Final Approve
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
