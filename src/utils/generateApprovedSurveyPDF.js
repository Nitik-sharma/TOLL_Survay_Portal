
import jsPDF from "jspdf";

const BLUE = [25, 84, 128];
const GREEN = [87, 138, 72];
const DARK = [38, 50, 56];
const GREY = [100, 116, 139];

const SECTION_LABELS = [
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

const formatDate = (value) => {
  if (!value) return "Not available";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Not available"
    : date.toLocaleString("en-IN");
};

const displayValue = (value) => {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
};

function collectPhotos(value, label = "Photographic Evidence", result = []) {
  if (Array.isArray(value)) {
    value.forEach((item) => {
      if (item && typeof item === "object" && item.url) {
        result.push({
          label,
          url: item.url,
          name: item.originalFilename || "Survey photograph",
        });
      }
    });
    return result;
  }

  if (value && typeof value === "object") {
    Object.entries(value).forEach(([key, item]) => {
      collectPhotos(item, key, result);
    });
  }

  return result;
}

async function imageToDataUrl(url) {
  const response = await fetch(url, { mode: "cors" });
  if (!response.ok) throw new Error("Image download failed");

  const blob = await response.blob();

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export async function generateApprovedSurveyPDF(survey, decisionResult = {}) {
  if (survey?.status !== "APPROVED") {
    throw new Error("Official PDF is available only after CEO final approval.");
  }

  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });

  const pageWidth = 210;
  const pageHeight = 297;
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  let y = 15;

  const addPageIfNeeded = (height = 10) => {
    if (y + height > pageHeight - 18) {
      pdf.addPage();
      y = 18;
    }
  };

  const addText = (value, options = {}) => {
    const {
      size = 9,
      color = DARK,
      bold = false,
      indent = 0,
    } = options;

    pdf.setFont("helvetica", bold ? "bold" : "normal");
    pdf.setFontSize(size);
    pdf.setTextColor(...color);

    const lines = pdf.splitTextToSize(
      displayValue(value),
      contentWidth - indent,
    );

    const lineHeight = size * 0.42 + 1.5;
    addPageIfNeeded(lines.length * lineHeight + 2);

    pdf.text(lines, margin + indent, y);
    y += lines.length * lineHeight + 2;
  };

  const addHeading = (title) => {
    addPageIfNeeded(14);
    pdf.setFillColor(...BLUE);
    pdf.roundedRect(margin, y, contentWidth, 9, 1.5, 1.5, "F");
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(9);
    pdf.setTextColor(255, 255, 255);
    pdf.text(title, margin + 3, y + 6);
    y += 14;
  };

  const addFieldRows = (data) => {
    if (!data || typeof data !== "object") {
      addText("No information available.", { color: GREY });
      return;
    }

    Object.entries(data).forEach(([label, value]) => {
      if (value && typeof value === "object" && !Array.isArray(value)) {
        addText(label, { bold: true, color: BLUE });
        addFieldRows(value);
        return;
      }

      if (Array.isArray(value)) {
        addText(label, { bold: true, color: BLUE });
        value.forEach((item) => addText(displayValue(item), { indent: 3 }));
        return;
      }

      addText(`${label}: ${displayValue(value)}`);
    });
  };

  const addTable = (data) => {
    if (!data || typeof data !== "object") {
      addText("No assessment information available.", { color: GREY });
      return;
    }

    const entries = Object.entries(data);

    entries.forEach(([itemName, item]) => {
      const details =
        item && typeof item === "object"
          ? Object.entries(item)
          : [["Value", item]];

      addPageIfNeeded(12);
      addText(itemName, { bold: true, color: BLUE });

      details.forEach(([key, value]) => {
        addText(`   ${key}: ${displayValue(value)}`, { indent: 2 });
      });

      pdf.setDrawColor(220, 226, 232);
      pdf.line(margin, y, pageWidth - margin, y);
      y += 2;
    });
  };

  // Official report header
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(15);
  pdf.setTextColor(...BLUE);
  pdf.text("NEXTGEN PRIMEWAY SOLUTIONS LLP", margin, y);
  y += 8;

  pdf.setFontSize(11);
  pdf.setTextColor(...DARK);
  pdf.text("PRE-BID TOLL PLAZA PHYSICAL SURVEY REPORT", margin, y);
  y += 6;

  pdf.setFontSize(8);
  pdf.setTextColor(...GREY);
  pdf.text("Confidential - Internal Use Only", margin, y);
  y += 8;

  pdf.setFillColor(230, 244, 232);
  pdf.roundedRect(margin, y, contentWidth, 10, 1.5, 1.5, "F");
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(10);
  pdf.setTextColor(...GREEN);
  pdf.text("FINAL STATUS: APPROVED", margin + 3, y + 6.5);
  y += 16;

  addText(`Survey ID: ${survey.surveyId || survey.id || "—"}`, { bold: true });
  addText(
    `Toll Plaza: ${
      survey.sections?.generalInformation?.["Project/Plaza Name"] ||
      survey.plazaName ||
      "—"
    }`,
    { bold: true },
  );
  addText(`Surveyor: ${survey.surveyorName || survey.surveyorEmail || "—"}`);
  addText(`Survey Date: ${formatDate(survey.submittedAt || survey.createdAt)}`);
  addText(`Final Approval Date: ${formatDate(
    decisionResult?.ceoReviewedAt ||
    decisionResult?.reviewedAt ||
    survey.ceoReviewedAt
  )}`);

  // All original survey sections in order
  for (const [key, title] of SECTION_LABELS) {
    addHeading(title);

    const sectionData = survey.sections?.[key];

    if (key === "photographicEvidence") {
      addText("Photographic evidence is attached below.");
      continue;
    }

    if (key === "infrastructureAssessment" ||
        key === "humanResourceAssessment" ||
        key === "riskAssessment") {
      addTable(sectionData);
    } else if (key === "majorObservations") {
      addText(sectionData || "—");
    } else {
      addFieldRows(sectionData);
    }
  }

  // Actual uploaded photographs
  addHeading("Photographic Evidence - Attached Images");

  const photos = collectPhotos(survey.sections?.photographicEvidence);

  for (const photo of photos) {
    try {
      const imageData = await imageToDataUrl(photo.url);
      const imageType = imageData.startsWith("data:image/png")
        ? "PNG"
        : "JPEG";

      addPageIfNeeded(85);
      addText(photo.label, { bold: true, color: BLUE });
      addText(photo.name, { color: GREY, size: 8 });

      const properties = pdf.getImageProperties(imageData);
      const maxWidth = contentWidth;
      const maxHeight = 68;
      const ratio = Math.min(
        maxWidth / properties.width,
        maxHeight / properties.height,
      );

      const width = properties.width * ratio;
      const height = properties.height * ratio;

      addPageIfNeeded(height + 5);
      pdf.addImage(
        imageData,
        imageType,
        margin,
        y,
        width,
        height,
      );
      y += height + 7;
    } catch {
      addText(`${photo.name}: Image could not be embedded.`, {
        color: GREY,
      });
      addText(`Image reference: ${photo.url}`, { size: 7 });
    }
  }

  // Approval and clarification history - CEO/internal document only
  addHeading("Approval Details");

  const operationHead = {
    reviewer: survey.operationHeadReviewerEmail ||
      survey.operationHeadReviewedBy,
    date: survey.operationHeadReviewedAt,
    remarks: survey.operationHeadRemarks,
  };

  const ceo = {
    reviewer: decisionResult?.ceoReviewerEmail ||
      decisionResult?.reviewerEmail ||
      survey.ceoReviewerEmail ||
      survey.ceoReviewedBy,
    date: decisionResult?.ceoReviewedAt ||
      decisionResult?.reviewedAt ||
      survey.ceoReviewedAt,
    remarks: decisionResult?.ceoRemarks || survey.ceoRemarks,
  };

  addText("Operation Head Approval", { bold: true, color: BLUE });
  addText(`Approved By: ${operationHead.reviewer || "Not available"}`);
  addText(`Approval Date: ${formatDate(operationHead.date)}`);
  addText(`Remarks: ${operationHead.remarks || "—"}`);

  addText("CEO Final Approval", { bold: true, color: GREEN });
  addText(`Approved By: ${ceo.reviewer || "Not available"}`);
  addText(`Approval Date: ${formatDate(ceo.date)}`);
  addText(`Remarks: ${ceo.remarks || "—"}`);

  const clarifications = survey.clarificationHistory || [];

  if (clarifications.length) {
    addHeading("Clarification History");

    clarifications.forEach((item, index) => {
      addText(`Clarification Round ${index + 1}`, {
        bold: true,
        color: BLUE,
      });
      addText(`Stage: ${item.stage || "—"}`);
      addText(`Request: ${item.remark || "—"}`);
      addText(`Surveyor Response: ${item.response || "Not submitted"}`);
      addText(`Requested: ${formatDate(item.requestedAt)}`);
      addText(`Responded: ${formatDate(item.respondedAt)}`);
    });
  }

  // Footer and page numbering
  const totalPages = pdf.getNumberOfPages();

  for (let page = 1; page <= totalPages; page += 1) {
    pdf.setPage(page);
    pdf.setDrawColor(210, 218, 225);
    pdf.line(margin, pageHeight - 13, pageWidth - margin, pageHeight - 13);

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7);
    pdf.setTextColor(...GREY);
    pdf.text("NextGen PrimeWay Solutions LLP - Confidential", margin, pageHeight - 8);
    pdf.text(`Page ${page} of ${totalPages}`, pageWidth - margin, pageHeight - 8, {
      align: "right",
    });
  }

  const safeName = (survey.surveyId || "approved-survey").replace(
    /[^a-zA-Z0-9-_]/g,
    "_",
  );

  pdf.save(`${safeName}_Official_Approved_Report.pdf`);
}
