/**
 * Questions on the referee's online form. Shared by the form itself and the
 * reference PDF, so the downloaded copy uses the same wording.
 */

export type RefereeQuestion = {
  key: string;
  label: string;
  type: "text" | "textarea" | "yesno" | "month";
};

export const EMPLOYER_QS: RefereeQuestion[] = [
  { key: "employed_from", label: "Employed from", type: "month" },
  {
    key: "employed_to",
    label: "Employed to (leave blank if current)",
    type: "month",
  },
  { key: "job_title", label: "The candidate's job title", type: "text" },
  { key: "reason_for_leaving", label: "Reason for leaving", type: "textarea" },
  {
    key: "conduct",
    label: "Please comment on their reliability, attendance and conduct",
    type: "textarea",
  },
  {
    key: "disciplinary",
    label: "Are you aware of any current disciplinary action or warnings?",
    type: "yesno",
  },
  {
    key: "safeguarding",
    label:
      "Are you aware of any safeguarding concerns about this person working with children or adults at risk?",
    type: "yesno",
  },
  { key: "reemploy", label: "Would you re-employ them?", type: "yesno" },
];

export const PERSONAL_QS: RefereeQuestion[] = [
  {
    key: "known_for",
    label: "How long have you known the candidate?",
    type: "text",
  },
  {
    key: "capacity",
    label: "In what capacity do you know them?",
    type: "text",
  },
  {
    key: "character",
    label: "Please comment on their character and honesty",
    type: "textarea",
  },
  {
    key: "suitability",
    label:
      "Do you consider them suitable to support people with disabilities or additional needs? Please explain.",
    type: "textarea",
  },
  {
    key: "safeguarding",
    label:
      "Are you aware of any reason they should not work with children or adults at risk?",
    type: "yesno",
  },
];

/** Labels for the referee's own details and the free-text fields. */
export const REFEREE_DETAIL_LABELS: Record<string, string> = {
  referee_name: "Referee name",
  referee_position: "Referee's job title",
  organisation: "Organisation",
  phone: "Referee phone",
  comments: "Any other comments",
};
