import { useCallback, useEffect, useState } from "react";
import {
  ClipboardList,
  Clock,
  CheckCircle,
  XCircle,
  Users,
  FileText,
  PlusCircle,
  ArrowRight,
  AlertCircle,
  RefreshCw,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { getMySurveys, getDashboardStats } from "../services/surveyService";

const dashboardConfig = {
  ADMIN: {
    title: "Administrator Dashboard",
    description: "Manage employee accounts and access.",
    cards: [{ title: "Employee Management", icon: Users }],
    actions: [
      {
        label: "Employee Management",
        path: "/dashboard/employees",
        icon: Users,
      },
    ],
  },
  SURVEYOR: {
    title: "Surveyor Dashboard",
    description: "Create and manage your toll plaza physical surveys.",
    cards: [
      { title: "My Surveys", icon: ClipboardList },
      { title: "Draft Surveys", icon: FileText },
      { title: "Pending Approval", icon: Clock },
      { title: "Approved Surveys", icon: CheckCircle },
      { title: "Clarification Required", icon: AlertCircle },
    ],
    actions: [
      {
        label: "Start New Survey",
        path: "/dashboard/new-survey",
        icon: PlusCircle,
      },
      {
        label: "View My Surveys",
        path: "/dashboard/my-surveys",
        icon: ClipboardList,
      },
      { label: "My Profile", path: "/dashboard/profile", icon: Users },
    ],
  },
  OPERATION_HEAD: {
    title: "Operation Head Dashboard",
    description: "Review submitted surveys and manage first-level approvals.",
    cards: [
      { title: "Pending Surveys", key: "pendingSurveys", icon: Clock },
      { title: "Approved Surveys", key: "approvedSurveys", icon: CheckCircle },
      { title: "Rejected Surveys", key: "rejectedSurveys", icon: XCircle },
      { title: "All Surveys", key: "allSurveys", icon: ClipboardList },
    ],
    actions: [
      {
        label: "Review Pending Surveys",
        path: "/dashboard/pending",
        icon: Clock,
      },
      {
        label: "Approved Surveys",
        path: "/dashboard/approved",
        icon: CheckCircle,
      },
      { label: "All Surveys", path: "/dashboard/surveys", icon: ClipboardList },
    ],
  },
  CEO: {
    title: "CEO / Director Dashboard",
    description:
      "Review operation-approved surveys and provide final decisions.",
    cards: [
      {
        title: "Pending Final Approval",
        key: "pendingFinalApproval",
        icon: Clock,
      },
      { title: "Approved Surveys", key: "approvedSurveys", icon: CheckCircle },
      { title: "Rejected Surveys", key: "rejectedSurveys", icon: XCircle },
      { title: "All Surveys", key: "allSurveys", icon: ClipboardList },
    ],
    actions: [
      {
        label: "Final Approval Queue",
        path: "/dashboard/pending-final",
        icon: Clock,
      },
      {
        label: "Approved Surveys",
        path: "/dashboard/approved",
        icon: CheckCircle,
      },
      { label: "Reports", path: "/dashboard/reports", icon: FileText },
    ],
  },
};

const CLARIFICATION_STATUSES = [
  "OH_CLARIFICATION_REQUIRED",
  "CEO_CLARIFICATION_REQUIRED",
];
const RESPONSE_SUBMITTED_STATUSES = [
  "OH_RESPONSE_SUBMITTED",
  "CEO_RESPONSE_SUBMITTED",
];

const getSurveyList = (response) => {
  const candidates = [
    response?.surveys,
    response?.data?.surveys,
    response?.data,
    response,
  ];
  return candidates.find(Array.isArray) || [];
};

const getPlazaName = (survey) =>
  survey?.sections?.generalInformation?.["Project/Plaza Name"] ||
  survey?.sections?.generalInformation?.plazaName ||
  survey?.plazaName ||
  "Toll Plaza";

const getSurveyId = (survey) =>
  survey?.surveyId || survey?.id || survey?.documentId || "N/A";

const getClarificationRemarks = (survey) =>
  survey?.clarification?.remark ||
  survey?.clarificationRemarks ||
  survey?.currentClarification?.remarks ||
  survey?.latestClarification?.remarks ||
  survey?.clarification?.remarks ||
  survey?.reviewRemarks ||
  "Please open your survey to check the clarification details.";

const getSurveyorCount = (title, surveys) => {
  switch (title) {
    case "My Surveys":
      return surveys.length;
    case "Draft Surveys":
      return surveys.filter((s) => s.status === "DRAFT").length;
    case "Pending Approval":
      return surveys.filter((s) =>
        [
          "SUBMITTED",
          "OH_RESPONSE_SUBMITTED",
          "OPERATION_HEAD_APPROVED",
          "CEO_RESPONSE_SUBMITTED",
        ].includes(s.status),
      ).length;
    case "Approved Surveys":
      return surveys.filter((s) => s.status === "APPROVED").length;
    case "Clarification Required":
      return surveys.filter((s) => CLARIFICATION_STATUSES.includes(s.status))
        .length;
    default:
      return 0;
  }
};

const unwrapStats = (response) => {
  const payload = response?.data ?? response;
  return payload?.stats ?? payload?.data?.stats ?? payload ?? {};
};

export default function DashboardHome() {
  const { user } = useAuth();
  const role = user?.role;
  const isSurveyor = role === "SURVEYOR";
  const needsStats = role === "OPERATION_HEAD" || role === "CEO";

  const [surveys, setSurveys] = useState([]);
  const [loadingSurveys, setLoadingSurveys] = useState(false);
  const [surveyError, setSurveyError] = useState("");
  const [stats, setStats] = useState(null);
  const [loadingStats, setLoadingStats] = useState(false);
  const [statsError, setStatsError] = useState("");

  const fetchMySurveys = useCallback(async () => {
    if (!isSurveyor) return;
    try {
      setLoadingSurveys(true);
      setSurveyError("");
      setSurveys(getSurveyList(await getMySurveys()));
    } catch (error) {
      console.error("Failed to fetch my surveys:", error);
      setSurveyError(
        error?.message || "Unable to load your surveys. Please try again.",
      );
    } finally {
      setLoadingSurveys(false);
    }
  }, [isSurveyor]);

  const fetchStats = useCallback(async () => {
    if (!needsStats) return;
    try {
      setLoadingStats(true);
      setStatsError("");
      setStats(unwrapStats(await getDashboardStats()));
    } catch (error) {
      console.error("Failed to fetch dashboard statistics:", error);
      setStatsError(
        error?.message ||
          "Unable to load dashboard statistics. Please try again.",
      );
    } finally {
      setLoadingStats(false);
    }
  }, [needsStats]);

  useEffect(() => {
    if (isSurveyor) fetchMySurveys();
    else if (needsStats) fetchStats();
  }, [isSurveyor, needsStats, fetchMySurveys, fetchStats]);

  if (!user) return null;
  const config = dashboardConfig[role];
  if (!config) {
    return (
      <div className="rounded-xl bg-red-50 p-5 text-red-600">
        Invalid employee role. Please contact administrator.
      </div>
    );
  }

  const clarificationSurveys = surveys.filter((s) =>
    CLARIFICATION_STATUSES.includes(s.status),
  );
  const responseSubmittedSurveys = surveys.filter((s) =>
    RESPONSE_SUBMITTED_STATUSES.includes(s.status),
  );
  const loading = isSurveyor ? loadingSurveys : loadingStats;
  const error = isSurveyor ? surveyError : statsError;
  const refresh = isSurveyor ? fetchMySurveys : fetchStats;

  return (
    <div className="space-y-8">
      <div>
        <p className="mb-2 text-sm text-gray-500">
          Welcome back, {user.name || user.email || "Employee"}
        </p>
        <h2 className="text-2xl font-bold text-[#263238]">{config.title}</h2>
        <p className="mt-2 text-sm text-gray-500">{config.description}</p>
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {config.cards.map((card) => {
          const Icon = card.icon;
          const value = isSurveyor
            ? getSurveyorCount(card.title, surveys)
            : (stats?.[card.key] ?? 0);
          return (
            <div
              key={card.title}
              className="rounded-xl border border-gray-200 bg-white p-5"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-500">{card.title}</p>
                  <h3 className="mt-3 text-2xl font-bold text-[#263238]">
                    {loading ? "..." : value}
                  </h3>
                </div>
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-[#195480]">
                  <Icon size={23} />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {(needsStats || isSurveyor) && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          {error && (
            <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {error}
            </p>
          )}
          <button
            type="button"
            onClick={refresh}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-gray-200 px-4 py-2 text-sm font-semibold text-[#195480] hover:bg-blue-50 disabled:opacity-50"
          >
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} />{" "}
            Refresh
          </button>
        </div>
      )}

      {isSurveyor && (
        <section className="overflow-hidden rounded-xl border border-gray-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 p-5">
            <div>
              <div className="flex items-center gap-2">
                <AlertCircle size={21} className="text-orange-600" />
                <h3 className="text-lg font-bold text-[#263238]">
                  Clarification Required
                </h3>
                {clarificationSurveys.length > 0 && (
                  <span className="rounded-full bg-orange-100 px-2.5 py-1 text-xs font-bold text-orange-700">
                    {clarificationSurveys.length} Pending
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm text-gray-500">
                Surveys returned by reviewers need your response.
              </p>
            </div>
            <button
              type="button"
              onClick={fetchMySurveys}
              disabled={loadingSurveys}
              className="flex items-center gap-2 text-sm font-semibold text-[#195480] disabled:opacity-50"
            >
              <RefreshCw
                size={16}
                className={loadingSurveys ? "animate-spin" : ""}
              />{" "}
              Refresh
            </button>
          </div>
          <div className="p-5">
            {surveyError && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {surveyError}
              </div>
            )}
            {loadingSurveys && surveys.length === 0 && (
              <p className="py-5 text-center text-sm text-gray-500">
                Loading your surveys...
              </p>
            )}
            {!loadingSurveys &&
              !surveyError &&
              clarificationSurveys.length === 0 && (
                <div className="py-7 text-center">
                  <CheckCircle
                    size={35}
                    className="mx-auto mb-3 text-green-600"
                  />
                  <p className="font-semibold text-gray-700">
                    No Clarification Pending
                  </p>
                  <p className="mt-1 text-sm text-gray-500">
                    You don't have any surveys requiring clarification.
                  </p>
                </div>
              )}
            <div className="space-y-4">
              {clarificationSurveys.map((survey) => (
                <div
                  key={getSurveyId(survey)}
                  className="rounded-xl border border-orange-200 bg-orange-50/50 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h4 className="font-bold text-[#263238]">
                        {getPlazaName(survey)}
                      </h4>
                      <p className="mt-1 text-xs text-gray-500">
                        Survey ID: {getSurveyId(survey)}
                      </p>
                    </div>
                    <span className="rounded-full bg-orange-100 px-3 py-1 text-xs font-semibold text-orange-700">
                      {survey.status === "OH_CLARIFICATION_REQUIRED"
                        ? "Operation Head Clarification"
                        : "CEO Clarification"}
                    </span>
                  </div>
                  <div className="mt-4 rounded-lg border border-orange-100 bg-white p-3">
                    <p className="mb-1 text-xs font-semibold text-gray-500">
                      Clarification Remarks
                    </p>
                    <p className="whitespace-pre-wrap text-sm text-gray-700">
                      {getClarificationRemarks(survey)}
                    </p>
                  </div>
                  <div className="mt-4 flex justify-end">
                    <Link
                      to="/dashboard/my-surveys"
                      className="inline-flex items-center gap-2 rounded-lg bg-[#195480] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#123e60]"
                    >
                      View & Respond <ArrowRight size={16} />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {isSurveyor && responseSubmittedSurveys.length > 0 && (
        <section className="rounded-xl border border-blue-200 bg-blue-50 p-5">
          <div className="flex items-start gap-3">
            <CheckCircle size={22} className="mt-0.5 text-blue-700" />
            <div>
              <h3 className="font-bold text-[#195480]">
                Clarification Response Submitted
              </h3>
              <p className="mt-1 text-sm text-gray-600">
                You have submitted clarification responses for{" "}
                {responseSubmittedSurveys.length} survey(s). They are waiting
                for reviewer action.
              </p>
              <Link
                to="/dashboard/my-surveys"
                className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-[#195480] hover:underline"
              >
                View My Surveys <ArrowRight size={15} />
              </Link>
            </div>
          </div>
        </section>
      )}

      <section className="rounded-xl border border-gray-200 bg-white p-6">
        <h3 className="text-lg font-bold text-[#263238]">Quick Actions</h3>
        <p className="mb-5 mt-1 text-sm text-gray-500">
          Access your frequently used modules.
        </p>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {config.actions.map((action) => {
            const Icon = action.icon;
            return (
              <Link
                key={action.path}
                to={action.path}
                className="group flex items-center justify-between rounded-xl border border-gray-200 p-5 transition hover:border-[#195480] hover:bg-blue-50/40"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-blue-50 text-[#195480]">
                    <Icon size={21} />
                  </div>
                  <span className="text-sm font-semibold text-gray-700">
                    {action.label}
                  </span>
                </div>
                <ArrowRight
                  size={18}
                  className="text-gray-400 group-hover:text-[#195480]"
                />
              </Link>
            );
          })}
        </div>
      </section>

      <section className="rounded-xl border border-gray-200 bg-white p-8 text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-gray-100">
          <ClipboardList size={26} className="text-gray-500" />
        </div>
        <h3 className="font-bold text-[#263238]">No Activity Available</h3>
        <p className="mt-2 text-sm text-gray-500">
          Your recent activity will appear here once the modules are connected.
        </p>
      </section>
    </div>
  );
}
