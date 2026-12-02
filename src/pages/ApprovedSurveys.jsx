import SurveyHistoryPage from "../components/SurveyHistoryPage";
import {
  getOperationHeadApprovedSurveys,
  getCEOApprovedSurveys,
} from "../services/surveyService";
import { useAuth } from "../context/AuthContext";

export default function ApprovedSurveys() {
  const { user } = useAuth();
  const isOperationHead = user?.role === "OPERATION_HEAD";

  if (!isOperationHead && user?.role !== "CEO") {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
        You are not authorized to view survey approval history.
      </div>
    );
  }

  return (
    <SurveyHistoryPage
      title="Approved Surveys"
      description={isOperationHead ? "Surveys approved by Operation Head." : "Surveys finally approved by CEO / Director."}
      stage={isOperationHead ? "OPERATION_HEAD" : "CEO"}
      decision="APPROVE"
      fetchSurveys={isOperationHead ? getOperationHeadApprovedSurveys : getCEOApprovedSurveys}
    />
  );
}
