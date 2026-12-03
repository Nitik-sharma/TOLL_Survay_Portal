import { useCallback, useEffect, useState } from "react";
import {
  Users,
  Clock,
  CheckCircle,
  XCircle,
  RefreshCw,
  Mail,
  Phone,
  MapPin,
  BriefcaseBusiness,
  ShieldCheck,
  Loader2,
} from "lucide-react";

import { auth } from "../firebase";
import { useAuth } from "../context/AuthContext";

const API_URL =
  "https://nextgen-survey-backend.adminnextgenprimewaysolution26.workers.dev";

const tabs = [
  { label: "Pending", value: "PENDING", icon: Clock },
  { label: "Approved", value: "APPROVED", icon: CheckCircle },
  { label: "Rejected", value: "REJECTED", icon: XCircle },
];

export default function CEOEmployeeApprovals() {
  const { user } = useAuth();

  const [activeTab, setActiveTab] = useState("PENDING");
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [rejectionReasons, setRejectionReasons] = useState({});

  // Get Firebase ID token for backend authentication.
  const getToken = async () => {
    const currentUser = auth.currentUser;

    if (!currentUser) {
      throw new Error("Please login again.");
    }

    return await currentUser.getIdToken();
  };

  // Fetch employee requests according to selected status.
  const fetchRequests = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      setSuccess("");

      const token = await getToken();

      const response = await fetch(
        `${API_URL}/api/ceo/employee-requests?status=${activeTab}`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to fetch employee requests.");
      }

      setRequests(data.requests || []);
    } catch (err) {
      setError(err.message || "Something went wrong.");
      setRequests([]);
    } finally {
      setLoading(false);
    }
  }, [activeTab]);

  useEffect(() => {
    fetchRequests();
  }, [fetchRequests]);

  // Approve or reject an employee request.
  const handleDecision = async (request, decision) => {
    let rejectionReason = "";

    if (decision === "REJECT") {
      rejectionReason = rejectionReasons[request.requestId]?.trim() || "";

      if (!rejectionReason) {
        setError("Please enter a reason before rejecting this request.");
        return;
      }
    }

    const confirmed = window.confirm(
      decision === "APPROVE"
        ? `Are you sure you want to approve ${request.fullName}?`
        : `Are you sure you want to reject ${request.fullName}?`,
    );

    if (!confirmed) return;

    try {
      setProcessingId(request.requestId);
      setError("");
      setSuccess("");

      const token = await getToken();

      const response = await fetch(
        `${API_URL}/api/ceo/employee-requests/${request.requestId}/decision`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(
            decision === "APPROVE"
              ? { decision: "APPROVE" }
              : {
                  decision: "REJECT",
                  rejectionReason,
                },
          ),
        },
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to process this request.");
      }

      if (decision === "APPROVE") {
        setSuccess(
          data.passwordSetupEmailSent === false
            ? "Employee approved, but the password setup email could not be sent."
            : "Employee approved successfully. Password setup email sent.",
        );
      } else {
        setSuccess("Employee request rejected successfully.");
      }

      // Refresh the currently selected tab.
      await fetchRequests();
    } catch (err) {
      setError(err.message || "Something went wrong.");
    } finally {
      setProcessingId(null);
    }
  };

  // Format date for display.
  const formatDate = (dateValue) => {
    if (!dateValue) return "Not available";

    const date = new Date(dateValue);

    if (Number.isNaN(date.getTime())) return "Not available";

    return date.toLocaleString("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  };

  // Only CEO / Director can access this page.
  if (user?.role?.toUpperCase() !== "CEO") {
    return (
      <div className="bg-white rounded-2xl p-8 text-center shadow-sm">
        <ShieldCheck className="mx-auto text-red-500 mb-3" size={40} />
        <h2 className="text-lg font-bold text-gray-800">Access Restricted</h2>
        <p className="text-sm text-gray-500 mt-2">
          This page is available only to CEO / Director.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Heading */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">
            Employee Approvals
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Review and manage employee joining requests.
          </p>
        </div>

        <button
          onClick={fetchRequests}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-gray-200 bg-white text-sm font-semibold text-[#195480] hover:bg-gray-50 disabled:opacity-50"
        >
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
          Refresh
        </button>
      </div>

      {/* Status Tabs */}
      <div className="bg-white rounded-2xl border border-gray-100 p-2 flex flex-wrap gap-2 shadow-sm">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.value;

          return (
            <button
              key={tab.value}
              onClick={() => setActiveTab(tab.value)}
              className={`flex-1 min-w-[110px] flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-semibold transition ${
                isActive
                  ? "bg-[#195480] text-white shadow-sm"
                  : "text-gray-600 hover:bg-gray-100"
              }`}
            >
              <Icon size={17} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Success Message */}
      {success && (
        <div className="bg-green-50 border border-green-200 text-green-700 rounded-xl p-4 text-sm">
          {success}
        </div>
      )}

      {/* Error Message */}
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 text-sm">
          {error}
        </div>
      )}

      {/* Request Count */}
      {!loading && (
        <div className="flex items-center gap-2 text-sm text-gray-500">
          <Users size={17} />
          Total {activeTab.toLowerCase()} requests:{" "}
          <span className="font-bold text-gray-800">{requests.length}</span>
        </div>
      )}

      {/* Loading */}
      {loading && (
        <div className="bg-white rounded-2xl border border-gray-100 p-12 flex flex-col items-center">
          <Loader2 className="animate-spin text-[#195480]" size={32} />
          <p className="text-sm text-gray-500 mt-3">
            Loading employee requests...
          </p>
        </div>
      )}

      {/* Empty State */}
      {!loading && requests.length === 0 && !error && (
        <div className="bg-white rounded-2xl border border-gray-100 p-12 text-center">
          <Users className="mx-auto text-gray-300 mb-3" size={42} />
          <h3 className="font-semibold text-gray-700">
            No {activeTab.toLowerCase()} requests found
          </h3>
          <p className="text-sm text-gray-500 mt-2">
            Employee requests will appear here when available.
          </p>
        </div>
      )}

      {/* Employee Request Cards */}
      {!loading &&
        requests.map((request) => {
          const address = request.address || {};
          const isProcessing = processingId === request.requestId;

          return (
            <div
              key={request.requestId}
              className="bg-white border border-gray-100 rounded-2xl shadow-sm overflow-hidden"
            >
              {/* Card Header */}
              <div className="p-5 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <h3 className="text-lg font-bold text-gray-800">
                    {request.fullName || "Unnamed Employee"}
                  </h3>
                  <p className="text-xs text-gray-400 mt-1">
                    Request ID: {request.requestId}
                  </p>
                </div>

                <span
                  className={`w-fit px-3 py-1.5 rounded-full text-xs font-bold ${
                    request.status === "APPROVED"
                      ? "bg-green-100 text-green-700"
                      : request.status === "REJECTED"
                        ? "bg-red-100 text-red-700"
                        : "bg-yellow-100 text-yellow-700"
                  }`}
                >
                  {request.status}
                </span>
              </div>

              {/* Employee Details */}
              <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="flex gap-3">
                  <Mail size={18} className="text-[#195480] mt-1" />
                  <div>
                    <p className="text-xs text-gray-400">Email Address</p>
                    <p className="text-sm font-medium text-gray-700 break-all">
                      {request.email || "Not provided"}
                    </p>
                  </div>
                </div>

                <div className="flex gap-3">
                  <Phone size={18} className="text-[#195480] mt-1" />
                  <div>
                    <p className="text-xs text-gray-400">Mobile Number</p>
                    <p className="text-sm font-medium text-gray-700">
                      {request.mobileNumber || "Not provided"}
                    </p>
                  </div>
                </div>

                <div className="flex gap-3">
                  <BriefcaseBusiness
                    size={18}
                    className="text-[#195480] mt-1"
                  />
                  <div>
                    <p className="text-xs text-gray-400">Designation</p>
                    <p className="text-sm font-medium text-gray-700">
                      {request.designation || "Not provided"}
                    </p>
                  </div>
                </div>

                <div className="flex gap-3">
                  <ShieldCheck size={18} className="text-[#195480] mt-1" />
                  <div>
                    <p className="text-xs text-gray-400">Assigned Role</p>
                    <p className="text-sm font-medium text-gray-700">
                      {request.role || "Not provided"}
                    </p>
                  </div>
                </div>

                <div className="flex gap-3 md:col-span-2">
                  <MapPin size={18} className="text-[#195480] mt-1" />
                  <div>
                    <p className="text-xs text-gray-400">Address</p>
                    <p className="text-sm font-medium text-gray-700">
                      {[
                        address.houseFlatNo,
                        address.streetLocality,
                        address.villageCity,
                        address.district,
                        address.state,
                        address.pinCode,
                      ]
                        .filter(Boolean)
                        .join(", ") || "Not provided"}
                    </p>
                  </div>
                </div>

                <div className="md:col-span-2 text-xs text-gray-400">
                  Requested: {formatDate(request.requestedAt)}
                </div>
              </div>

              {/* CEO Actions - Pending Requests Only */}
              {request.status === "PENDING" && (
                <div className="p-5 bg-gray-50 border-t border-gray-100 space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 mb-2">
                      Rejection Reason (Required only when rejecting)
                    </label>

                    <textarea
                      value={rejectionReasons[request.requestId] || ""}
                      onChange={(e) =>
                        setRejectionReasons((previous) => ({
                          ...previous,
                          [request.requestId]: e.target.value,
                        }))
                      }
                      placeholder="Enter rejection reason..."
                      rows={2}
                      className="w-full border border-gray-200 rounded-xl p-3 text-sm outline-none focus:border-[#195480] resize-none"
                    />
                  </div>

                  <div className="flex flex-col sm:flex-row justify-end gap-3">
                    <button
                      onClick={() => handleDecision(request, "REJECT")}
                      disabled={isProcessing}
                      className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-red-50 text-red-600 border border-red-200 hover:bg-red-100 text-sm font-semibold disabled:opacity-50"
                    >
                      {isProcessing ? (
                        <Loader2 size={17} className="animate-spin" />
                      ) : (
                        <XCircle size={17} />
                      )}
                      Reject Request
                    </button>

                    <button
                      onClick={() => handleDecision(request, "APPROVE")}
                      disabled={isProcessing}
                      className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#195480] text-white hover:bg-[#123e60] text-sm font-semibold disabled:opacity-50"
                    >
                      {isProcessing ? (
                        <Loader2 size={17} className="animate-spin" />
                      ) : (
                        <CheckCircle size={17} />
                      )}
                      Approve Employee
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
    </div>
  );
}
