import {
  LayoutDashboard,
  Users,
  ClipboardList,
  FileText,
  UserCircle,
  Clock,
  CheckCircle,
  XCircle,
  PlusCircle,
  BriefcaseBusiness,
  X,
  UserCheck,
} from "lucide-react";
import logo from  "../assets/logonav.png"

import { NavLink } from "react-router-dom";

const navigation = {
  ADMIN: [
    { label: "Dashboard", path: "/dashboard", icon: LayoutDashboard },
    {
      label: "Employee Management",
      path: "/dashboard/employees",
      icon: Users,
    },
  ],

  SURVEYOR: [
    { label: "Dashboard", path: "/dashboard", icon: LayoutDashboard },
    {
      label: "Start New Survey",
      path: "/dashboard/new-survey",
      icon: PlusCircle,
    },
    {
      label: "My Surveys",
      path: "/dashboard/my-surveys",
      icon: ClipboardList,
    },
    {
      label: "My Profile",
      path: "/dashboard/profile",
      icon: UserCircle,
    },
  ],

  OPERATION_HEAD: [
    { label: "Dashboard", path: "/dashboard", icon: LayoutDashboard },
    {
      label: "Pending Surveys",
      path: "/dashboard/pending",
      icon: Clock,
    },
    {
      label: "Approved Surveys",
      path: "/dashboard/approved",
      icon: CheckCircle,
    },
    {
      label: "Rejected Surveys",
      path: "/dashboard/rejected",
      icon: XCircle,
    },
    {
      label: "All Surveys",
      path: "/dashboard/surveys",
      icon: ClipboardList,
    },
  ],

  CEO: [
    { label: "Dashboard", path: "/dashboard", icon: LayoutDashboard },
    {
      label: "Employee Approvals",
      path: "/dashboard/employee-approvals",
      icon: UserCheck,
    },
    {
      label: "Pending Final Approval",
      path: "/dashboard/pending-final",
      icon: Clock,
    },
    {
      label: "Approved Surveys",
      path: "/dashboard/approved",
      icon: CheckCircle,
    },
    {
      label: "Rejected Surveys",
      path: "/dashboard/rejected",
      icon: XCircle,
    },
    {
      label: "All Surveys",
      path: "/dashboard/surveys",
      icon: ClipboardList,
    },
    {
      label: "Reports",
      path: "/dashboard/reports",
      icon: FileText,
    },
  ],
};

const roleLabels = {
  ADMIN: "Administrator",
  SURVEYOR: "Surveyor",
  OPERATION_HEAD: "Operation Head",
  CEO: "CEO / Director",
};

export default function Sidebar({ user, open, onClose }) {
  const currentRole = user?.role?.toUpperCase();
  const items = navigation[currentRole] || [];

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={`
          fixed lg:sticky top-0 left-0 z-50
          h-screen w-72 bg-white border-r border-gray-200
          flex flex-col transition-transform duration-300
          ${open ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}
        `}
      >
        <div className="flex h-20 items-center justify-between border-b border-gray-100 px-5">
          <div className="flex items-center gap-3">
            <img
              src={logo}
              alt="Company Logo"
              className="h-11 w-11 object-contain"
              onError={(e) => {
                e.currentTarget.style.display = "none";
              }}
            />

            <div>
              <h2 className="text-sm font-bold text-[#195480]">
                NextGen PrimeWay
              </h2>
              <p className="text-xs text-gray-500">Solutions LLP</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="text-gray-500 lg:hidden"
            aria-label="Close sidebar"
          >
            <X size={21} />
          </button>
        </div>

        <div className="px-5 py-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">
            Main Menu
          </p>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3">
          {items.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === "/dashboard"}
              onClick={() => onClose?.()}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition-all duration-200 ${
                  isActive
                    ? "bg-[#195480] text-white shadow-md"
                    : "text-slate-700 hover:bg-slate-100 hover:text-[#195480]"
                }`
              }
            >
              <item.icon size={19} />
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-gray-100 p-4">
          <div className="rounded-xl bg-[#F4F6F8] p-3">
            <div className="flex items-center gap-2">
              <BriefcaseBusiness size={17} className="text-[#578A48]" />
              <span className="text-xs font-semibold text-gray-700">
                Current Role
              </span>
            </div>

            <p className="mt-2 text-sm font-bold text-[#195480]">
              {roleLabels[currentRole] || "Unknown Role"}
            </p>
          </div>
        </div>
      </aside>
    </>
  );
}
