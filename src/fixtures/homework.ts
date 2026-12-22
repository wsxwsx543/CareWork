import type { Homework, PatientLogEntry } from "@/types";

// Per-patient timelines that exercise all iteration types.
// Convention: ids are stable so connectors can reference them.
// Each patient has exactly one homework with status "active".

/** Build a daily yes/no log starting at `startIso` for `n` days. The
 *  `missed` array lists which 0-indexed days the patient skipped. */
function dailyCheck(
  startIso: string,
  n: number,
  missed: number[] = [],
  notes: Record<number, string> = {},
): PatientLogEntry[] {
  const out: PatientLogEntry[] = [];
  const start = new Date(`${startIso}T00:00:00`);
  for (let i = 0; i < n; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const at = d.toISOString().slice(0, 10);
    out.push({
      at,
      kind: "check",
      done: !missed.includes(i),
      note: notes[i],
    });
  }
  return out;
}

/** Build a weekly numeric scale log. Each week step is 7 days. */
function weeklyScale(
  startIso: string,
  values: number[],
  max = 2,
  notes: Record<number, string> = {},
): PatientLogEntry[] {
  const out: PatientLogEntry[] = [];
  const start = new Date(`${startIso}T00:00:00`);
  for (let i = 0; i < values.length; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i * 7);
    const at = d.toISOString().slice(0, 10);
    out.push({ at, kind: "scale", value: values[i], max, note: notes[i] });
  }
  return out;
}

export const seedHomework: Homework[] = [
  // -------- ANIKA — Parkinson's --------
  {
    id: "hw_anika_v1",
    patientId: "p_anika",
    title: "Winter activity baseline",
    summary:
      "Establish 150 min/week of aerobic activity and a daily shoulder ROM routine. Track minutes in a journal.",
    status: "completed",
    version: 1,
    iterationType: "initial",
    issuedBy: "Dr. Chen",
    clinicianNote:
      "Set a baseline for activity tolerance before introducing balance training or titrating medications.",
    sectionNotes: {
      exercise: "Aerobic + ROM, no balance work yet.",
      self_report: "Just minutes per day — no symptom rating yet.",
    },
    createdAt: "2025-09-15",
    dueAt: "2025-11-15",
    reviewedAt: "2025-11-15",
    tasks: [
      {
        id: "t1",
        title: "Walk 30 min, 5 days/week",
        category: "exercise",
        status: "done",
        outcome: "4-5 days/week, avg 28 min",
        log: dailyCheck("2025-11-02", 14, [1, 6, 8, 13]),
      },
      {
        id: "t2",
        title: "Shoulder ROM routine daily",
        category: "exercise",
        status: "done",
        outcome: "Most days, occasional shoulder stiffness mornings",
        log: dailyCheck("2025-11-02", 14, [4, 9]),
      },
      {
        id: "t3",
        title: "Track minutes in journal",
        category: "self_report",
        status: "done",
        outcome: "Journal complete, brought to visit",
        log: dailyCheck("2025-11-02", 14, [3, 10]),
      },
    ],
    comments: [
      {
        id: "c1",
        author: "clinician",
        text: "Great consistency. Ready to layer on symptom tracking.",
        at: "2025-11-15",
      },
    ],
    links: [],
  },
  {
    id: "hw_anika_v2",
    patientId: "p_anika",
    title: "Symptom check-in (stable)",
    summary:
      "Self-rate tremor, stiffness, and falls weekly. Continue activity baseline from v1.",
    status: "completed",
    version: 2,
    iterationType: "refine",
    parentId: "hw_anika_v1",
    iterationNote: "Layered self-report on top of stable activity baseline.",
    issuedBy: "Dr. Chen",
    clinicianNote: "Build a habit of weekly subjective ratings before any titration.",
    sectionNotes: {
      self_report: "Use a simple 0/1/2 (none/mild/mod) for tremor and stiffness.",
    },
    createdAt: "2025-11-18",
    dueAt: "2026-01-15",
    reviewedAt: "2026-01-15",
    tasks: [
      {
        id: "t1",
        title: "Self-rate tremor weekly",
        category: "self_report",
        status: "done",
        outcome: "Mild on right hand, stable",
        log: weeklyScale("2025-11-22", [1, 1, 1, 1, 1, 1, 2, 1], 2),
      },
      {
        id: "t2",
        title: "Self-rate stiffness weekly",
        category: "self_report",
        status: "done",
        outcome: "Moderate AM, mild PM",
        log: weeklyScale("2025-11-22", [2, 2, 2, 1, 2, 2, 2, 2], 2),
      },
      {
        id: "t3",
        title: "Falls in last 30 days?",
        category: "self_report",
        status: "done",
        outcome: "Zero falls",
        log: weeklyScale("2025-11-22", [0, 0, 0, 0, 0, 0, 0, 0], 2),
      },
      {
        id: "t4",
        title: "Continue 30 min walk x5/week",
        category: "exercise",
        status: "done",
        log: dailyCheck("2026-01-01", 14, [2, 6, 9, 13]),
      },
    ],
    comments: [],
    links: [],
  },
  {
    id: "hw_anika_v3",
    patientId: "p_anika",
    title: "Sleep-focused experiment",
    summary:
      "Two-week trial of strict sleep hygiene + low-dose melatonin to address fragmented sleep.",
    status: "completed",
    version: 3,
    iterationType: "pivot",
    parentId: "hw_anika_v2",
    iterationNote:
      "Pivoted away from symptom check-in to isolate whether sleep was driving morning stiffness.",
    issuedBy: "Dr. Chen",
    clinicianNote:
      "If sleep stabilizes, AM stiffness should improve without medication changes.",
    sectionNotes: {
      lifestyle: "Strict 11 PM lights-out window. No screens 30 min prior.",
      medication: "Melatonin 3 mg QHS PRN — trial only.",
      self_report: "Sleep diary nightly: bedtime, wake time, awakenings.",
    },
    createdAt: "2026-01-18",
    dueAt: "2026-02-26",
    reviewedAt: "2026-02-26",
    tasks: [
      {
        id: "t1",
        title: "Sleep window 11 PM – 7 AM",
        category: "lifestyle",
        status: "done",
        outcome: "Hard on weekends",
        log: dailyCheck(
          "2026-02-12",
          14,
          [5, 6, 12, 13],
          { 5: "Saturday — out late", 12: "stayed up reading" },
        ),
      },
      {
        id: "t2",
        title: "Melatonin 3 mg QHS PRN",
        category: "medication",
        status: "done",
        outcome: "No noticeable change in sleep",
        log: dailyCheck("2026-02-12", 14, [3, 4, 9, 10, 11]),
      },
      {
        id: "t3",
        title: "Sleep diary nightly",
        category: "self_report",
        status: "done",
        outcome: "Avg 6.2 hrs, 2+ awakenings",
        log: [
          { at: "2026-02-13", kind: "value", label: "hours", value: 6.4, display: "6.4 hr", note: "2 awakenings" },
          { at: "2026-02-14", kind: "value", label: "hours", value: 5.8, display: "5.8 hr", note: "3 awakenings" },
          { at: "2026-02-17", kind: "value", label: "hours", value: 6.2, display: "6.2 hr" },
          { at: "2026-02-20", kind: "value", label: "hours", value: 6.5, display: "6.5 hr", note: "felt rested" },
          { at: "2026-02-23", kind: "value", label: "hours", value: 5.9, display: "5.9 hr", note: "early wake" },
          { at: "2026-02-25", kind: "value", label: "hours", value: 6.1, display: "6.1 hr" },
        ],
      },
    ],
    comments: [
      {
        id: "c1",
        author: "clinician",
        text: "Sleep experiment was inconclusive; AM stiffness unchanged.",
        at: "2026-02-26",
      },
    ],
    links: [],
  },
  {
    id: "hw_anika_v4",
    patientId: "p_anika",
    title: "Symptom check-in (stable) — reused",
    summary:
      "Revert to the working stable cadence: weekly self-ratings + baseline activity, while we plan titration.",
    status: "completed",
    version: 4,
    iterationType: "revert",
    parentId: "hw_anika_v3",
    revertedFromId: "hw_anika_v2",
    iterationNote:
      "Pivot did not help; reverted to v2 to maintain stability and gather more weeks of data.",
    issuedBy: "Dr. Chen",
    sectionNotes: { self_report: "Continue 0/1/2 weekly ratings." },
    createdAt: "2026-03-01",
    dueAt: "2026-03-15",
    reviewedAt: "2026-03-15",
    tasks: [
      {
        id: "t1",
        title: "Self-rate tremor weekly",
        category: "self_report",
        status: "done",
        outcome: "Mild, slight uptick last 2 weeks",
        log: weeklyScale("2026-03-01", [1, 1, 2], 2),
      },
      {
        id: "t2",
        title: "Self-rate stiffness weekly",
        category: "self_report",
        status: "done",
        outcome: "Persistent moderate AM",
        log: weeklyScale("2026-03-01", [2, 2, 2], 2),
      },
      {
        id: "t3",
        title: "Falls in last 30 days?",
        category: "self_report",
        status: "done",
        outcome: "Zero falls",
        log: weeklyScale("2026-03-01", [0, 0, 0], 2),
      },
      {
        id: "t4",
        title: "Continue 30 min walk x5/week",
        category: "exercise",
        status: "done",
        log: dailyCheck("2026-03-01", 14, [2, 6, 9]),
      },
    ],
    comments: [],
    links: [],
  },
  {
    id: "hw_anika_v5",
    patientId: "p_anika",
    title: "Levodopa titration & balance work",
    summary:
      "Add a 4 PM levodopa dose for two weeks, introduce tai chi twice weekly, continue weekly ratings, and recheck vitamin D.",
    status: "active",
    version: 5,
    iterationType: "refine",
    parentId: "hw_anika_v4",
    iterationNote:
      "Symptoms are creeping up at end-of-dose. Add 4 PM dose and start balance training.",
    issuedBy: "Dr. Chen",
    clinicianNote:
      "Partial motor response at TID. Goal: smoother off-periods and lower fall risk before next visit.",
    sectionNotes: {
      medication: "Carbidopa-Levodopa 25/100 mg — add 4 PM dose. Keep 30-min food gap.",
      exercise: "Tai chi class Tue & Sat 10 AM, community center.",
      self_report: "Continue weekly 0/1/2 ratings; flag any falls immediately.",
      lab: "Recheck vitamin D in 6 weeks.",
    },
    // Active packet that is now past its due date and the patient's next
    // visit, so it should surface as "needs evaluation" across the UI.
    createdAt: "2026-03-20",
    dueAt: "2026-05-15",
    tasks: [
      {
        id: "t1",
        title: "Add 4 PM dose of carbidopa-levodopa 25/100",
        category: "medication",
        detail: "Take with a small snack, 30-min food gap.",
        status: "in_progress",
        patientResponse: "Alarm set on phone for 4 PM. Doing it.",
        // 56 days of dose-taking, missed 8 — strong adherence.
        log: dailyCheck(
          "2026-03-20",
          56,
          [4, 11, 18, 25, 32, 39, 46, 53],
          {
            4: "out at lunch, forgot",
            11: "headache, went to bed early",
            32: "travel day",
          },
        ),
      },
      {
        id: "t2",
        title: "Tai chi class 2x/week",
        category: "exercise",
        detail: "Community center, Tue & Sat 10 AM.",
        status: "in_progress",
        patientResponse: "Made it to Tuesday class; missed Saturday.",
        // 16 sessions targeted (8 weeks * 2). Patient attended 11.
        log: [
          { at: "2026-03-24", kind: "check", done: true },
          { at: "2026-03-28", kind: "check", done: false, note: "rain, didn't go" },
          { at: "2026-03-31", kind: "check", done: true },
          { at: "2026-04-04", kind: "check", done: true },
          { at: "2026-04-07", kind: "check", done: true },
          { at: "2026-04-11", kind: "check", done: false, note: "felt tired" },
          { at: "2026-04-14", kind: "check", done: true },
          { at: "2026-04-18", kind: "check", done: true },
          { at: "2026-04-21", kind: "check", done: true },
          { at: "2026-04-25", kind: "check", done: false },
          { at: "2026-04-28", kind: "check", done: true },
          { at: "2026-05-02", kind: "check", done: true, note: "felt steady" },
          { at: "2026-05-05", kind: "check", done: true },
          { at: "2026-05-09", kind: "check", done: false, note: "missed Sat again" },
          { at: "2026-05-12", kind: "check", done: true },
        ],
      },
      {
        id: "t3",
        title: "Weekly self-rating: tremor, stiffness, falls",
        category: "self_report",
        status: "in_progress",
        patientResponse: "Tremor mild, stiffness still moderate AM.",
        // Tremor on a 0/1/2 scale, 8 weeks. Slight downward trend.
        log: weeklyScale(
          "2026-03-22",
          [2, 2, 1, 2, 1, 1, 1, 1],
          2,
          { 0: "before 4 PM dose", 7: "no falls this week" },
        ),
      },
      {
        id: "t4",
        title: "Repeat vitamin D level",
        category: "lab",
        detail: "Lab requisition in patient portal.",
        status: "pending",
      },
      {
        id: "t5",
        title: "Watch 'Falls prevention at home' explainer",
        category: "education",
        status: "pending",
      },
    ],
    comments: [
      {
        id: "c1",
        author: "patient",
        text: "Phone alarm is helping with the 4 PM dose.",
        at: "2026-04-12",
      },
    ],
    links: [
      { id: "l1", label: "Falls prevention handout", href: "#" },
      { id: "l2", label: "Tai chi class schedule", href: "#" },
    ],
  },

  // -------- MARCUS — Chronic migraine --------
  {
    id: "hw_marcus_v1",
    patientId: "p_marcus",
    title: "Acute plan & basic logging",
    summary:
      "Take rizatriptan at first aura; log frequency and severity for 4 weeks.",
    status: "completed",
    version: 1,
    iterationType: "initial",
    issuedBy: "Dr. Park",
    createdAt: "2026-02-04",
    dueAt: "2026-03-04",
    reviewedAt: "2026-03-04",
    tasks: [
      {
        id: "t1",
        title: "Rizatriptan 10 mg at first sign of aura",
        category: "medication",
        status: "done",
        outcome: "Used 6 times; ~50% relief at 2h",
        log: [
          { at: "2026-02-07", kind: "note", note: "Aura at 9 AM, took at 9:10. ~50% relief at 11." },
          { at: "2026-02-11", kind: "note", note: "Aura mid-afternoon. Worked well." },
          { at: "2026-02-15", kind: "note", note: "Caught late. Limited relief." },
          { at: "2026-02-20", kind: "note", note: "Took early. Full relief." },
          { at: "2026-02-25", kind: "note", note: "Partial relief." },
          { at: "2026-03-01", kind: "note", note: "Caught early. Mild residual." },
        ],
      },
      {
        id: "t2",
        title: "Daily headache log (0–10)",
        category: "self_report",
        status: "done",
        outcome: "Logged 22/30 days; avg 4/10",
        log: weeklyScale("2026-02-05", [4, 5, 3, 4], 10),
      },
    ],
    comments: [],
    links: [],
  },
  {
    id: "hw_marcus_v2",
    patientId: "p_marcus",
    title: "Trigger-aware migraine reset",
    summary:
      "Two-week diary covering sleep, meals, and screen time alongside headache severity to evaluate preventive regimen.",
    status: "active",
    version: 2,
    iterationType: "refine",
    parentId: "hw_marcus_v1",
    iterationNote:
      "Frequency unchanged after Botox cycle #2. Need cleaner trigger data before considering CGRP antagonist.",
    issuedBy: "Dr. Park",
    clinicianNote: "Identify whether sleep or meal-skipping is the dominant trigger.",
    sectionNotes: {
      self_report: "Daily 0–10 severity + trigger checkboxes.",
      lifestyle: "Sleep 11 PM–7 AM; three meals/day, no skipping.",
      education: "One short explainer on trigger-aware living.",
    },
    createdAt: "2026-05-01",
    dueAt: "2026-05-28",
    tasks: [
      {
        id: "t1",
        title: "Daily headache log (severity 0–10)",
        category: "self_report",
        status: "in_progress",
        patientResponse: "Days 1-10 done; avg 3/10.",
        log: [
          { at: "2026-05-01", kind: "scale", value: 4, max: 10 },
          { at: "2026-05-02", kind: "scale", value: 3, max: 10 },
          { at: "2026-05-03", kind: "scale", value: 5, max: 10, note: "Saturday — slept late" },
          { at: "2026-05-04", kind: "scale", value: 6, max: 10, note: "Skipped breakfast" },
          { at: "2026-05-05", kind: "scale", value: 3, max: 10 },
          { at: "2026-05-06", kind: "scale", value: 2, max: 10 },
          { at: "2026-05-07", kind: "scale", value: 2, max: 10 },
          { at: "2026-05-08", kind: "scale", value: 4, max: 10 },
          { at: "2026-05-09", kind: "scale", value: 3, max: 10 },
          { at: "2026-05-10", kind: "scale", value: 3, max: 10 },
          { at: "2026-05-12", kind: "scale", value: 2, max: 10 },
          { at: "2026-05-14", kind: "scale", value: 4, max: 10, note: "Late night Friday" },
          { at: "2026-05-15", kind: "scale", value: 3, max: 10 },
        ],
      },
      {
        id: "t2",
        title: "Sleep window 11 PM – 7 AM",
        category: "lifestyle",
        status: "in_progress",
        patientResponse: "Mostly holding; one late night Friday.",
        log: dailyCheck(
          "2026-05-01",
          16,
          [3, 12],
          { 3: "late dinner with friends", 12: "work deadline" },
        ),
      },
      {
        id: "t3",
        title: "Three meals/day, no skipping",
        category: "lifestyle",
        status: "in_progress",
        log: dailyCheck("2026-05-01", 16, [3, 6, 11], { 3: "skipped breakfast" }),
      },
      {
        id: "t4",
        title: "Watch 'Migraine triggers' explainer",
        category: "education",
        status: "pending",
      },
      {
        id: "t5",
        title: "Take rizatriptan at first aura; note timing",
        category: "medication",
        status: "in_progress",
        patientResponse: "Used 2x so far this period.",
        log: [
          { at: "2026-05-04", kind: "note", note: "Aura ~11 AM after skipping breakfast. Took rizatriptan at 11:10." },
          { at: "2026-05-14", kind: "note", note: "Mild aura Fri evening after late dinner. Took early; resolved by bedtime." },
        ],
      },
    ],
    comments: [],
    links: [{ id: "l1", label: "Diary app link", href: "#" }],
  },

  // -------- LINA — Focal epilepsy --------
  {
    id: "hw_lina_v1",
    patientId: "p_lina",
    title: "Baseline event diary",
    summary:
      "Track potential auras and events for 6 weeks; confirm LEV adherence.",
    status: "completed",
    version: 1,
    iterationType: "initial",
    issuedBy: "Dr. Adeyemi",
    createdAt: "2026-01-15",
    dueAt: "2026-02-26",
    reviewedAt: "2026-02-26",
    tasks: [
      {
        id: "t1",
        title: "Aura/seizure event log",
        category: "self_report",
        status: "done",
        outcome: "2 auras, 0 seizures",
        log: [
          { at: "2026-01-22", kind: "note", note: "Aura — odd smell, ~30s. No event." },
          { at: "2026-02-09", kind: "note", note: "Aura — déjà vu sensation. Resolved on its own." },
        ],
      },
      {
        id: "t2",
        title: "Take LEV 1000 mg BID",
        category: "medication",
        status: "done",
        outcome: "Adherent",
        log: dailyCheck("2026-02-12", 14),
      },
    ],
    comments: [],
    links: [],
  },
  {
    id: "hw_lina_v2",
    patientId: "p_lina",
    title: "Smartwatch alert review",
    summary:
      "Export wearable alerts and mark which were real events; calibrate thresholds.",
    status: "completed",
    version: 2,
    iterationType: "refine",
    parentId: "hw_lina_v1",
    iterationNote: "Layer wearable data on top of the diary to reduce false positives.",
    issuedBy: "Dr. Adeyemi",
    sectionNotes: { self_report: "Export weekly; tag each alert as real/false." },
    createdAt: "2026-03-01",
    dueAt: "2026-04-10",
    reviewedAt: "2026-04-10",
    tasks: [
      { id: "t1", title: "Export alert log from smartwatch", category: "self_report", status: "done" },
      {
        id: "t2",
        title: "Mark which alerts were real",
        category: "self_report",
        status: "done",
        outcome: "1 of 6 alerts was a real event",
        log: [
          { at: "2026-03-09", kind: "note", note: "Watch flagged elevated HR — false (exercising)" },
          { at: "2026-03-16", kind: "note", note: "False — slept on arm" },
          { at: "2026-03-22", kind: "note", note: "Real — confused 30s, possible aura" },
          { at: "2026-03-29", kind: "note", note: "False — anxious episode" },
          { at: "2026-04-03", kind: "note", note: "False — running" },
          { at: "2026-04-08", kind: "note", note: "False — driving stress" },
        ],
      },
    ],
    comments: [],
    links: [],
  },
  {
    id: "hw_lina_v3",
    patientId: "p_lina",
    title: "Seizure cluster follow-up",
    summary:
      "Bump LEV, watch home BP, repeat trough level, and keep the event log going.",
    status: "active",
    version: 3,
    iterationType: "refine",
    parentId: "hw_lina_v2",
    iterationNote: "Last cluster suggests breakthrough activity; titrate LEV and rule out HTN-related triggers.",
    issuedBy: "Dr. Adeyemi",
    clinicianNote: "Titrate carefully; she lives alone.",
    sectionNotes: {
      medication: "LEV up to 1250 mg BID for 14 days.",
      self_report: "Home BP twice daily; flag SBP > 150.",
      lab: "Repeat LEV trough at end of week 2.",
    },
    createdAt: "2026-05-02",
    dueAt: "2026-06-02",
    tasks: [
      {
        id: "t1",
        title: "Increase LEV to 1250 mg BID for 14 days",
        category: "medication",
        status: "in_progress",
        patientResponse: "On day 6, no issues.",
        log: dailyCheck("2026-05-02", 14, [9]),
      },
      {
        id: "t2",
        title: "Home BP twice daily; report if SBP > 150",
        category: "self_report",
        status: "in_progress",
        patientResponse: "Avg 138/86 so far.",
        log: [
          { at: "2026-05-02", kind: "value", label: "BP", display: "142/88", value: 142 },
          { at: "2026-05-03", kind: "value", label: "BP", display: "138/85", value: 138 },
          { at: "2026-05-05", kind: "value", label: "BP", display: "140/86", value: 140 },
          { at: "2026-05-07", kind: "value", label: "BP", display: "136/82", value: 136 },
          { at: "2026-05-09", kind: "value", label: "BP", display: "144/90", value: 144, note: "Post-coffee" },
          { at: "2026-05-11", kind: "value", label: "BP", display: "139/85", value: 139 },
          { at: "2026-05-13", kind: "value", label: "BP", display: "137/84", value: 137 },
          { at: "2026-05-15", kind: "value", label: "BP", display: "141/86", value: 141 },
        ],
      },
      { id: "t3", title: "Repeat LEV trough level", category: "lab", status: "pending" },
      {
        id: "t4",
        title: "Aura/seizure event log",
        category: "self_report",
        status: "in_progress",
        log: [
          { at: "2026-05-07", kind: "note", note: "Brief déjà vu, 20s, no convulsion" },
        ],
      },
    ],
    comments: [],
    links: [{ id: "l1", label: "Seizure log form", href: "#" }],
  },
];
