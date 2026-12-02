import { useLocation, Navigate } from "react-router-dom";
import { Construction } from "lucide-react";
import { useAuth } from "../context/AuthContext";

const pages = {
  employees: {
    title: "Employee Management",
    description: "Create and manage employee accounts.",
    roles: ["ADMIN"],
  },
  surveys: {
    title: "All Surveys",
    description: "View and review survey records.",
    roles: ["OPERATION_HEAD", "CEO"],
  },
  reports: {
    title: "Reports",
    description: "Survey reports and performance summaries.",
    roles: ["CEO"],
  },
  "new-survey": {
    title: "Start New Survey",
    description: "Create a new pre-bid toll plaza physical survey.",
    roles: ["SURVEYOR"],
  },
  "my-surveys": {
    title: "My Surveys",
    description: "View your submitted and draft surveys.",
    roles: ["SURVEYOR"],
  },
  profile: {
    title: "My Profile",
    description: "View your employee profile.",
    roles: ["SURVEYOR"],
  },
  pending: {
    title: "Pending Surveys",
    description: "Review surveys awaiting Operation Head approval.",
    roles: ["OPERATION_HEAD"],
  },
  approved: {
    title: "Approved Surveys",
    description: "View surveys approved at the relevant review stage.",
    roles: ["OPERATION_HEAD", "CEO"],
  },
  rejected: {
    title: "Rejected Surveys",
    description: "View survey records requiring further action.",
    roles: ["OPERATION_HEAD", "CEO"],
  },
  "pending-final": {
    title: "Pending Final Approval",
    description: "Review surveys awaiting CEO final approval.",
    roles: ["CEO"],
  },
};

export default function PlaceholderPage() {
  const location = useLocation();
  const { user } = useAuth();

  const pageKey = location.pathname.split("/").filter(Boolean).pop();
  const page = pages[pageKey];

  const userRole = String(user?.role || "").toUpperCase();

  if (!page) {
    return <Navigate to="/dashboard" replace />;
  }

  if (!page.roles.includes(userRole)) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-8 sm:p-12 text-center">
      <div className="w-16 h-16 rounded-full bg-blue-50 text-[#195480] flex items-center justify-center mx-auto mb-5">
        <Construction size={30} />
      </div>

      <h2 className="text-2xl font-bold text-[#263238]">{page.title}</h2>

      <p className="text-gray-500 mt-3 max-w-lg mx-auto">{page.description}</p>

      <div className="mt-6 inline-flex items-center gap-2 bg-green-50 text-[#578A48] px-4 py-2 rounded-full text-sm font-semibold">
        Module planned for upcoming development
      </div>
    </div>
  );
}
