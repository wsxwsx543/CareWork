import type { Patient } from "@/types";

export const patients: Patient[] = [
  {
    id: "p_anika",
    name: "Anika Whitfield",
    age: 67,
    pronouns: "she/her",
    primaryCondition: "Parkinson's disease",
    conditions: [
      { name: "Parkinson's disease", diagnosedAt: "2022-03-14", severity: "moderate" },
      { name: "Insomnia", diagnosedAt: "2023-08-02", severity: "mild" },
    ],
    lastVisit: "2026-03-15",
    nextVisit: "2026-05-16",
    avatarColor: "bg-accent-violet",
    initials: "AW",
    ehrSummary:
      "67F with idiopathic Parkinson's disease (Hoehn-Yahr 2), current bradykinesia and right-hand tremor. On low-dose carbidopa-levodopa with partial response. Reports fragmented sleep and intermittent shoulder stiffness. No falls in past 90 days. Spouse provides care support.",
    recentLabs: [
      { label: "CBC", value: "WNL", at: "2026-04-15" },
      { label: "TSH", value: "1.8 mIU/L", at: "2026-04-15" },
      { label: "Vitamin D", value: "28 ng/mL", at: "2026-04-15" },
    ],
    medications: [
      { name: "Carbidopa-Levodopa", dose: "25/100 mg", schedule: "TID with meals" },
      { name: "Melatonin", dose: "3 mg", schedule: "QHS PRN" },
    ],
  },
  {
    id: "p_marcus",
    name: "Marcus Rivera",
    age: 41,
    pronouns: "he/him",
    primaryCondition: "Chronic migraine",
    conditions: [
      { name: "Chronic migraine", diagnosedAt: "2021-11-05", severity: "moderate" },
      { name: "Anxiety", diagnosedAt: "2020-02-19", severity: "mild" },
    ],
    lastVisit: "2026-04-30",
    nextVisit: "2026-05-28",
    avatarColor: "bg-brand-500",
    initials: "MR",
    ehrSummary:
      "41M with chronic migraine, ~12 headache days/month, MIDAS 18. Trialed propranolol and topiramate; tolerating low-dose preventive. Botox course #2 completed 03/2026. Triggers: poor sleep, screen time, skipped meals. Reports headache diary inconsistency.",
    recentLabs: [
      { label: "Liver panel", value: "WNL", at: "2026-04-20" },
      { label: "Ferritin", value: "92 ng/mL", at: "2026-04-20" },
    ],
    medications: [
      { name: "Propranolol", dose: "40 mg", schedule: "BID" },
      { name: "Rizatriptan", dose: "10 mg", schedule: "PRN acute" },
      { name: "OnabotulinumtoxinA", dose: "155 U", schedule: "Q12 weeks" },
    ],
  },
  {
    id: "p_lina",
    name: "Lina Okafor",
    age: 58,
    pronouns: "she/her",
    primaryCondition: "Focal epilepsy",
    conditions: [
      { name: "Focal epilepsy", diagnosedAt: "2019-07-21", severity: "moderate" },
      { name: "Hypertension", diagnosedAt: "2018-05-10", severity: "mild" },
    ],
    lastVisit: "2026-05-02",
    nextVisit: "2026-06-02",
    avatarColor: "bg-accent-mint",
    initials: "LO",
    ehrSummary:
      "58F with focal-onset epilepsy, last seizure 6 weeks ago (cluster of 2 in one day). On levetiracetam monotherapy. Lives alone; uses a smartwatch for fall/seizure alerts. BP recently 142/88 averaging at home.",
    recentLabs: [
      { label: "LEV level", value: "18 µg/mL", at: "2026-04-28" },
      { label: "BMP", value: "WNL", at: "2026-04-28" },
    ],
    medications: [
      { name: "Levetiracetam", dose: "1000 mg", schedule: "BID" },
      { name: "Amlodipine", dose: "5 mg", schedule: "Daily" },
    ],
  },
];

export const defaultPatientId = patients[0].id;
