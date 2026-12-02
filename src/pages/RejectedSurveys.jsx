import SurveyHistoryPage from "../components/SurveyHistoryPage";
import {
  getOperationHeadReturnedSurveys,
  getCEOReturnedSurveys,
} from "../services/surveyService";
import { useAuth } from "../context/AuthContext";

export default function RejectedSurveys() {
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
      title="Returned for Clarification"
      description={isOperationHead ? "Surveys sent back by Operation Head for clarification." : "Surveys sent back by CEO / Director for clarification."}
      stage={isOperationHead ? "OPERATION_HEAD" : "CEO"}
      decision="REJECT"
      fetchSurveys={isOperationHead ? getOperationHeadReturnedSurveys : getCEOReturnedSurveys}
    />
  );
}
