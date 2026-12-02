import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Save,
  Send,
  CheckCircle2,
  ClipboardList,
} from "lucide-react";

import {
  surveySections,
  createInitialSurveyData,
  calculateMonthlyCost,
} from "../constants/surveySchema";

import {
  createSurvey,
  updateSurvey,
  submitSurvey,
  getMySurveys,
} from "../services/surveyService";

import { uploadSurveyImage } from "../services/cloudinaryService";

const inputClass =
  "w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-[#195480] focus:ring-2 focus:ring-blue-100";

const labelClass = "block text-sm font-semibold text-gray-700 mb-1.5";

const sectionKeys = [
  "generalInformation",
  "infrastructureAssessment",
  "humanResourceAssessment",
  "riskAssessment",
  "bypassInspection",
  "photographicEvidence",
  "operatingCost",
  "majorObservations",
  "recommendation",
  "verifiedBy",
];

const PHOTO_CATEGORIES = [
  "Front View of Toll Plaza",
  "Rear View of Toll Plaza",
  "Washrooms",
];

const currency = (amount) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);

export default function NewSurvey() {
  const navigate = useNavigate();

  const [formData, setFormData] = useState(createInitialSurveyData());
  const [currentStep, setCurrentStep] = useState(0);
  const [surveyId, setSurveyId] = useState("");
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [unauthorizedCutFiles, setUnauthorizedCutFiles] = useState([]);
  const [section6Photos, setSection6Photos] = useState({
    "Front View of Toll Plaza": [],
    "Rear View of Toll Plaza": [],
    Washrooms: [],
  });
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [loadingDraft, setLoadingDraft] = useState(true);

  // Restore the latest saved draft when the Surveyor returns to this page.
  // Start every new survey with a clean form.
  // Existing drafts should be opened separately from My Surveys.
  useEffect(() => {
    setFormData(createInitialSurveyData());

    setSurveyId("");

    setUnauthorizedCutFiles([]);

    setSection6Photos({
      "Front View of Toll Plaza": [],
      "Rear View of Toll Plaza": [],
      Washrooms: [],
    });

    setCurrentStep(0);
    setLoadingDraft(false);
  }, []);
  const totalCost = useMemo(
    () => calculateMonthlyCost(formData.sections.operatingCost),
    [formData.sections.operatingCost],
  );

  const currentSection = surveySections[currentStep];
  const currentKey = sectionKeys[currentStep];

  const updateSection = (field, value) => {
    setFormData((previous) => ({
      ...previous,
      sections: {
        ...previous.sections,
        [currentKey]: {
          ...previous.sections[currentKey],
          [field]: value,
        },
      },
    }));
  };

  const updateNestedField = (group, item, field, value) => {
    setFormData((previous) => ({
      ...previous,
      sections: {
        ...previous.sections,
        [group]: {
          ...previous.sections[group],
          [item]: {
            ...(previous.sections[group][item] || {}),
            [field]: value,
          },
        },
      },
    }));
  };

  const getSurveyPayload = () => ({
    sections: formData.sections,
    totalMonthlyCost: totalCost,
  });

  // Create a draft before requesting a Cloudinary upload signature.
  const ensureDraftId = async () => {
    if (surveyId) return surveyId;

    const response = await createSurvey(getSurveyPayload());
    const newId = response?.survey?.surveyId;

    if (!newId) {
      throw new Error("Draft created but Survey ID was not returned.");
    }

    setSurveyId(newId);
    return newId;
  };

  const saveDraft = async () => {
    setSaving(true);
    setError("");
    setMessage("");

    try {
      let response;

      if (surveyId) {
        response = await updateSurvey(surveyId, getSurveyPayload());
      } else {
        response = await createSurvey(getSurveyPayload());

        const newId = response?.survey?.surveyId;

        if (!newId) {
          throw new Error("Draft created but Survey ID was not returned.");
        }

        setSurveyId(newId);
      }

      setMessage("Survey draft saved successfully.");
    } catch (err) {
      setError(err.message || "Unable to save survey draft.");
    } finally {
      setSaving(false);
    }
  };

  const validateSurvey = () => {
    const sections = formData.sections;

    const requiredGeneralFields = surveySections[0].fields;

    for (const field of requiredGeneralFields) {
      if (!String(sections.generalInformation[field] || "").trim()) {
        return `Please complete General Information: ${field}`;
      }
    }

    for (const item of surveySections[1].items) {
      if (!sections.infrastructureAssessment[item]?.rating) {
        return `Please select an infrastructure rating for ${item}.`;
      }
    }

    for (const item of surveySections[2].items) {
      const row = sections.humanResourceAssessment[item] || {};

      if (
        row.existingStrength === "" ||
        row.existingStrength === undefined ||
        row.requiredStrength === "" ||
        row.requiredStrength === undefined ||
        Number(row.existingStrength) < 0 ||
        Number(row.requiredStrength) < 0
      ) {
        return `Please enter valid staff strength for ${item}.`;
      }
    }

    if (!sections.bypassInspection.answer) {
      return "Please answer the Toll Bypass Route Inspection question.";
    }

    if (sections.bypassInspection.answer === "Yes") {
      if (!sections.bypassInspection.routeDetails.trim()) {
        return "Please enter unauthorized route details.";
      }

      if (!sections.bypassInspection.remarks.trim()) {
        return "Please enter remarks / observations.";
      }

      if (!sections.bypassInspection.photos?.length) {
        return "Please upload at least one unauthorized cut photograph.";
      }
    }

    for (const item of surveySections[3].items) {
      if (!sections.riskAssessment[item]?.rating) {
        return `Please select a risk rating for ${item}.`;
      }
    }

    if (!sections.bypassInspection.answer) {
      return "Please answer the Toll Bypass Route Inspection question.";
    }

    if (
      sections.bypassInspection.answer === "Yes" &&
      !sections.bypassInspection.routeDetails.trim()
    ) {
      return "Please enter the unauthorized route details.";
    }

    if (!sections.recommendation.selection) {
      return "Please select a recommendation.";
    }

    if (
      sections.recommendation.selection === "Recommended with Conditions" &&
      !sections.recommendation.conditions.trim()
    ) {
      return "Please enter the recommendation conditions.";
    }

    if (!sections.verifiedBy.nameDesignation.trim()) {
      return "Please enter Name & Designation in Section 10.";
    }

    if (!sections.verifiedBy.signature.trim()) {
      return "Please enter the signature name in Section 10.";
    }

    return "";
  };

  const handleSubmit = async () => {
    const validationError = validateSurvey();

    if (validationError) {
      setError(validationError);
      return;
    }

    const confirmed = window.confirm(
      "Are you sure you want to submit this survey for Operation Head review? You will not be able to edit it as a draft after submission.",
    );

    if (!confirmed) return;

    setSubmitting(true);
    setError("");
    setMessage("");

    try {
      let id = surveyId;

      if (!id) {
        const response = await createSurvey(getSurveyPayload());
        id = response?.survey?.surveyId;

        if (!id) {
          throw new Error("Unable to obtain Survey ID.");
        }

        setSurveyId(id);
      } else {
        await updateSurvey(id, getSurveyPayload());
      }

      await submitSurvey(id);

      setMessage(`Survey ${id} submitted successfully.`);

      setTimeout(() => {
        navigate("/dashboard/my-surveys");
      }, 1500);
    } catch (err) {
      setError(err.message || "Unable to submit survey.");
    } finally {
      setSubmitting(false);
    }
  };

  const renderGeneralInformation = () => (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
      {currentSection.fields.map((field) => (
        <div key={field}>
          <label className={labelClass}>{field} *</label>

          {field === "Project Type (Multi/Single Plaza)" ? (
            <select
              className={inputClass}
              value={formData.sections.generalInformation[field] || ""}
              onChange={(e) => updateSection(field, e.target.value)}
            >
              <option value="">Select project type</option>
              <option value="Multi Plaza">Multi Plaza</option>
              <option value="Single Plaza">Single Plaza</option>
            </select>
          ) : (
            <input
              className={inputClass}
              value={formData.sections.generalInformation[field] || ""}
              onChange={(e) => updateSection(field, e.target.value)}
              placeholder={`Enter ${field}`}
            />
          )}
        </div>
      ))}
    </div>
  );

  const renderInfrastructure = () => (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[650px] text-sm">
        <thead className="bg-gray-100">
          <tr>
            {currentSection.columns.map((column) => (
              <th key={column} className="p-3 text-left font-semibold">
                {column}
              </th>
            ))}
          </tr>
        </thead>

        <tbody>
          {currentSection.items.map((item) => (
            <tr key={item} className="border-b">
              <td className="p-3 font-medium">{item}</td>

              {["Good", "Fair", "Poor"].map((rating) => (
                <td key={rating} className="p-3 text-center">
                  <input
                    type="radio"
                    name={`infrastructure-${item}`}
                    checked={
                      formData.sections.infrastructureAssessment[item]
                        ?.rating === rating
                    }
                    onChange={() =>
                      updateNestedField(
                        "infrastructureAssessment",
                        item,
                        "rating",
                        rating,
                      )
                    }
                    className="h-4 w-4 accent-[#195480]"
                  />
                </td>
              ))}

              <td className="p-2">
                <input
                  className={inputClass}
                  value={
                    formData.sections.infrastructureAssessment[item]?.remarks ||
                    ""
                  }
                  onChange={(e) =>
                    updateNestedField(
                      "infrastructureAssessment",
                      item,
                      "remarks",
                      e.target.value,
                    )
                  }
                  placeholder="Remarks"
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  const renderHumanResources = () => (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[700px] text-sm">
        <thead className="bg-gray-100">
          <tr>
            {currentSection.columns.map((column) => (
              <th key={column} className="p-3 text-left font-semibold">
                {column}
              </th>
            ))}
          </tr>
        </thead>

        <tbody>
          {currentSection.items.map((item) => {
            const row = formData.sections.humanResourceAssessment[item] || {};

            const existing = Number(row.existingStrength) || 0;
            const required = Number(row.requiredStrength) || 0;
            const total = existing + required;

            return (
              <tr key={item} className="border-b">
                <td className="p-3 font-medium">{item}</td>

                <td className="p-2">
                  <div className="rounded-lg bg-blue-50 border border-blue-100 px-3 py-2.5 font-bold text-[#195480] text-center">
                    {total}
                  </div>
                </td>

                <td className="p-2">
                  <input
                    type="number"
                    min="0"
                    className={inputClass}
                    value={row.existingStrength ?? ""}
                    onChange={(e) =>
                      updateNestedField(
                        "humanResourceAssessment",
                        item,
                        "existingStrength",
                        e.target.value,
                      )
                    }
                    placeholder="0"
                  />
                </td>

                <td className="p-2">
                  <input
                    type="number"
                    min="0"
                    className={inputClass}
                    value={row.requiredStrength ?? ""}
                    onChange={(e) =>
                      updateNestedField(
                        "humanResourceAssessment",
                        item,
                        "requiredStrength",
                        e.target.value,
                      )
                    }
                    placeholder="0"
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <p className="text-xs text-gray-500 mt-3">
        Total Strength = Existing Strength + Required Strength
      </p>
    </div>
  );

  const renderRiskAssessment = () => (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[600px] text-sm">
        <thead className="bg-gray-100">
          <tr>
            {currentSection.columns.map((column) => (
              <th key={column} className="p-3 text-left">
                {column}
              </th>
            ))}
          </tr>
        </thead>

        <tbody>
          {currentSection.items.map((item) => (
            <tr key={item} className="border-b">
              <td className="p-3 font-medium">{item}</td>

              {["Low", "Medium", "High"].map((rating) => (
                <td key={rating} className="p-3 text-center">
                  <input
                    type="radio"
                    name={`risk-${item}`}
                    checked={
                      formData.sections.riskAssessment[item]?.rating === rating
                    }
                    onChange={() =>
                      updateNestedField(
                        "riskAssessment",
                        item,
                        "rating",
                        rating,
                      )
                    }
                    className="h-4 w-4 accent-[#195480]"
                  />
                </td>
              ))}

              <td className="p-2">
                <input
                  className={inputClass}
                  value={formData.sections.riskAssessment[item]?.remarks || ""}
                  onChange={(e) =>
                    updateNestedField(
                      "riskAssessment",
                      item,
                      "remarks",
                      e.target.value,
                    )
                  }
                  placeholder="Remarks"
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  const uploadSelectedPhotos = async (
    selectedFiles,
    section,
    category = null,
  ) => {
    const files = Array.from(selectedFiles || []);
    if (!files.length) return;

    const validFiles = files.filter(
      (file) => file.type.startsWith("image/") && file.size <= 10 * 1024 * 1024,
    );

    if (validFiles.length !== files.length) {
      setError("Only image files up to 10 MB each are allowed.");
    } else {
      setError("");
    }

    if (!validFiles.length) return;

    setUploadingPhotos(true);
    setError("");
    setMessage("");

    try {
      // Ensure a Firestore draft exists before the backend signs the upload.
      const id = await ensureDraftId();
      const uploadedMetadata = [];

      for (const file of validFiles) {
        const metadata = await uploadSurveyImage(file, id, section);
        uploadedMetadata.push({
          ...metadata,
          id: crypto.randomUUID(),
        });
      }

      const nextSections = {
        ...formData.sections,
        bypassInspection: {
          ...formData.sections.bypassInspection,
          photos: [
            ...(formData.sections.bypassInspection.photos || []),
            ...(section === "bypassInspection" ? uploadedMetadata : []),
          ],
        },
        photographicEvidence: {
          ...formData.sections.photographicEvidence,
        },
      };

      if (section === "photographicEvidence" && category) {
        nextSections.photographicEvidence[category] = [
          ...(nextSections.photographicEvidence[category] || []),
          ...uploadedMetadata,
        ];
      }

      // Update React state and persist Cloudinary URLs in Firestore.
      setFormData((previous) => ({
        ...previous,
        sections: nextSections,
      }));

      await updateSurvey(id, {
        sections: nextSections,
        totalMonthlyCost: calculateMonthlyCost(nextSections.operatingCost),
      });

      const previewItems = uploadedMetadata.map((photo) => ({
        ...photo,
        file: null,
        preview: photo.url,
      }));

      if (section === "bypassInspection") {
        setUnauthorizedCutFiles((previous) => [...previous, ...previewItems]);
      } else if (section === "photographicEvidence" && category) {
        setSection6Photos((previous) => ({
          ...previous,
          [category]: [...previous[category], ...previewItems],
        }));
      }

      setMessage(
        `${uploadedMetadata.length} photo(s) uploaded and saved successfully.`,
      );
    } catch (err) {
      setError(err.message || "Unable to upload and save photos.");
    } finally {
      setUploadingPhotos(false);
    }
  };

  const renderBypassInspection = () => {
    const bypass = formData.sections.bypassInspection;

    const handlePhotoUpload = async (e) => {
      const files = Array.from(e.target.files || []);
      e.target.value = "";
      await uploadSelectedPhotos(files, "bypassInspection");
    };

    const removePhoto = async (id) => {
      setUnauthorizedCutFiles((previous) =>
        previous.filter((photo) => photo.id !== id),
      );

      const nextSections = {
        ...formData.sections,
        bypassInspection: {
          ...formData.sections.bypassInspection,
          photos: (formData.sections.bypassInspection.photos || []).filter(
            (photo) => photo.id !== id,
          ),
        },
      };

      setFormData((previous) => ({ ...previous, sections: nextSections }));

      if (surveyId) {
        try {
          await updateSurvey(surveyId, {
            sections: nextSections,
            totalMonthlyCost: totalCost,
          });
        } catch (err) {
          setError(err.message || "Photo removal could not be saved.");
        }
      }
    };

    const handleAnswerChange = (answer) => {
      updateSection("answer", answer);

      if (answer === "No") {
        updateSection("routeDetails", "");
        updateSection("remarks", "");
        updateSection("photos", []);
        setUnauthorizedCutFiles([]);

        setFormData((previous) => ({
          ...previous,
          sections: {
            ...previous.sections,
            bypassInspection: {
              ...previous.sections.bypassInspection,
              answer: "No",
              routeDetails: "",
              remarks: "",
              photos: [],
            },
          },
        }));
      }
    };

    return (
      <div className="space-y-5">
        <p className="font-medium text-gray-800 leading-7">
          {currentSection.question}
        </p>

        <div className="flex gap-8">
          {currentSection.options.map((option) => (
            <label
              key={option}
              className="flex items-center gap-2 cursor-pointer"
            >
              <input
                type="radio"
                name="bypass-answer"
                checked={bypass.answer === option}
                onChange={() => handleAnswerChange(option)}
                className="h-4 w-4 accent-[#195480]"
              />
              {option}
            </label>
          ))}
        </div>

        {bypass.answer === "Yes" && (
          <div className="space-y-5 border border-orange-200 rounded-xl p-4">
            <div>
              <label className={labelClass}>Route Details *</label>
              <textarea
                rows="3"
                className={inputClass}
                value={bypass.routeDetails}
                onChange={(e) => updateSection("routeDetails", e.target.value)}
                placeholder="Describe the unauthorized cut or alternate route"
              />
            </div>

            <div>
              <label className={labelClass}>Remarks / Observations *</label>
              <textarea
                rows="3"
                className={inputClass}
                value={bypass.remarks}
                onChange={(e) => updateSection("remarks", e.target.value)}
                placeholder="Enter remarks or observations"
              />
            </div>

            {/* Unauthorized Cut Photo Upload */}
            <div>
              <label className={labelClass}>
                Unauthorized Cut Photograph *
              </label>

              <label className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-gray-300 rounded-xl p-6 cursor-pointer hover:border-[#195480] bg-gray-50">
                <span className="text-3xl">📷</span>

                <span className="font-semibold text-[#195480]">
                  Click to Upload Photos
                </span>

                <span className="text-xs text-gray-500">
                  Multiple images allowed · Maximum 10 MB per image
                </span>

                <input
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={uploadingPhotos}
                  capture="environment"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
              </label>

              {unauthorizedCutFiles.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mt-4">
                  {unauthorizedCutFiles.map((photo) => (
                    <div
                      key={photo.id}
                      className="border rounded-lg overflow-hidden"
                    >
                      <img
                        src={photo.preview}
                        alt="Unauthorized cut"
                        className="w-full h-36 object-cover"
                      />

                      <button
                        type="button"
                        disabled={uploadingPhotos}
                        onClick={() => removePhoto(photo.id)}
                        className="w-full py-2 text-sm text-red-600 font-semibold"
                      >
                        Remove Photo
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderPhotographicEvidence = () => {
    const handlePhotoUpload = async (e, category) => {
      const files = Array.from(e.target.files || []);
      e.target.value = "";
      await uploadSelectedPhotos(files, "photographicEvidence", category);
    };

    const removePhoto = async (category, id) => {
      setSection6Photos((previous) => ({
        ...previous,
        [category]: previous[category].filter((photo) => photo.id !== id),
      }));

      const nextSections = {
        ...formData.sections,
        photographicEvidence: {
          ...formData.sections.photographicEvidence,
          [category]: (
            formData.sections.photographicEvidence[category] || []
          ).filter((photo) => photo.id !== id),
        },
      };

      setFormData((previous) => ({ ...previous, sections: nextSections }));

      if (surveyId) {
        try {
          await updateSurvey(surveyId, {
            sections: nextSections,
            totalMonthlyCost: totalCost,
          });
        } catch (err) {
          setError(err.message || "Photo removal could not be saved.");
        }
      }
    };

    return (
      <div className="space-y-5">
        {PHOTO_CATEGORIES.map((category) => (
          <div
            key={category}
            className="rounded-xl border border-gray-200 p-4 sm:p-5"
          >
            <h3 className="font-semibold text-gray-800 mb-4">{category}</h3>

            <label className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-gray-300 rounded-xl p-6 cursor-pointer hover:border-[#195480] bg-gray-50">
              <span className="text-3xl">📷</span>

              <span className="font-semibold text-[#195480]">
                Click to Upload Photos
              </span>

              <span className="text-xs text-gray-500">
                Multiple images allowed · Maximum 10 MB per image
              </span>

              <input
                type="file"
                accept="image/*"
                multiple
                disabled={uploadingPhotos}
                capture="environment"
                onChange={(e) => handlePhotoUpload(e, category)}
                className="hidden"
              />
            </label>

            {section6Photos[category].length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mt-4">
                {section6Photos[category].map((photo) => (
                  <div
                    key={photo.id}
                    className="border rounded-lg overflow-hidden bg-white"
                  >
                    <img
                      src={photo.preview}
                      alt={category}
                      className="w-full h-36 object-cover"
                    />

                    <button
                      type="button"
                      disabled={uploadingPhotos}
                      onClick={() => removePhoto(category, photo.id)}
                      className="w-full py-2 text-sm font-semibold text-red-600 hover:bg-red-50"
                    >
                      Remove Photo
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}

        <p className="text-xs text-gray-500">
          Section 6 contains only Front View, Rear View and Washrooms
          photographs. Unauthorized Cut photographs are collected in Section 5.
          Video uploads are not supported.
        </p>
      </div>
    );
  };

  const renderOperatingCost = () => (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[450px] text-sm">
          <thead className="bg-gray-100">
            <tr>
              {currentSection.columns.map((column) => (
                <th key={column} className="p-3 text-left">
                  {column}
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {currentSection.items.map((item) => (
              <tr key={item} className="border-b">
                <td className="p-3 font-medium">{item}</td>
                <td className="p-2">
                  <input
                    type="number"
                    min="0"
                    className={inputClass}
                    value={formData.sections.operatingCost[item] || ""}
                    onChange={(e) => updateSection(item, e.target.value)}
                    placeholder="0"
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-5 rounded-xl bg-blue-50 border border-blue-100 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <span className="font-semibold text-[#195480]">
          Total Estimated Monthly Cost
        </span>
        <span className="text-xl font-bold text-[#195480]">
          {currency(totalCost)}
        </span>
      </div>
    </div>
  );

  const renderObservations = () => (
    <div>
      <p className="text-sm text-gray-500 mb-3">{currentSection.description}</p>

      <textarea
        rows="8"
        className={inputClass}
        value={formData.sections.majorObservations}
        onChange={(e) =>
          setFormData((previous) => ({
            ...previous,
            sections: {
              ...previous.sections,
              majorObservations: e.target.value,
            },
          }))
        }
        placeholder="Enter major observations and deficiencies..."
      />
    </div>
  );

  const renderRecommendation = () => (
    <div className="space-y-4">
      {currentSection.options.map((option) => (
        <label
          key={option}
          className="flex items-center gap-3 p-4 rounded-lg border border-gray-200 hover:border-[#195480] cursor-pointer"
        >
          <input
            type="radio"
            name="recommendation"
            checked={formData.sections.recommendation.selection === option}
            onChange={() => updateSection("selection", option)}
            className="h-4 w-4 accent-[#195480]"
          />
          <span className="text-sm font-medium">{option}</span>
        </label>
      ))}

      {formData.sections.recommendation.selection ===
        "Recommended with Conditions" && (
        <div>
          <label className={labelClass}>Conditions and Explanations *</label>
          <textarea
            rows="4"
            className={inputClass}
            value={formData.sections.recommendation.conditions}
            onChange={(e) => updateSection("conditions", e.target.value)}
            placeholder="Enter conditions and explanations"
          />
        </div>
      )}
    </div>
  );

  const renderVerifiedBy = () => (
    <div className="space-y-5 max-w-xl">
      <div>
        <label className={labelClass}>Name & Designation *</label>
        <input
          className={inputClass}
          value={formData.sections.verifiedBy.nameDesignation}
          onChange={(e) => updateSection("nameDesignation", e.target.value)}
          placeholder="Enter name and designation"
        />
      </div>

      <div>
        <label className={labelClass}>Signature *</label>
        <input
          className={inputClass}
          value={formData.sections.verifiedBy.signature}
          onChange={(e) => updateSection("signature", e.target.value)}
          placeholder="Enter signature name"
        />
        <p className="text-xs text-gray-500 mt-2">
          Digital signature pad will be integrated separately.
        </p>
      </div>
    </div>
  );

  const renderSection = () => {
    switch (currentStep) {
      case 0:
        return renderGeneralInformation();
      case 1:
        return renderInfrastructure();
      case 2:
        return renderHumanResources();
      case 3:
        return renderRiskAssessment();
      case 4:
        return renderBypassInspection();
      case 5:
        return renderPhotographicEvidence();
      case 6:
        return renderOperatingCost();
      case 7:
        return renderObservations();
      case 8:
        return renderRecommendation();
      case 9:
        return renderVerifiedBy();
      default:
        return null;
    }
  };

  const progress = ((currentStep + 1) / surveySections.length) * 100;

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {loadingDraft && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
          Checking for your saved draft...
        </div>
      )}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-[#195480] mb-2">
            <ClipboardList size={22} />
            <span className="text-sm font-semibold">
              NextGen PrimeWay Solutions LLP
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold text-[#263238]">
            Pre-Bid Toll Plaza Physical Survey
          </h1>

          <p className="text-sm text-gray-500 mt-1">
            Complete all 10 sections before final submission.
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate("/dashboard")}
          className="text-sm text-gray-600 hover:text-[#195480]"
        >
          <span className="inline-flex items-center gap-2">
            <ArrowLeft size={16} /> Back to Dashboard
          </span>
        </button>
      </div>

      {surveyId && (
        <div className="text-sm text-gray-500">
          Survey ID: <strong className="text-[#195480]">{surveyId}</strong>
        </div>
      )}

      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <div className="flex justify-between text-sm mb-2">
          <span className="font-semibold text-gray-700">
            Section {currentStep + 1} of 10
          </span>
          <span className="text-[#195480] font-semibold">
            {Math.round(progress)}% Complete
          </span>
        </div>

        <div className="w-full bg-gray-100 h-2.5 rounded-full overflow-hidden">
          <div
            className="h-full bg-[#195480] rounded-full transition-all"
            style={{ width: `${progress}%` }}
          />
        </div>

        <div className="grid grid-cols-5 sm:grid-cols-10 gap-2 mt-5">
          {surveySections.map((section, index) => (
            <button
              key={section.id}
              type="button"
              onClick={() => {
                setCurrentStep(index);
                setError("");
                setMessage("");
              }}
              className={`rounded-lg py-2 text-xs font-semibold ${
                currentStep === index
                  ? "bg-[#195480] text-white"
                  : index < currentStep
                    ? "bg-green-50 text-[#578A48]"
                    : "bg-gray-100 text-gray-500"
              }`}
            >
              {section.id}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="p-5 sm:p-7 border-b border-gray-100">
          <p className="text-xs font-bold text-[#578A48] mb-2">
            SECTION {currentSection.id}
          </p>
          <h2 className="text-lg sm:text-xl font-bold text-[#263238]">
            {currentSection.title}
          </h2>
        </div>

        <div className="p-5 sm:p-7">{renderSection()}</div>

        <div className="p-5 sm:px-7 bg-gray-50 border-t border-gray-100 flex flex-col sm:flex-row justify-between gap-3">
          <button
            type="button"
            disabled={currentStep === 0}
            onClick={() => {
              setCurrentStep((step) => step - 1);
              setError("");
              setMessage("");
            }}
            className="px-5 py-2.5 rounded-lg border border-gray-300 text-gray-700 font-semibold text-sm disabled:opacity-40"
          >
            <span className="inline-flex items-center gap-2">
              <ArrowLeft size={16} /> Previous
            </span>
          </button>

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={saveDraft}
              disabled={saving || submitting || uploadingPhotos || loadingDraft}
              className="px-5 py-2.5 rounded-lg border border-[#195480] text-[#195480] font-semibold text-sm disabled:opacity-50"
            >
              <span className="inline-flex items-center gap-2">
                <Save size={16} />
                {saving ? "Saving..." : "Save Draft"}
              </span>
            </button>

            {currentStep < surveySections.length - 1 ? (
              <button
                type="button"
                onClick={() => {
                  setCurrentStep((step) => step + 1);
                  setError("");
                  setMessage("");
                }}
                className="px-5 py-2.5 rounded-lg bg-[#195480] text-white font-semibold text-sm"
              >
                <span className="inline-flex items-center gap-2">
                  Next <ArrowRight size={16} />
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSubmit}
                disabled={
                  submitting || saving || uploadingPhotos || loadingDraft
                }
                className="px-5 py-2.5 rounded-lg bg-[#578A48] text-white font-semibold text-sm disabled:opacity-50"
              >
                <span className="inline-flex items-center gap-2">
                  <Send size={16} />
                  {submitting ? "Submitting..." : "Submit Survey"}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>

      {uploadingPhotos && (
        <div className="rounded-lg bg-blue-50 border border-blue-200 text-[#195480] p-4 text-sm">
          Uploading photos to Cloudinary and saving them to your survey. Please
          wait...
        </div>
      )}

      {error && (
        <div className="rounded-lg bg-red-50 border border-red-200 text-red-700 p-4 text-sm">
          {error}
        </div>
      )}

      {message && (
        <div className="rounded-lg bg-green-50 border border-green-200 text-green-700 p-4 text-sm flex items-center gap-2">
          <CheckCircle2 size={18} />
          {message}
        </div>
      )}
    </div>
  );
}
