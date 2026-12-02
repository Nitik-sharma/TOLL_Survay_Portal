
export const surveySections = [
  {
    id: 1,
    title: "GENERAL INFORMATION",
    fields: [
      "Project/Plaza Name",
      "Name of State",
      "National Highway No.",
      "NHAI RO",
      "NHAI PIU",
      "Project Type (Multi/Single Plaza)",
      "Lane Details",
      "Existing Operator",
      "System Integrator",
    ],
  },
  {
    id: 2,
    title: "TOLL PLAZA INFRASTRUCTURE ASSESSMENT",
    columns: ["Inspection Item", "Good", "Fair", "Poor", "Remarks"],
    items: [
      "Plaza Building",
      "Toll Booths",
      "Canopy",
      "High Mask Lighting",
      "DG Set",
      "Washrooms",
      "Road Condition",
    ],
  },
  {
    id: 3,
    title: "HUMAN RESOURCE ASSESSMENT",
    columns: [
  "Position",
  "Total Strength",
  "Existing Strength",
  "Required Strength",
],
    items: [
      "Project Manager",
      "Toll Manager",
      "Shift In-charge",
      "Supervisors",
      "Toll Collectors",
      "IT Engineers",
      "Housekeeping Staff",
    ],
  },
  {
    id: 4,
    title: "RISK ASSESSMENT",
    columns: ["Risk Factor", "Low", "Medium", "High", "Remarks"],
    items: [
      "Local Law & Order",
      "Political Influence",
      "Local Union",
      "Public Protest Risk",
    ],
  },
  {
    id: 5,
    title: "TOLL BYPASS ROUTE INSPECTION",
    question:
      "Is there any unauthorized cut, service road, approach road, village road, dirt track, or any other alternate route that can be used to evade toll payment?",
    options: ["Yes", "No"],
  },
  {
    id: 6,
    title: "PHOTOGRAPHIC EVIDENCE",
    categories: [
      "Front View of Toll Plaza",
      "Rear View of Toll Plaza",
      "Washrooms",
      
    ],
    imageOnly: true,
  },
  {
    id: 7,
    title: "ESTIMATED MONTHLY OPERATING COST",
    columns: ["Cost Head", "Estimated Amount (₹)"],
    items: [
      "Salaries & Wages",
      "PF & ESI",
      
      "Housekeeping Items Bill",
      "Stationery Cost",
      "Vehicle Running Cost",
      "Uniform & PPE Cost",
      "Food Mess Cost",
      "Office Expense",
      "Miscellaneous",
    ],
  },
  {
    id: 8,
    title: "MAJOR OBSERVATIONS / DEFICIENCIES",
    description:
      "Major observations, infrastructure deficiencies, operational issues and other important findings.",
  },
  {
    id: 9,
    title: "RECOMMENDATION",
    options: [
      "Strongly Recommended for Bidding",
      "Recommended with Conditions",
      "Not Recommended",
    ],
  },
  {
    id: 10,
    title: "SURVEY REPORT VERIFIED BY",
    fields: ["Name & Designation", "Signature"],
  },
];

export const costHeads = surveySections[6].items;

export const createInitialSurveyData = () => ({
  sections: {
    generalInformation: {},
    infrastructureAssessment: {},
    humanResourceAssessment: {},
    riskAssessment: {},
    bypassInspection: {
      answer: "",
      remarks: "",
      routeDetails: "",
    },
    photographicEvidence: {
      "Front View of Toll Plaza": [],
      "Rear View of Toll Plaza": [],
      Washrooms: [],
      
    },
    operatingCost: Object.fromEntries(
      costHeads.map((head) => [head, ""])
    ),
    majorObservations: "",
    recommendation: {
      selection: "",
      conditions: "",
    },
    verifiedBy: {
      nameDesignation: "",
      signature: "",
    },
  },
});

export const calculateMonthlyCost = (costs = {}) =>
  costHeads.reduce(
    (total, head) => total + (Number(costs[head]) || 0),
    0
  );
