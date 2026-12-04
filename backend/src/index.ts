import { Hono } from "hono";
import { cors } from "hono/cors";
import { sendEmail } from "./utils/email";

import { authMiddleware } from "./middleware/auth";
import { requireRole } from "./middleware/requireRole";

// Firebase employee request and approval operations.
import {
  createEmployeeRequest,
  getEmployeeRequests,
  getEmployeeRequestById,
  createFirebaseAuthUser,
  createFirestoreUserProfile,
  sendEmployeePasswordSetupEmail,
  updateEmployeeRequest,
  getFirestoreUser,
  getAllSurveyors,
  deleteFirebaseAuthUser,
  deleteFirestoreUserProfile,
  getFirebaseAuthAccount,
  createSurveyDraft,
  updateSurveyDraft,
  submitSurvey,
  getMySurveys,
  getSurveysByStatus,
  getSurveysByDecision,
  updateSurveyApproval,
  submitSurveyClarificationResponse,
  verifySurveyDraftOwnership,
  getAllSurveysForDashboard,
  type EmployeeRequestInput,
} from "./services/firebaseAdmin";

import type { Env, AuthenticatedUser } from "./types";

// --------------------------------------------------
// Hono application configuration
// --------------------------------------------------

const app = new Hono<{
  Bindings: Env;
  Variables: {
    user: AuthenticatedUser;
  };
}>();

// --------------------------------------------------
// CORS configuration
// Allows requests from the local React frontend
// --------------------------------------------------

app.use(
  "*",
  cors({
    origin: [
      "http://localhost:5173",
      "http://127.0.0.1:5173",
      "https://toll-survay-app.adminnextgenprimewaysolution26.workers.dev",
      "https://survey.nextgenprimeway.in",
    ],
    allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowHeaders: ["Authorization", "Content-Type"],
    maxAge: 600,
  }),
);

// --------------------------------------------------
// Public health check
// --------------------------------------------------

app.get("/", (c) => {
  return c.json({
    success: true,
    message: "NextGen PrimeWay Survey Backend is running",
    project: "Toll Survey Portal",
  });
});

app.get("/api/health", (c) => {
  return c.json({
    success: true,
    status: "healthy",
  });
});

// --------------------------------------------------
// All authenticated employees
// --------------------------------------------------

app.get("/api/protected", authMiddleware, (c) => {
  const user = c.get("user");

  return c.json({
    success: true,
    message: "Authentication successful",
    user: {
      uid: user.uid,
      email: user.email ?? null,
      role: user.role,
    },
  });
});

// --------------------------------------------------
// ADMIN only
// --------------------------------------------------

app.get("/api/admin", authMiddleware, requireRole("ADMIN"), (c) => {
  return c.json({
    success: true,
    message: "Admin access granted",
  });
});

/* ============================================================
   ADMIN: GET ALL SURVEYORS
   ============================================================ */

// Only ADMIN can fetch the Surveyor directory.
app.get(
  "/api/admin/surveyors",
  authMiddleware,
  requireRole("ADMIN"),
  async (c) => {
    try {
      // Fetch only users whose Firestore role is SURVEYOR.
      const surveyors = await getAllSurveyors(c.env);

      return c.json({
        success: true,
        count: surveyors.length,
        employees: surveyors,
      });
    } catch (error) {
      console.error("Admin surveyor fetch failed:", error);

      return c.json(
        {
          success: false,
          message: "Unable to fetch Surveyor employees.",
        },
        500,
      );
    }
  },
);

/* ============================================================
   ADMIN: DELETE SURVEYOR
   ============================================================ */

// Only ADMIN can delete Surveyor accounts.
// CEO, ADMIN and OPERATION_HEAD accounts are protected.
app.delete(
  "/api/admin/surveyors/:uid",
  authMiddleware,
  requireRole("ADMIN"),
  async (c) => {
    try {
      const uid = c.req.param("uid");

      // Validate Firebase UID.
      if (!uid || !/^[a-zA-Z0-9_-]+$/.test(uid)) {
        return c.json(
          {
            success: false,
            message: "Invalid employee UID.",
          },
          400,
        );
      }

      // Verify employee profile and role.
      const employee = await getFirestoreUser(c.env, uid);

      if (!employee) {
        return c.json(
          {
            success: false,
            message: "Employee not found.",
          },
          404,
        );
      }

      // Never allow deletion of non-Surveyor accounts.
      if (employee.role?.toUpperCase() !== "SURVEYOR") {
        return c.json(
          {
            success: false,
            message: "You are only allowed to delete Surveyor accounts.",
          },
          403,
        );
      }

      // Check whether Firebase Authentication account
      // still exists. This makes retries safer.
      const authAccount = await getFirebaseAuthAccount(c.env, uid);

      // Delete Auth account only if it still exists.
      if (authAccount) {
        await deleteFirebaseAuthUser(c.env, uid);
      }

      // Delete employee profile from Firestore.
      // Historical survey records remain untouched.
      await deleteFirestoreUserProfile(c.env, uid);

      return c.json({
        success: true,
        message: "Surveyor account deleted successfully.",
        uid,
      });
    } catch (error) {
      console.error("Surveyor deletion failed:", error);

      return c.json(
        {
          success: false,
          message:
            "Unable to delete Surveyor account. Please check backend logs.",
        },
        500,
      );
    }
  },
);

// --------------------------------------------------
// SURVEYOR only
// --------------------------------------------------

app.get("/api/surveyor", authMiddleware, requireRole("SURVEYOR"), (c) => {
  return c.json({
    success: true,
    message: "Surveyor access granted",
  });
});

// --------------------------------------------------
// OPERATION HEAD only
// --------------------------------------------------

app.get(
  "/api/operation-head",
  authMiddleware,
  requireRole("OPERATION_HEAD"),
  (c) => {
    return c.json({
      success: true,
      message: "Operation Head access granted",
    });
  },
);

// --------------------------------------------------
// CEO only
// --------------------------------------------------

app.get("/api/ceo", authMiddleware, requireRole("CEO"), (c) => {
  return c.json({
    success: true,
    message: "CEO access granted",
  });
});

// --------------------------------------------------
// Helper: Escape HTML special characters
// Prevents HTML injection in notification emails.
// --------------------------------------------------

function escapeHtml(value: string): string {
  const entities: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  };

  return value.replace(/[&<>"']/g, (character) => {
    // Return the escaped character.
    // Fallback ensures TypeScript always receives a string.
    return entities[character] ?? character;
  });
}

// --------------------------------------------------
// ADMIN: Submit a new employee creation request
//
// Flow:
// 1. Validate employee details.
// 2. Save request in Firestore as PENDING.
// 3. Send notification email to CEO.
//
// IMPORTANT:
// Firebase Authentication account is NOT created here.
// It will be created only after CEO approval.
// --------------------------------------------------

app.post(
  "/api/admin/employee-requests",
  authMiddleware,
  requireRole("ADMIN"),
  async (c) => {
    try {
      // Read employee details submitted by the frontend.
      const body = (await c.req.json()) as Partial<EmployeeRequestInput>;

      // Validate basic employee information.
      const name = body.name?.trim();
      const email = body.email?.trim().toLowerCase();
      const mobile = body.mobile?.trim();
      const designation = body.designation?.trim();
      const role = body.role;
      const address = body.address;

      if (!name || !email || !mobile || !designation || !address) {
        return c.json(
          {
            success: false,
            message: "Please provide all required employee details.",
          },
          400,
        );
      }

      // Validate email format.
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

      if (!emailRegex.test(email)) {
        return c.json(
          {
            success: false,
            message: "Please enter a valid email address.",
          },
          400,
        );
      }

      // Only these roles can be assigned through employee requests.
      const allowedRoles = ["SURVEYOR", "OPERATION_HEAD", "CEO"];

      if (!role || !allowedRoles.includes(role)) {
        return c.json(
          {
            success: false,
            message: "Invalid employee role.",
          },
          400,
        );
      }

      // Validate the single structured employee address.
      const requiredAddressFields = [
        address.houseNo,
        address.street,
        address.city,
        address.district,
        address.state,
        address.pinCode,
      ];

      if (
        requiredAddressFields.some(
          (field) => typeof field !== "string" || !field.trim(),
        )
      ) {
        return c.json(
          {
            success: false,
            message: "Please provide the complete employee address.",
          },
          400,
        );
      }

      // Prepare validated employee data for Firestore.
      const employeeData: EmployeeRequestInput = {
        name,
        email,
        mobile,
        designation,
        role,
        address: {
          houseNo: address.houseNo.trim(),
          street: address.street.trim(),
          city: address.city.trim(),
          district: address.district.trim(),
          state: address.state.trim(),
          pinCode: address.pinCode.trim(),
        },
      };

      // Get the actual logged-in ADMIN UID from the verified token.
      // Never trust requestedBy from frontend input.
      const admin = c.get("user");

      // Save the employee request before sending the notification.
      const requestResult = await createEmployeeRequest(
        c.env,
        employeeData,
        admin.uid,
      );

      // Escape user-provided values before inserting them into HTML.
      const safeName = escapeHtml(name);
      const safeEmail = escapeHtml(email);
      const safeMobile = escapeHtml(mobile);
      const safeDesignation = escapeHtml(designation);
      const safeRole = escapeHtml(role);

      const safeAddress = escapeHtml(
        [
          address.houseNo,
          address.street,
          address.city,
          address.district,
          address.state,
          address.pinCode,
        ].join(", "),
      );

      // Notify the CEO that a new employee request is waiting.
      // The request remains saved even if email delivery fails.
      let notificationSent = false;

      try {
        await sendEmail(c.env, {
          to: "adminnextgenprimewaysolution26@gmail.com",
          subject: "New Employee Approval Required - NextGen PrimeWay",
          html: `
            <div style="font-family: Arial, sans-serif; padding: 24px; color: #222;">
              <h2 style="color: #195480;">
                NextGen PrimeWay
              </h2>

              <h3>New Employee Approval Request</h3>

              <p>Hello CEO,</p>

              <p>
                The Admin has submitted a new employee creation request.
                Please review the details and take an approval decision.
              </p>

              <table style="border-collapse: collapse; width: 100%;">
                <tr>
                  <td style="padding: 8px; border: 1px solid #ddd;"><b>Name</b></td>
                  <td style="padding: 8px; border: 1px solid #ddd;">${safeName}</td>
                </tr>
                <tr>
                  <td style="padding: 8px; border: 1px solid #ddd;"><b>Email</b></td>
                  <td style="padding: 8px; border: 1px solid #ddd;">${safeEmail}</td>
                </tr>
                <tr>
                  <td style="padding: 8px; border: 1px solid #ddd;"><b>Mobile</b></td>
                  <td style="padding: 8px; border: 1px solid #ddd;">${safeMobile}</td>
                </tr>
                <tr>
                  <td style="padding: 8px; border: 1px solid #ddd;"><b>Designation</b></td>
                  <td style="padding: 8px; border: 1px solid #ddd;">${safeDesignation}</td>
                </tr>
                <tr>
                  <td style="padding: 8px; border: 1px solid #ddd;"><b>Role</b></td>
                  <td style="padding: 8px; border: 1px solid #ddd;">${safeRole}</td>
                </tr>
                <tr>
                  <td style="padding: 8px; border: 1px solid #ddd;"><b>Address</b></td>
                  <td style="padding: 8px; border: 1px solid #ddd;">${safeAddress}</td>
                </tr>
              </table>

              <p style="margin-top: 20px;">
                <b>Request Status:</b>
                <span style="color: #d97706;">PENDING APPROVAL</span>
              </p>

              <p>
                Please log in to the NextGen PrimeWay portal
                to review this request.
              </p>

              <p>
                Regards,<br />
                NextGen PrimeWay Solutions LLP
              </p>
            </div>
          `,
        });

        notificationSent = true;
      } catch (emailError) {
        // Do not delete the saved request if email delivery fails.
        console.error("CEO notification email failed:", emailError);
      }

      // Return the saved request result to the Admin.
      return c.json(
        {
          success: true,
          message: notificationSent
            ? "Employee request submitted successfully. CEO has been notified."
            : "Employee request saved, but CEO notification email could not be sent.",
          requestId: requestResult.requestId ?? null,
          status: "PENDING",
          notificationSent,
        },
        201,
      );
    } catch (error) {
      console.error("Employee request submission failed:", error);

      return c.json(
        {
          success: false,
          message: "Unable to submit employee request.",
        },
        500,
      );
    }
  },
);

// ============================================================
// HELPER: READ FIRESTORE STRING VALUE
// ============================================================

// Converts a Firestore string field into a normal TypeScript string.
function readFirestoreString(field: any): string {
  return field?.stringValue ?? "";
}

// Converts a Firestore timestamp field into a normal value.
function readFirestoreTimestamp(field: any): string | null {
  return field?.timestampValue ?? null;
}

// ============================================================
// HELPER: CONVERT FIRESTORE REQUEST INTO EMPLOYEE DATA
// ============================================================

// Converts a Firestore employee request into EmployeeRequestInput.
// This data is used when creating the approved Firebase account.

function convertRequestToEmployeeInput(
  fields: Record<string, any>,
): EmployeeRequestInput {
  const addressFields = fields.address?.mapValue?.fields ?? {};

  return {
    name: readFirestoreString(fields.name),
    email: readFirestoreString(fields.email),
    mobile: readFirestoreString(fields.mobile),
    designation: readFirestoreString(fields.designation),
    role: readFirestoreString(fields.role) as EmployeeRequestInput["role"],

    address: {
      houseNo: readFirestoreString(addressFields.houseNo),
      street: readFirestoreString(addressFields.street),
      city: readFirestoreString(addressFields.city),
      district: readFirestoreString(addressFields.district),
      state: readFirestoreString(addressFields.state),
      pinCode: readFirestoreString(addressFields.pinCode),
    },
  };
}

// ============================================================
// CEO: GET EMPLOYEE APPROVAL REQUESTS
// ============================================================

// CEO can view employee requests by status.
// Default status is PENDING.

app.get(
  "/api/ceo/employee-requests",
  authMiddleware,
  requireRole("CEO"),
  async (c) => {
    try {
      // Read requested status from query parameters.
      const requestedStatus = c.req.query("status") ?? "PENDING";

      // Allow only valid approval statuses.
      const allowedStatuses = ["PENDING", "APPROVED", "REJECTED"];

      if (!allowedStatuses.includes(requestedStatus)) {
        return c.json(
          {
            success: false,
            message: "Invalid employee request status.",
          },
          400,
        );
      }

      // Fetch employee requests from Firestore.
      const requests = await getEmployeeRequests(c.env, requestedStatus);

      // Convert Firestore documents into frontend-friendly objects.
      const formattedRequests = requests.map((request) => {
        const employee = convertRequestToEmployeeInput(request.fields);

        return {
          requestId: request.id,
          ...employee,
          status: readFirestoreString(request.fields.status),
          requestedBy: readFirestoreString(request.fields.requestedBy),
          requestedAt: readFirestoreTimestamp(request.fields.requestedAt),
          reviewedBy: readFirestoreString(request.fields.reviewedBy),
          reviewedAt: readFirestoreTimestamp(request.fields.reviewedAt),
          rejectionReason: readFirestoreString(request.fields.rejectionReason),
        };
      });

      return c.json({
        success: true,
        count: formattedRequests.length,
        requests: formattedRequests,
      });
    } catch (error) {
      console.error("CEO employee request fetch failed:", error);

      return c.json(
        {
          success: false,
          message: "Unable to fetch employee requests.",
        },
        500,
      );
    }
  },
);

// ============================================================
// CEO: APPROVE OR REJECT EMPLOYEE REQUEST
// ============================================================

// Request body for this endpoint:
//
// Approve:
// { "decision": "APPROVE" }
//
// Reject:
// { "decision": "REJECT", "rejectionReason": "Reason here" }

app.post(
  "/api/ceo/employee-requests/:requestId/decision",
  authMiddleware,
  requireRole("CEO"),
  async (c) => {
    try {
      // Get employee request ID from the URL.
      const requestId = c.req.param("requestId");

      // Validate request ID before using it.
      if (!requestId) {
        return c.json(
          {
            success: false,
            message: "Employee request ID is required.",
          },
          400,
        );
      }

      // Read the CEO's decision.
      const body = await c.req.json<{
        decision?: string;
        rejectionReason?: string;
      }>();

      const decision = body.decision?.toUpperCase();
      const rejectionReason = body.rejectionReason?.trim();

      // Validate the CEO's decision.
      if (decision !== "APPROVE" && decision !== "REJECT") {
        return c.json(
          {
            success: false,
            message: "Decision must be APPROVE or REJECT.",
          },
          400,
        );
      }

      // A rejection must include a reason.
      if (decision === "REJECT" && !rejectionReason) {
        return c.json(
          {
            success: false,
            message: "Please provide a rejection reason.",
          },
          400,
        );
      }

      // Get the authenticated CEO UID from verified authentication.
      const ceo = c.get("user");

      // Fetch the employee request from Firestore.
      const request = await getEmployeeRequestById(c.env, requestId);

      // Stop if the request does not exist.
      if (!request) {
        return c.json(
          {
            success: false,
            message: "Employee request not found.",
          },
          404,
        );
      }

      // Check that this request is still awaiting approval.
      const currentStatus = readFirestoreString(request.fields.status);

      if (currentStatus !== "PENDING") {
        return c.json(
          {
            success: false,
            message: `This request has already been ${currentStatus.toLowerCase()}.`,
          },
          409,
        );
      }

      // ------------------------------------------------------
      // REJECTION WORKFLOW
      // ------------------------------------------------------

      if (decision === "REJECT") {
        // Update request status without creating a Firebase account.
        await updateEmployeeRequest(
          c.env,
          requestId,
          "REJECTED",
          ceo.uid,
          rejectionReason,
        );

        return c.json({
          success: true,
          message: "Employee request rejected successfully.",
          requestId,
          status: "REJECTED",
        });
      }

      // ------------------------------------------------------
      // APPROVAL WORKFLOW
      // ------------------------------------------------------

      // Convert the saved Firestore request into employee data.
      const employeeData = convertRequestToEmployeeInput(request.fields);

      // Verify that all required employee details exist.
      if (
        !employeeData.name ||
        !employeeData.email ||
        !employeeData.mobile ||
        !employeeData.designation ||
        !employeeData.address.houseNo ||
        !employeeData.address.street ||
        !employeeData.address.city ||
        !employeeData.address.district ||
        !employeeData.address.state ||
        !employeeData.address.pinCode
      ) {
        return c.json(
          {
            success: false,
            message: "Employee request contains incomplete details.",
          },
          400,
        );
      }

      // Create Firebase Authentication account.
      // This function generates a random temporary password internally.
      const firebaseUser = await createFirebaseAuthUser(c.env, {
        email: employeeData.email,
        name: employeeData.name,
      });

      // Create the employee profile in Firestore using Firebase UID.
      await createFirestoreUserProfile(
        c.env,
        firebaseUser.localId,
        employeeData,
      );

      // Mark the request as approved after account and profile creation.
      await updateEmployeeRequest(c.env, requestId, "APPROVED", ceo.uid);

      // Send the employee a password setup email.
      // Email failure does not undo the completed approval.
      let passwordSetupEmailSent = false;

      try {
        await sendEmployeePasswordSetupEmail(c.env, firebaseUser.email);

        passwordSetupEmailSent = true;
      } catch (emailError) {
        console.error("Employee password setup email failed:", emailError);
      }

      // Return the final approval result.
      return c.json({
        success: true,
        message: passwordSetupEmailSent
          ? "Employee approved successfully. Password setup email sent."
          : "Employee approved, but password setup email could not be sent.",
        requestId,
        uid: firebaseUser.localId,
        status: "APPROVED",
        passwordSetupEmailSent,
      });
    } catch (error) {
      console.error("CEO employee approval failed:", error);

      return c.json(
        {
          success: false,
          message: "Unable to process employee approval decision.",
        },
        500,
      );
    }
  },
);

// ============================================================
// SURVEY MANAGEMENT - SURVEYOR
// ============================================================

// CREATE SURVEY DRAFT
app.post("/api/surveys", authMiddleware, requireRole("SURVEYOR"), async (c) => {
  try {
    const body = await c.req.json<{
      sections?: Record<string, unknown>;
      totalMonthlyCost?: number;
    }>();

    if (
      !body.sections ||
      typeof body.sections !== "object" ||
      Array.isArray(body.sections)
    ) {
      return c.json(
        {
          success: false,
          message: "Valid survey sections are required.",
        },
        400,
      );
    }

    if (
      body.totalMonthlyCost !== undefined &&
      (typeof body.totalMonthlyCost !== "number" ||
        !Number.isFinite(body.totalMonthlyCost) ||
        body.totalMonthlyCost < 0)
    ) {
      return c.json(
        {
          success: false,
          message: "Invalid total monthly cost.",
        },
        400,
      );
    }

    const user = c.get("user");
    const employee = await getFirestoreUser(c.env, user.uid);

    if (!employee || !employee.isActive || employee.role !== "SURVEYOR") {
      return c.json(
        {
          success: false,
          message: "Active Surveyor profile not found.",
        },
        403,
      );
    }

    const survey = await createSurveyDraft(
      c.env,
      {
        sections: body.sections,
        totalMonthlyCost: body.totalMonthlyCost,
      },
      {
        uid: user.uid,
        name: employee.name,
        email: employee.email,
      },
    );

    return c.json(
      {
        success: true,
        message: "Survey draft created successfully.",
        survey,
      },
      201,
    );
  } catch (error) {
    console.error("Survey draft creation failed:", error);

    return c.json(
      {
        success: false,
        message: "Unable to create survey draft.",
      },
      500,
    );
  }
});

// UPDATE EXISTING SURVEY DRAFT
app.put(
  "/api/surveys/:surveyId",
  authMiddleware,
  requireRole("SURVEYOR"),
  async (c) => {
    try {
      const surveyId = c.req.param("surveyId");

      if (!surveyId) {
        return c.json(
          {
            success: false,
            message: "Survey ID is required.",
          },
          400,
        );
      }

      const user = c.get("user");

      const body = await c.req.json<{
        sections?: Record<string, unknown>;
        totalMonthlyCost?: number;
      }>();

      if (
        !body.sections ||
        typeof body.sections !== "object" ||
        Array.isArray(body.sections)
      ) {
        return c.json(
          {
            success: false,
            message: "Valid survey sections are required.",
          },
          400,
        );
      }

      if (
        body.totalMonthlyCost !== undefined &&
        (typeof body.totalMonthlyCost !== "number" ||
          !Number.isFinite(body.totalMonthlyCost) ||
          body.totalMonthlyCost < 0)
      ) {
        return c.json(
          {
            success: false,
            message: "Invalid total monthly cost.",
          },
          400,
        );
      }

      const result = await updateSurveyDraft(c.env, surveyId, user.uid, {
        sections: body.sections,
        totalMonthlyCost: body.totalMonthlyCost,
      });

      return c.json({
        success: true,
        message: "Survey draft updated successfully.",
        result,
      });
    } catch (error) {
      console.error("Survey draft update failed:", error);

      return c.json(
        {
          success: false,
          message: "Unable to update survey draft.",
        },
        500,
      );
    }
  },
);

// SUBMIT SURVEY FOR OPERATION HEAD REVIEW
app.post(
  "/api/surveys/:surveyId/submit",
  authMiddleware,
  requireRole("SURVEYOR"),
  async (c) => {
    try {
      const surveyId = c.req.param("surveyId");

      if (!surveyId) {
        return c.json(
          {
            success: false,
            message: "Survey ID is required.",
          },
          400,
        );
      }

      const user = c.get("user");

      await submitSurvey(c.env, surveyId, user.uid);

      return c.json({
        success: true,
        message: "Survey submitted successfully for review.",
        surveyId,
        status: "SUBMITTED",
      });
    } catch (error) {
      console.error("Survey submission failed:", error);

      return c.json(
        {
          success: false,
          message: "Unable to submit survey.",
        },
        500,
      );
    }
  },
);

// SURVEYOR: RESPOND TO A CLARIFICATION REQUEST
app.post(
  "/api/surveys/:surveyId/clarification-response",
  authMiddleware,
  requireRole("SURVEYOR"),
  async (c) => {
    try {
      const surveyId = c.req.param("surveyId");

      if (!surveyId) {
        return c.json(
          { success: false, message: "Survey ID is required." },
          400,
        );
      }

      const body = await c.req.json<{
        response?: string;
        attachments?: string[];
      }>();

      const response = body.response?.trim() ?? "";
      const attachments = body.attachments ?? [];

      if (!response) {
        return c.json(
          {
            success: false,
            message: "Please provide a clarification response.",
          },
          400,
        );
      }

      if (response.length > 5000) {
        return c.json(
          {
            success: false,
            message: "Response cannot exceed 5000 characters.",
          },
          400,
        );
      }

      if (!Array.isArray(attachments) || attachments.length > 10) {
        return c.json(
          { success: false, message: "You can attach a maximum of 10 files." },
          400,
        );
      }

      const invalidAttachment = attachments.some(
        (url) =>
          typeof url !== "string" ||
          url.length > 2048 ||
          !url.startsWith("https://"),
      );

      if (invalidAttachment) {
        return c.json(
          { success: false, message: "Attachments must be valid HTTPS URLs." },
          400,
        );
      }

      const user = c.get("user");
      const result = await submitSurveyClarificationResponse(
        c.env,
        surveyId,
        user.uid,
        response,
        attachments,
      );

      return c.json({
        success: true,
        message: "Clarification response submitted successfully.",
        result,
      });
    } catch (error) {
      console.error("Survey clarification response failed:", error);
      return c.json(
        { success: false, message: "Unable to submit clarification response." },
        500,
      );
    }
  },
);

// GET LOGGED-IN SURVEYOR'S SURVEYS
app.get(
  "/api/surveys/my-surveys",
  authMiddleware,
  requireRole("SURVEYOR"),
  async (c) => {
    try {
      const user = c.get("user");

      const surveys = await getMySurveys(c.env, user.uid);

      return c.json({
        success: true,
        count: surveys.length,
        surveys,
      });
    } catch (error) {
      console.error("Survey list fetch failed:", error);

      return c.json(
        {
          success: false,
          message: "Unable to fetch your surveys.",
        },
        500,
      );
    }
  },
);

/* ============================================================
   OPERATION HEAD: SURVEY APPROVAL
   ============================================================ */

// GET SURVEYS WAITING FOR OPERATION HEAD REVIEW

app.get(
  "/api/operation-head/surveys",
  authMiddleware,
  requireRole("OPERATION_HEAD"),
  async (c) => {
    try {
      const [submittedSurveys, respondedSurveys] = await Promise.all([
        getSurveysByStatus(c.env, "SUBMITTED"),
        getSurveysByStatus(c.env, "OH_RESPONSE_SUBMITTED"),
      ]);

      const surveys = [...submittedSurveys, ...respondedSurveys].sort(
        (a: any, b: any) =>
          new Date(b.updatedAt || b.createdAt).getTime() -
          new Date(a.updatedAt || a.createdAt).getTime(),
      );

      return c.json({
        success: true,
        count: surveys.length,
        surveys,
      });
    } catch (error) {
      console.error("Operation Head survey fetch failed:", error);

      return c.json(
        {
          success: false,
          message: "Unable to fetch submitted surveys.",
        },
        500,
      );
    }
  },
);

// HISTORICAL OPERATION HEAD APPROVALS
app.get(
  "/api/operation-head/approved-surveys",
  authMiddleware,
  requireRole("OPERATION_HEAD"),
  async (c) => {
    try {
      const surveys = await getSurveysByDecision(
        c.env,
        "OPERATION_HEAD",
        "APPROVE",
      );
      return c.json({ success: true, count: surveys.length, surveys });
    } catch (error) {
      console.error("Operation Head approved survey fetch failed:", error);
      return c.json(
        { success: false, message: "Unable to fetch approved surveys." },
        500,
      );
    }
  },
);

// HISTORICAL OPERATION HEAD CLARIFICATION REQUESTS (SEND-BACKS)
app.get(
  "/api/operation-head/returned-surveys",
  authMiddleware,
  requireRole("OPERATION_HEAD"),
  async (c) => {
    try {
      const surveys = await getSurveysByDecision(
        c.env,
        "OPERATION_HEAD",
        "REJECT",
      );
      return c.json({ success: true, count: surveys.length, surveys });
    } catch (error) {
      console.error("Operation Head returned survey fetch failed:", error);
      return c.json(
        { success: false, message: "Unable to fetch returned surveys." },
        500,
      );
    }
  },
);

// OPERATION HEAD APPROVE OR REJECT SURVEY

app.post(
  "/api/operation-head/surveys/:surveyId/decision",
  authMiddleware,
  requireRole("OPERATION_HEAD"),
  async (c) => {
    try {
      const surveyId = c.req.param("surveyId");

      if (!surveyId) {
        return c.json(
          {
            success: false,
            message: "Survey ID is required.",
          },
          400,
        );
      }

      const body = await c.req.json<{
        decision?: string;
        remarks?: string;
      }>();

      const decision = body.decision?.toUpperCase();
      const remarks = body.remarks?.trim() ?? "";

      if (decision !== "APPROVE" && decision !== "REJECT") {
        return c.json(
          {
            success: false,
            message: "Decision must be APPROVE or REJECT.",
          },
          400,
        );
      }

      if (decision === "REJECT" && !remarks) {
        return c.json(
          {
            success: false,
            message: "Rejection remarks are required.",
          },
          400,
        );
      }

      if (remarks.length > 2000) {
        return c.json(
          {
            success: false,
            message: "Remarks cannot exceed 2000 characters.",
          },
          400,
        );
      }

      const reviewer = c.get("user");

      const result = await updateSurveyApproval(
        c.env,
        surveyId,
        {
          uid: reviewer.uid,
          email: reviewer.email,
        },
        "OPERATION_HEAD",
        decision,
        remarks,
      );

      return c.json({
        success: true,
        message:
          decision === "REJECT"
            ? "Survey sent back to Surveyor for clarification."
            : "Survey approved and forwarded to CEO.",
        result,
      });
    } catch (error) {
      console.error("Operation Head decision failed:", error);

      return c.json(
        {
          success: false,
          message: "Unable to process survey decision.",
        },
        500,
      );
    }
  },
);


/* ============================================================
   DASHBOARD STATISTICS - OPERATION HEAD & CEO
   ============================================================ */

app.get(
  "/api/dashboard/stats",
  authMiddleware,
  async (c) => {
    try {
      const user = c.get("user");

      if (!["OPERATION_HEAD", "CEO"].includes(user.role)) {
        return c.json(
          {
            success: false,
            message: "You are not authorized to access dashboard statistics.",
          },
          403,
        );
      }

      const surveys = await getAllSurveysForDashboard(c.env);

      const getStatus = (survey: any) => String(survey.status || "");

      const clarificationHistory = (survey: any) =>
        Array.isArray(survey.clarificationHistory)
          ? survey.clarificationHistory
          : [];

      const hasReturnedHistory = (
        survey: any,
        stage?: "OPERATION_HEAD" | "CEO",
      ) =>
        clarificationHistory(survey).some(
          (entry: any) =>
            ["OPERATION_HEAD", "CEO"].includes(entry.stage) &&
            (!stage || entry.stage === stage),
        );

      const isReturned = (survey: any) =>
        ["OH_CLARIFICATION_REQUIRED", "CEO_CLARIFICATION_REQUIRED"].includes(
          getStatus(survey),
        ) || hasReturnedHistory(survey);

      const stats =
        user.role === "OPERATION_HEAD"
          ? {
              pendingSurveys: surveys.filter((survey: any) =>
                ["SUBMITTED", "OH_RESPONSE_SUBMITTED"].includes(
                  getStatus(survey),
                ),
              ).length,

              approvedSurveys: surveys.filter(
                (survey: any) =>
                  Boolean(survey.operationHeadReviewedAt) ||
                  [
                    "OPERATION_HEAD_APPROVED",
                    "CEO_CLARIFICATION_REQUIRED",
                    "CEO_RESPONSE_SUBMITTED",
                    "APPROVED",
                  ].includes(getStatus(survey)),
              ).length,

              rejectedSurveys: surveys.filter(
                (survey: any) =>
                  ["OH_CLARIFICATION_REQUIRED"].includes(getStatus(survey)) ||
                  hasReturnedHistory(survey, "OPERATION_HEAD"),
              ).length,

              allSurveys: surveys.length,
            }
          : {
              pendingFinalApproval: surveys.filter((survey: any) =>
                [
                  "OPERATION_HEAD_APPROVED",
                  "CEO_RESPONSE_SUBMITTED",
                ].includes(getStatus(survey)),
              ).length,

              approvedSurveys: surveys.filter(
                (survey: any) => getStatus(survey) === "APPROVED",
              ).length,

              // Combined returns from Operation Head and CEO.
              rejectedSurveys: surveys.filter(isReturned).length,

              allSurveys: surveys.length,
            };

      return c.json({
        success: true,
        role: user.role,
        stats,
      });
    } catch (error) {
      console.error("Dashboard statistics failed:", error);

      return c.json(
        {
          success: false,
          message: "Unable to load dashboard statistics.",
        },
        500,
      );
    }
  },
);


/* ============================================================
   CEO: FINAL SURVEY APPROVAL
   ============================================================ */

// GET OPERATION HEAD-APPROVED SURVEYS

app.get("/api/ceo/surveys", authMiddleware, requireRole("CEO"), async (c) => {
  try {
    const [approvedByOperationHead, respondedSurveys] = await Promise.all([
      getSurveysByStatus(c.env, "OPERATION_HEAD_APPROVED"),
      getSurveysByStatus(c.env, "CEO_RESPONSE_SUBMITTED"),
    ]);

    const surveys = [...approvedByOperationHead, ...respondedSurveys].sort(
      (a: any, b: any) =>
        new Date(b.updatedAt || b.createdAt).getTime() -
        new Date(a.updatedAt || a.createdAt).getTime(),
    );

    return c.json({
      success: true,
      count: surveys.length,
      surveys,
    });
  } catch (error) {
    console.error("CEO survey fetch failed:", error);

    return c.json(
      {
        success: false,
        message: "Unable to fetch surveys for final approval.",
      },
      500,
    );
  }
});

// HISTORICAL CEO FINAL APPROVALS
app.get(
  "/api/ceo/approved-surveys",
  authMiddleware,
  requireRole("CEO"),
  async (c) => {
    try {
      const surveys = await getSurveysByDecision(c.env, "CEO", "APPROVE");
      return c.json({ success: true, count: surveys.length, surveys });
    } catch (error) {
      console.error("CEO approved survey fetch failed:", error);
      return c.json(
        { success: false, message: "Unable to fetch approved surveys." },
        500,
      );
    }
  },
);

// HISTORICAL CEO CLARIFICATION REQUESTS (SEND-BACKS)
app.get(
  "/api/ceo/returned-surveys",
  authMiddleware,
  requireRole("CEO"),
  async (c) => {
    try {
      const surveys = await getSurveysByDecision(c.env, "CEO", "REJECT");
      return c.json({ success: true, count: surveys.length, surveys });
    } catch (error) {
      console.error("CEO returned survey fetch failed:", error);
      return c.json(
        { success: false, message: "Unable to fetch returned surveys." },
        500,
      );
    }
  },
);

// CEO FINAL APPROVE OR REJECT

app.post(
  "/api/ceo/surveys/:surveyId/decision",
  authMiddleware,
  requireRole("CEO"),
  async (c) => {
    try {
      const surveyId = c.req.param("surveyId");

      if (!surveyId) {
        return c.json(
          {
            success: false,
            message: "Survey ID is required.",
          },
          400,
        );
      }

      const body = await c.req.json<{
        decision?: string;
        remarks?: string;
      }>();

      const decision = body.decision?.toUpperCase();
      const remarks = body.remarks?.trim() ?? "";

      if (decision !== "APPROVE" && decision !== "REJECT") {
        return c.json(
          {
            success: false,
            message: "Decision must be APPROVE or REJECT.",
          },
          400,
        );
      }

      if (decision === "REJECT" && !remarks) {
        return c.json(
          {
            success: false,
            message: "Rejection remarks are required.",
          },
          400,
        );
      }

      if (remarks.length > 2000) {
        return c.json(
          {
            success: false,
            message: "Remarks cannot exceed 2000 characters.",
          },
          400,
        );
      }

      const reviewer = c.get("user");

      const result = await updateSurveyApproval(
        c.env,
        surveyId,
        {
          uid: reviewer.uid,
          email: reviewer.email,
        },
        "CEO",
        decision,
        remarks,
      );

      return c.json({
        success: true,
        message:
          decision === "REJECT"
            ? "Survey sent back to Surveyor for clarification."
            : "Survey finally approved.",
        result,
      });
    } catch (error) {
      console.error("CEO final decision failed:", error);

      return c.json(
        {
          success: false,
          message: "Unable to process final survey decision.",
        },
        500,
      );
    }
  },
);

// --------------------------------------------------
// TEMPORARY: Admin-only Resend email test
// Keep this endpoint until the real notification
// workflow has been tested successfully.
// --------------------------------------------------

app.post(
  "/api/admin/test-email",
  authMiddleware,
  requireRole("ADMIN"),
  async (c) => {
    try {
      const result = await sendEmail(c.env, {
        to: "adminnextgenprimewaysolution26@gmail.com",
        subject: "NextGen PrimeWay - Email Integration Test",
        html: `
          <div style="font-family: Arial, sans-serif; padding: 20px;">
            <h2 style="color: #195480;">NextGen PrimeWay</h2>

            <p>Hello,</p>

            <p>
              Resend email integration is working successfully
              with the NextGen PrimeWay Survey Portal.
            </p>

            <p>
              This is a test email from your Cloudflare Worker backend.
            </p>

            <p>
              Regards,<br />
              NextGen PrimeWay Solutions LLP
            </p>
          </div>
        `,
      });

      return c.json({
        success: true,
        message: "Test email sent successfully",
        emailId: result.id,
      });
    } catch (error) {
      console.error("Test email failed:", error);

      return c.json(
        {
          success: false,
          message: "Failed to send test email",
        },
        500,
      );
    }
  },
);

/* ============================================================
   SURVEYOR: SECURE CLOUDINARY UPLOAD SIGNATURE
   ============================================================ */

// Only authenticated Surveyors can request an upload signature.
// The survey must belong to the Surveyor and remain in DRAFT.

app.post(
  "/api/cloudinary/signature",
  authMiddleware,
  requireRole("SURVEYOR"),
  async (c) => {
    try {
      const body = await c.req.json<{
        surveyId?: string;
        section?: string;
      }>();

      const surveyId = body.surveyId?.trim();
      const section = body.section?.trim();

      if (!surveyId || !section) {
        return c.json(
          {
            success: false,
            message: "Survey ID and section are required.",
          },
          400,
        );
      }

      // Only the two photo-upload sections are permitted.
      const allowedSections = ["bypassInspection", "photographicEvidence"];

      if (!allowedSections.includes(section)) {
        return c.json(
          {
            success: false,
            message: "Invalid photo upload section.",
          },
          400,
        );
      }

      // Verify ownership and DRAFT status in Firestore.
      const user = c.get("user");

      await verifySurveyDraftOwnership(c.env, surveyId, user.uid);

      // Ensure Cloudinary configuration exists.
      const cloudName = c.env.CLOUDINARY_CLOUD_NAME;
      const apiKey = c.env.CLOUDINARY_API_KEY;
      const apiSecret = c.env.CLOUDINARY_API_SECRET;

      if (!cloudName || !apiKey || !apiSecret) {
        console.error("Cloudinary environment configuration is missing.");

        return c.json(
          {
            success: false,
            message: "Cloudinary upload is not configured.",
          },
          500,
        );
      }

      // Create a fixed upload folder.
      // Frontend cannot choose arbitrary folders.
      const folder = `nextgen-primeway/surveys/${surveyId}/${section}`;

      const timestamp = Math.floor(Date.now() / 1000);

      // Cloudinary signed upload parameters must be alphabetically sorted.
      const parametersToSign = [
        `folder=${folder}`,
        `timestamp=${timestamp}`,
      ].join("&");

      // Cloudinary signature = SHA1(parameters + API secret).
      const signatureInput = new TextEncoder().encode(
        parametersToSign + apiSecret,
      );

      const hashBuffer = await crypto.subtle.digest("SHA-1", signatureInput);

      const signature = Array.from(new Uint8Array(hashBuffer))
        .map((byte) => byte.toString(16).padStart(2, "0"))
        .join("");

      return c.json({
        success: true,
        cloudName,
        apiKey,
        timestamp,
        folder,
        signature,
      });
    } catch (error) {
      console.error("Cloudinary signature generation failed:", error);

      const message = error instanceof Error ? error.message : "";

      if (
        message.includes("not found") ||
        message.includes("cannot access") ||
        message.includes("Only draft")
      ) {
        return c.json(
          {
            success: false,
            message: "Survey ownership or draft verification failed.",
          },
          403,
        );
      }

      return c.json(
        {
          success: false,
          message: "Unable to generate Cloudinary upload signature.",
        },
        500,
      );
    }
  },
);

// --------------------------------------------------
// Export Hono application for Cloudflare Workers
// --------------------------------------------------

export default app;
