import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock3,
  Eye,
  RefreshCw,
  X,
  Printer,
  Image as ImageIcon,
} from "lucide-react";

const formatDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const formatValue = (value) => {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
};

const getPlazaName = (survey) =>
  survey?.sections?.generalInformation?.["Project/Plaza Name"] ||
  survey?.sections?.generalInformation?.plazaName ||
  survey?.plazaName ||
  "Toll Plaza";

const getDecisionEntries = (survey, stage, decision) => {
  const entries = Array.isArray(survey?.decisionHistory)
    ? survey.decisionHistory.filter(
        (entry) => entry?.stage === stage && entry?.decision === decision,
      )
    : [];

  if (entries.length) return entries;

  if (decision === "REJECT") {
    return (
      Array.isArray(survey?.clarificationHistory)
        ? survey.clarificationHistory
        : []
    )
      .filter((entry) => entry?.stage === stage)
      .map((entry) => ({
        stage,
        decision: "REJECT",
        remarks: entry.remark || "",
        decidedAt: entry.requestedAt || null,
      }));
  }

  const isOH = stage === "OPERATION_HEAD";
  const date = isOH ? survey?.operationHeadReviewedAt : survey?.ceoReviewedAt;

  if (!date && !(stage === "CEO" && survey?.status === "APPROVED")) {
    return [];
  }

  return [
    {
      stage,
      decision: "APPROVE",
      remarks: isOH
        ? survey?.operationHeadRemarks || ""
        : survey?.ceoRemarks || "",
      decidedAt: date || survey?.updatedAt || null,
    },
  ];
};

function DetailSection({ number, title, children }) {
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="border-b border-slate-200 bg-slate-50 px-5 py-3">
        <h3 className="font-bold text-[#195480]">
          Section {number} – {title}
        </h3>
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

function DetailGrid({ data }) {
  if (!data || typeof data !== "object") {
    return <p className="text-sm text-slate-700">{formatValue(data)}</p>;
  }

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {Object.entries(data).map(([label, value]) => (
        <div key={label} className="min-w-0 border-b border-slate-100 pb-3">
          <p className="text-xs font-medium text-slate-500">{label}</p>
          <p className="mt-1 whitespace-pre-wrap break-words text-sm font-semibold text-slate-800">
            {formatValue(value)}
          </p>
        </div>
      ))}
    </div>
  );
}

function AssessmentTable({ data, type = "rating" }) {
  const entries = Object.entries(data || {});

  if (!entries.length) {
    return (
      <p className="text-sm text-slate-400">No assessment data available.</p>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[500px] text-sm">
        <thead className="bg-slate-50 text-left text-slate-600">
          <tr>
            <th className="p-3">Inspection Item</th>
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

              <td className="p-3 whitespace-pre-wrap">
                {item?.remarks || "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PhotoGallery({ photos }) {
  const categories = Object.entries(photos || {});

  const getPhotoUrl = (photo) => {
    if (typeof photo === "string") return photo;
    return photo?.url || photo?.secure_url || photo?.secureUrl || "";
  };

  return (
    <div className="space-y-5">
      {categories.map(([category, images]) => {
        const list = Array.isArray(images) ? images : [images];
        const validImages = list.filter(getPhotoUrl);

        return (
          <div key={category}>
            <h4 className="mb-3 font-semibold text-slate-700">{category}</h4>

            {validImages.length ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {validImages.map((photo, index) => {
                  const url = getPhotoUrl(photo);

                  return (
                    <a
                      key={photo?.id || photo?.publicId || index}
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group overflow-hidden rounded-xl border border-slate-200 bg-white"
                    >
                      <img
                        src={url}
                        alt={photo?.originalFilename || category}
                        className="h-48 w-full object-cover transition duration-300 group-hover:scale-105"
                        loading="lazy"
                      />
                      <div className="p-3">
                        <p className="truncate text-sm font-medium text-slate-700">
                          {photo?.originalFilename || `Photo ${index + 1}`}
                        </p>
                        <p className="mt-1 text-xs text-[#195480]">
                          Click to view full image ↗
                        </p>
                      </div>
                    </a>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-slate-400">No photos uploaded.</p>
            )}
          </div>
        );
      })}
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
        <AssessmentTable data={sections.infrastructureAssessment} />
      </DetailSection>

      <DetailSection number="3" title="Human Resource Assessment">
        <AssessmentTable data={sections.humanResourceAssessment} type="hr" />
      </DetailSection>

      <DetailSection number="4" title="Risk Assessment">
        <AssessmentTable data={sections.riskAssessment} />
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

            <tbody className="divide-y divide-slate-100">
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
          <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">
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


function SurveyDetailsModal({ survey, onClose, stage, decision }) {
  if (!survey) return null;

  const history = getDecisionEntries(survey, stage, decision);
  const isApproved = decision === "APPROVE";

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      id="survey-print-modal"
      className="fixed inset-0 z-[100] overflow-y-auto bg-slate-950/60 p-3 sm:p-6"
    >
      <div
        id="survey-print-area"
        className="mx-auto max-w-5xl rounded-2xl bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="no-print sticky top-0 z-20 flex items-center justify-between gap-4 rounded-t-2xl border-b bg-white px-5 py-4">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-bold text-[#195480]">
              {getPlazaName(survey)}
            </h2>
            <p className="text-xs text-slate-500">
              Survey ID: {survey.surveyId || survey.id || "—"}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              onClick={handlePrint}
              className="inline-flex items-center gap-2 rounded-lg bg-[#195480] px-4 py-2 text-sm font-medium text-white hover:bg-[#123f61]"
            >
              <Printer size={17} />
              <span className="hidden sm:inline">Print / Download PDF</span>
              <span className="sm:hidden">Print</span>
            </button>

            <button
              onClick={onClose}
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              aria-label="Close details"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Printable Survey Content */}
        <div className="space-y-5 p-5">
          {/* Approval / Clarification History */}
          <section
            className={`rounded-xl border p-4 ${
              isApproved
                ? "border-green-200 bg-green-50"
                : "border-orange-200 bg-orange-50"
            }`}
          >
            <div className="flex items-center gap-2">
              {isApproved ? (
                <CheckCircle2 className="text-green-700" size={21} />
              ) : (
                <Clock3 className="text-orange-700" size={21} />
              )}

              <h3
                className={`font-bold ${
                  isApproved ? "text-green-800" : "text-orange-800"
                }`}
              >
                {isApproved ? "Approval History" : "Clarification History"}
              </h3>
            </div>

            <div className="mt-4 space-y-3">
              {history.map((entry, index) => (
                <div
                  key={`${entry.decidedAt || "decision"}-${index}`}
                  className="rounded-lg border border-white bg-white p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-800">
                      {entry.decision === "APPROVE"
                        ? "Approved"
                        : "Sent back for clarification"}
                    </span>

                    <span className="text-xs text-slate-500">
                      {formatDate(entry.decidedAt || entry.requestedAt)}
                    </span>
                  </div>

                  <p className="mt-1 text-xs text-slate-500">
                    {entry.stage === "OPERATION_HEAD"
                      ? "Operation Head"
                      : "CEO / Director"}
                  </p>

                  {(entry.remarks || entry.remark) && (
                    <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">
                      {entry.remarks || entry.remark}
                    </p>
                  )}
                </div>
              ))}

              {!history.length && (
                <p className="text-sm text-slate-500">
                  No detailed decision entry is available for this record.
                </p>
              )}
            </div>
          </section>

          {/* Survey Information */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-lg border border-slate-200 p-3">
              <p className="text-xs text-slate-500">Surveyor</p>
              <p className="mt-1 text-sm font-semibold text-slate-800">
                {survey.surveyorName || survey.surveyorEmail || "—"}
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 p-3">
              <p className="text-xs text-slate-500">Created Date</p>
              <p className="mt-1 text-sm font-semibold text-slate-800">
                {formatDate(survey.createdAt)}
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 p-3">
              <p className="text-xs text-slate-500">Submitted Date</p>
              <p className="mt-1 text-sm font-semibold text-slate-800">
                {formatDate(survey.submittedAt)}
              </p>
            </div>
          </div>

          {/* Complete 10-Section Survey Report */}
          <SurveyReport survey={survey} />
        </div>
      </div>
    </div>
  );
}


export default function SurveyHistoryPage({
  title,
  description,
  stage,
  decision,
  fetchSurveys,
}) {
  const [surveys, setSurveys] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [selectedSurvey, setSelectedSurvey] = useState(null);

  const loadSurveys = useCallback(
    async (refresh = false) => {
      try {
        refresh ? setRefreshing(true) : setLoading(true);
        setError("");

        const response = await fetchSurveys();

        setSurveys(
          Array.isArray(response?.surveys)
            ? response.surveys
            : Array.isArray(response?.data?.surveys)
              ? response.data.surveys
              : [],
        );
      } catch (err) {
        setError(err?.message || "Unable to load survey history.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [fetchSurveys],
  );

  useEffect(() => {
    loadSurveys();
  }, [loadSurveys]);

  const total = useMemo(() => surveys.length, [surveys]);

  const heading =
    decision === "APPROVE" ? "Approved Surveys" : "Returned for Clarification";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">
            {title || heading}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {description ||
              `Historical ${heading.toLowerCase()} at your review stage.`}
          </p>
        </div>

        <button
          onClick={() => loadSurveys(true)}
          disabled={loading || refreshing}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />
          Refresh
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-sm text-slate-500">Total Records</p>
          <p className="mt-1 text-2xl font-bold text-slate-800">{total}</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-sm text-slate-500">Decision Type</p>
          <p className="mt-1 text-base font-semibold text-slate-800">
            {decision === "APPROVE" ? "Approved" : "Clarification Requested"}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-sm text-slate-500">Review Stage</p>
          <p className="mt-1 text-base font-semibold text-slate-800">
            {stage === "OPERATION_HEAD" ? "Operation Head" : "CEO / Director"}
          </p>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertCircle size={18} className="mt-0.5 shrink-0" />
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-slate-500">
          <RefreshCw
            size={24}
            className="mx-auto mb-3 animate-spin text-[#195480]"
          />
          Loading survey history...
        </div>
      ) : surveys.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          {decision === "APPROVE" ? (
            <CheckCircle2 size={30} className="mx-auto mb-3 text-green-600" />
          ) : (
            <Clock3 size={30} className="mx-auto mb-3 text-orange-500" />
          )}

          <h3 className="font-semibold text-slate-800">No Records Found</h3>
          <p className="mt-1 text-sm text-slate-500">
            There are no matching historical surveys at this stage yet.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="hidden grid-cols-[1.3fr_1fr_1fr_1fr_auto] gap-4 border-b bg-slate-50 px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500 md:grid">
            <span>Toll Plaza / Survey ID</span>
            <span>Surveyor</span>
            <span>Created</span>
            <span>Decision Date</span>
            <span>Action</span>
          </div>

          <div className="divide-y divide-slate-100">
            {surveys.map((survey, index) => {
              const entries = getDecisionEntries(survey, stage, decision);
              const latest = entries[entries.length - 1];

              return (
                <div
                  key={survey.surveyId || survey.id || index}
                  className="grid grid-cols-1 gap-3 px-5 py-4 md:grid-cols-[1.3fr_1fr_1fr_1fr_auto] md:items-center md:gap-4"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-800">
                      {getPlazaName(survey)}
                    </p>
                    <p className="mt-1 break-all text-xs text-slate-500">
                      {survey.surveyId || survey.id || "—"}
                    </p>
                  </div>

                  <div>
                    <p className="text-sm text-slate-700">
                      {survey.surveyorName || survey.surveyorEmail || "—"}
                    </p>
                    <p className="text-xs text-slate-500">
                      {survey.surveyorEmail || ""}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-slate-500 md:hidden">Created</p>
                    <p className="text-sm text-slate-700">
                      {formatDate(survey.createdAt)}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-slate-500 md:hidden">
                      Decision Date
                    </p>
                    <p className="text-sm text-slate-700">
                      {formatDate(
                        latest?.decidedAt ||
                          latest?.requestedAt ||
                          survey.updatedAt,
                      )}
                    </p>
                    <p className="mt-1 line-clamp-2 text-xs text-slate-500">
                      {latest?.remarks || latest?.remark || "No remarks"}
                    </p>
                  </div>

                  <button
                    onClick={() => setSelectedSurvey(survey)}
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#195480] px-3 py-2 text-sm font-medium text-white hover:bg-[#123f61]"
                  >
                    <Eye size={16} />
                    View Details
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {selectedSurvey && (
        <SurveyDetailsModal
          survey={selectedSurvey}
          onClose={() => setSelectedSurvey(null)}
          stage={stage}
          decision={decision}
        />
      )}
    </div>
  );
}
