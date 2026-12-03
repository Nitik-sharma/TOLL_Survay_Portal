import { useState,useEffect } from "react";
import {
  UserPlus,
  Users,
  Mail,
  Phone,
  MapPin,
  BriefcaseBusiness,
  ShieldCheck,
  Send,
  Loader2,
  CheckCircle,
  AlertCircle,
    RotateCcw,
    Search,
    Trash2,
  RefreshCw
} from "lucide-react";

import { auth } from "../firebase";
import { useAuth } from "../context/AuthContext";

const API_URL =
  "https://nextgen-survey-backend.adminnextgenprimewaysolution26.workers.dev";

const initialForm = {
  fullName: "",
  email: "",
  mobileNumber: "",
  houseFlatNo: "",
  streetLocality: "",
  villageCity: "",
  district: "",
  state: "",
  pinCode: "",
  designation: "",
  role: "SURVEYOR",
};

export default function AdminEmployeeManagement() {
  const { user } = useAuth();

  const [form, setForm] = useState(initialForm);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [lastRequest, setLastRequest] = useState(null);

  // Surveyor directory states
  const [surveyors, setSurveyors] = useState([]);
  const [directoryLoading, setDirectoryLoading] = useState(false);
  const [directoryError, setDirectoryError] = useState("");
  const [directorySuccess, setDirectorySuccess] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [deletingUid, setDeletingUid] = useState(null);

  // Update form fields.
  const handleChange = (e) => {
    const { name, value } = e.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  // Reset form.
  const resetForm = () => {
    setForm(initialForm);
    setError("");
  };

  // Submit employee request to Cloudflare Worker.
  const handleSubmit = async (e) => {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (!auth.currentUser) {
      setError("Your session has expired. Please login again.");
      return;
    }

    try {
      setLoading(true);

      // Get Firebase ID token.
      const token = await auth.currentUser.getIdToken();

      // Prepare payload according to backend fields.

      const payload = {
        // Backend expects name, not fullName.
        name: form.fullName.trim(),

        email: form.email.trim().toLowerCase(),

        // Backend expects mobile, not mobileNumber.
        mobile: form.mobileNumber.trim(),

        // Address field names must match backend.
        address: {
          houseNo: form.houseFlatNo.trim(),
          street: form.streetLocality.trim(),
          city: form.villageCity.trim(),
          district: form.district.trim(),
          state: form.state.trim(),
          pinCode: form.pinCode.trim(),
        },

        designation: form.designation.trim(),
        role: form.role,
      };

      const response = await fetch(`${API_URL}/api/admin/employee-requests`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to submit employee request.");
      }

      setLastRequest({
        ...payload,
        requestId: data.requestId,
        status: data.status || "PENDING",
        requestedBy: user?.name || user?.email || "Admin",
      });

      setSuccess(
        data.notificationSent
          ? "Employee request submitted successfully. CEO has been notified."
          : "Employee request submitted, but CEO email notification was not sent.",
      );

      setForm(initialForm);
    } catch (err) {
      setError(err.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  // Fetch all Surveyors from the backend.
  const fetchSurveyors = async () => {
    if (!auth.currentUser) return;

    try {
      setDirectoryLoading(true);
      setDirectoryError("");

      const token = await auth.currentUser.getIdToken();

      const response = await fetch(`${API_URL}/api/admin/surveyors`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to fetch Surveyors.");
      }

      setSurveyors(data.employees || []);
    } catch (err) {
      setDirectoryError(err.message || "Unable to load Surveyors.");
    } finally {
      setDirectoryLoading(false);
    }
  };

  // Load Surveyors when Admin opens this page.
  useEffect(() => {
    if (user?.role?.toUpperCase() === "ADMIN") {
      fetchSurveyors();
    }
  }, [user]);

  // Delete a Surveyor account.
  const handleDeleteSurveyor = async (employee) => {
    const confirmed = window.confirm(
      `Are you sure you want to permanently delete ${employee.name}'s account?`,
    );

    if (!confirmed) return;

    try {
      setDeletingUid(employee.uid);
      setDirectoryError("");
      setDirectorySuccess("");

      const token = await auth.currentUser.getIdToken();

      const response = await fetch(
        `${API_URL}/api/admin/surveyors/${encodeURIComponent(employee.uid)}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
        },
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to delete Surveyor.");
      }

      setDirectorySuccess(`${employee.name} has been deleted successfully.`);

      // Refresh directory after successful deletion.
      await fetchSurveyors();
    } catch (err) {
      setDirectoryError(err.message || "Unable to delete Surveyor.");
    } finally {
      setDeletingUid(null);
    }
  };

  // Search by employee name, email or mobile.
  const filteredSurveyors = surveyors.filter((employee) => {
    const search = searchTerm.toLowerCase().trim();

    return (
      employee.name?.toLowerCase().includes(search) ||
      employee.email?.toLowerCase().includes(search) ||
      employee.mobile?.includes(search) ||
      employee.designation?.toLowerCase().includes(search)
    );
  });

  // Restrict this page to Admin.
  if (user?.role?.toUpperCase() !== "ADMIN") {
    return (
      <div className="bg-white rounded-2xl p-8 text-center shadow-sm">
        <ShieldCheck className="mx-auto text-red-500 mb-3" size={40} />
        <h2 className="text-lg font-bold text-gray-800">Access Restricted</h2>
        <p className="text-sm text-gray-500 mt-2">
          Only Admin can access Employee Management.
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
            Employee Management
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Create employee requests and manage onboarding.
          </p>
        </div>

        <div className="flex items-center gap-2 bg-blue-50 text-[#195480] px-4 py-2.5 rounded-xl text-sm font-semibold">
          <Users size={18} />
          Admin Panel
        </div>
      </div>

      {/* Surveyor Directory */}
      <div className="bg-white border border-gray-100 rounded-2xl shadow-sm overflow-hidden">
        {/* Directory Header */}
        <div className="p-6 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-gray-800">
              Surveyor Directory
            </h2>

            <p className="text-sm text-gray-500 mt-1">
              View and manage registered Surveyor accounts.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <span className="px-3 py-2 rounded-lg bg-blue-50 text-[#195480] text-sm font-semibold">
              {surveyors.length} Surveyors
            </span>

            <button
              type="button"
              onClick={fetchSurveyors}
              disabled={directoryLoading}
              className="flex items-center gap-2 px-4 py-2 rounded-lg border border-gray-200 text-gray-600 text-sm font-semibold hover:bg-gray-50 disabled:opacity-50"
            >
              <RefreshCw
                size={16}
                className={directoryLoading ? "animate-spin" : ""}
              />
              Refresh
            </button>
          </div>
        </div>

        <div className="p-6 space-y-4">
          {/* Search */}
          <div className="relative">
            <Search
              size={18}
              className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400"
            />

            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by name, email, mobile or designation..."
              className="w-full pl-11 pr-4 py-3 rounded-xl border border-gray-200 text-sm outline-none focus:border-[#195480]"
            />
          </div>

          {/* Success Message */}
          {directorySuccess && (
            <div className="bg-green-50 border border-green-200 text-green-700 rounded-xl p-3 text-sm">
              {directorySuccess}
            </div>
          )}

          {/* Error Message */}
          {directoryError && (
            <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-3 text-sm">
              {directoryError}
            </div>
          )}

          {/* Loading */}
          {directoryLoading ? (
            <div className="py-12 flex justify-center items-center gap-2 text-gray-500">
              <RefreshCw size={20} className="animate-spin" />
              Loading Surveyors...
            </div>
          ) : filteredSurveyors.length === 0 ? (
            <div className="py-12 text-center">
              <Users size={36} className="mx-auto text-gray-300 mb-3" />

              <p className="font-semibold text-gray-700">No Surveyors Found</p>

              <p className="text-sm text-gray-400 mt-1">
                {searchTerm
                  ? "Try another search term."
                  : "No Surveyor accounts are currently registered."}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left min-w-[750px]">
                <thead>
                  <tr className="bg-gray-50 text-xs uppercase text-gray-500">
                    <th className="px-4 py-4 font-semibold">Employee</th>
                    <th className="px-4 py-4 font-semibold">Contact</th>
                    <th className="px-4 py-4 font-semibold">Designation</th>
                    <th className="px-4 py-4 font-semibold">Status</th>
                    <th className="px-4 py-4 font-semibold text-right">
                      Action
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-gray-100">
                  {filteredSurveyors.map((employee) => (
                    <tr key={employee.uid} className="hover:bg-gray-50">
                      <td className="px-4 py-4">
                        <p className="font-semibold text-sm text-gray-800">
                          {employee.name || "N/A"}
                        </p>

                        <p className="text-xs text-gray-400 mt-1">
                          {employee.email}
                        </p>
                      </td>

                      <td className="px-4 py-4">
                        <p className="text-sm text-gray-700">
                          {employee.mobile || "N/A"}
                        </p>
                      </td>

                      <td className="px-4 py-4">
                        <p className="text-sm text-gray-700">
                          {employee.designation || "N/A"}
                        </p>
                      </td>

                      <td className="px-4 py-4">
                        <span
                          className={`px-3 py-1 rounded-full text-xs font-semibold ${
                            employee.isActive
                              ? "bg-green-50 text-green-700"
                              : "bg-red-50 text-red-700"
                          }`}
                        >
                          {employee.isActive ? "Active" : "Inactive"}
                        </span>
                      </td>

                      <td className="px-4 py-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteSurveyor(employee)}
                          disabled={deletingUid === employee.uid}
                          className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-red-50 text-red-600 text-xs font-semibold hover:bg-red-100 disabled:opacity-50"
                        >
                          {deletingUid === employee.uid ? (
                            <>
                              <RefreshCw size={15} className="animate-spin" />
                              Deleting...
                            </>
                          ) : (
                            <>
                              <Trash2 size={15} />
                              Delete
                            </>
                          )}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Information */}
      <div className="bg-blue-50 border border-blue-100 rounded-xl p-4 flex gap-3">
        <AlertCircle className="text-[#195480] shrink-0 mt-0.5" size={19} />
        <div>
          <p className="text-sm font-semibold text-[#195480]">
            CEO Approval Required
          </p>
          <p className="text-xs text-gray-600 mt-1">
            Submitting this form creates a pending employee request. The
            employee's login account will only be created after CEO approval.
          </p>
        </div>
      </div>

      {/* Success Message */}
      {success && (
        <div className="bg-green-50 border border-green-200 text-green-700 rounded-xl p-4 flex gap-3 text-sm">
          <CheckCircle size={19} className="shrink-0" />
          <p>{success}</p>
        </div>
      )}

      {/* Error Message */}
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 flex gap-3 text-sm">
          <AlertCircle size={19} className="shrink-0" />
          <p>{error}</p>
        </div>
      )}

      {/* Employee Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-gray-100 rounded-2xl shadow-sm overflow-hidden"
      >
        {/* Form Header */}
        <div className="px-6 py-5 border-b border-gray-100 flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-blue-50 flex items-center justify-center">
            <UserPlus className="text-[#195480]" size={22} />
          </div>
          <div>
            <h2 className="font-bold text-gray-800">Add New Employee</h2>
            <p className="text-xs text-gray-500 mt-1">
              Enter employee information below.
            </p>
          </div>
        </div>

        <div className="p-6 space-y-7">
          {/* Personal Information */}
          <section>
            <div className="flex items-center gap-2 mb-5">
              <Users size={18} className="text-[#195480]" />
              <h3 className="font-semibold text-gray-800">
                Personal Information
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <FormField label="Full Name" required>
                <input
                  name="fullName"
                  value={form.fullName}
                  onChange={handleChange}
                  placeholder="Enter full name"
                  required
                  className={inputClass}
                />
              </FormField>

              <FormField label="Email Address" required>
                <input
                  type="email"
                  name="email"
                  value={form.email}
                  onChange={handleChange}
                  placeholder="employee@example.com"
                  required
                  className={inputClass}
                />
              </FormField>

              <FormField label="Mobile Number" required>
                <input
                  type="tel"
                  name="mobileNumber"
                  value={form.mobileNumber}
                  onChange={handleChange}
                  placeholder="Enter mobile number"
                  required
                  pattern="[0-9]{10}"
                  maxLength={10}
                  className={inputClass}
                />
              </FormField>
            </div>
          </section>

          <hr className="border-gray-100" />

          {/* Address */}
          <section>
            <div className="flex items-center gap-2 mb-5">
              <MapPin size={18} className="text-[#195480]" />
              <h3 className="font-semibold text-gray-800">
                Address Information
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <FormField label="House / Flat Number" required>
                <input
                  name="houseFlatNo"
                  value={form.houseFlatNo}
                  onChange={handleChange}
                  placeholder="House / Flat number"
                  required
                  className={inputClass}
                />
              </FormField>

              <FormField label="Street / Locality" required>
                <input
                  name="streetLocality"
                  value={form.streetLocality}
                  onChange={handleChange}
                  placeholder="Street or locality"
                  required
                  className={inputClass}
                />
              </FormField>

              <FormField label="Village / City" required>
                <input
                  name="villageCity"
                  value={form.villageCity}
                  onChange={handleChange}
                  placeholder="Village or city"
                  required
                  className={inputClass}
                />
              </FormField>

              <FormField label="District" required>
                <input
                  name="district"
                  value={form.district}
                  onChange={handleChange}
                  placeholder="Enter district"
                  required
                  className={inputClass}
                />
              </FormField>

              <FormField label="State" required>
                <select
                  name="state"
                  value={form.state}
                  onChange={handleChange}
                  required
                  className={inputClass}
                >
                  <option value="">Select State</option>
                  {[
                    "Haryana",
                    "Delhi",
                    "Rajasthan",
                    "Uttar Pradesh",
                    "Punjab",
                    "Himachal Pradesh",
                    "Uttarakhand",
                    "Madhya Pradesh",
                    "Gujarat",
                    "Maharashtra",
                    "Other",
                  ].map((state) => (
                    <option key={state} value={state}>
                      {state}
                    </option>
                  ))}
                </select>
              </FormField>

              <FormField label="PIN Code" required>
                <input
                  name="pinCode"
                  value={form.pinCode}
                  onChange={handleChange}
                  placeholder="6-digit PIN code"
                  required
                  pattern="[0-9]{6}"
                  maxLength={6}
                  className={inputClass}
                />
              </FormField>
            </div>
          </section>

          <hr className="border-gray-100" />

          {/* Employment Information */}
          <section>
            <div className="flex items-center gap-2 mb-5">
              <BriefcaseBusiness size={18} className="text-[#195480]" />
              <h3 className="font-semibold text-gray-800">
                Employment Information
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <FormField label="Designation" required>
                <input
                  name="designation"
                  value={form.designation}
                  onChange={handleChange}
                  placeholder="e.g. Surveyor, Manager"
                  required
                  className={inputClass}
                />
              </FormField>

              <FormField label="Assign Role" required>
                <select
                  name="role"
                  value={form.role}
                  onChange={handleChange}
                  required
                  className={inputClass}
                >
                  <option value="SURVEYOR">Surveyor / Employee</option>
                  <option value="OPERATION_HEAD">Operation Head</option>
                  <option value="CEO">CEO / Director</option>
                </select>
              </FormField>
            </div>
          </section>

          {/* Form Actions */}
          <div className="pt-5 border-t border-gray-100 flex flex-col-reverse sm:flex-row justify-end gap-3">
            <button
              type="button"
              onClick={resetForm}
              disabled={loading}
              className="flex items-center justify-center gap-2 px-5 py-3 rounded-xl border border-gray-200 text-gray-600 text-sm font-semibold hover:bg-gray-50 disabled:opacity-50"
            >
              <RotateCcw size={17} />
              Reset Form
            </button>

            <button
              type="submit"
              disabled={loading}
              className="flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#195480] text-white text-sm font-semibold hover:bg-[#123e60] shadow-sm disabled:opacity-50"
            >
              {loading ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  Submitting...
                </>
              ) : (
                <>
                  <Send size={17} />
                  Submit Employee Request
                </>
              )}
            </button>
          </div>
        </div>
      </form>

      {/* Last Submitted Request */}
      {lastRequest && (
        <div className="bg-white border border-green-100 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center gap-2 mb-4">
            <CheckCircle className="text-green-600" size={20} />
            <h3 className="font-bold text-gray-800">
              Latest Submitted Request
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-xs text-gray-400">Employee</p>
              <p className="font-semibold text-gray-700">
                {lastRequest.fullName}
              </p>
            </div>

            <div>
              <p className="text-xs text-gray-400">Email</p>
              <p className="font-semibold text-gray-700 break-all">
                {lastRequest.email}
              </p>
            </div>

            <div>
              <p className="text-xs text-gray-400">Request ID</p>
              <p className="font-semibold text-gray-700 break-all">
                {lastRequest.requestId}
              </p>
            </div>

            <div>
              <p className="text-xs text-gray-400">Status</p>
              <span className="inline-flex mt-1 px-3 py-1 rounded-full bg-yellow-100 text-yellow-700 text-xs font-bold">
                {lastRequest.status}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Reusable form field wrapper.
function FormField({ label, required, children }) {
  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-2">
        {label}
        {required && <span className="text-red-500 ml-1">*</span>}
      </label>
      {children}
    </div>
  );
}

const inputClass =
  "w-full px-4 py-3 rounded-xl border border-gray-200 bg-white text-sm text-gray-700 outline-none transition focus:border-[#195480] focus:ring-2 focus:ring-blue-50";
