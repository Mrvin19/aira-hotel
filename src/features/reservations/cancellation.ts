export interface CancellationDecisionResult {
  decision:
    | "FULL_REFUND_ELIGIBLE"
    | "NO_REFUND"
    | "EXACTLY_24_HOURS"
    | "NO_SHOW_MANUAL_REVIEW"
    | "MANUAL_REVIEW";
  refundEligible: boolean;
  status: "PENDING_REVIEW" | "APPROVED";
}

export function calculateCancellationDecision(
  checkInDate: string,
  now = new Date(),
): CancellationDecisionResult {
  const checkInTime = new Date(`${checkInDate}T14:00:00+07:00`).getTime();
  const milliseconds = checkInTime - now.getTime();
  if (milliseconds < 0) {
    return {
      decision: "NO_SHOW_MANUAL_REVIEW",
      refundEligible: false,
      status: "PENDING_REVIEW",
    };
  }
  if (milliseconds === 24 * 60 * 60 * 1000) {
    return {
      decision: "EXACTLY_24_HOURS",
      refundEligible: false,
      status: "PENDING_REVIEW",
    };
  }
  if (milliseconds > 24 * 60 * 60 * 1000) {
    return {
      decision: "FULL_REFUND_ELIGIBLE",
      refundEligible: true,
      status: "PENDING_REVIEW",
    };
  }
  return {
    decision: "NO_REFUND",
    refundEligible: false,
    status: "PENDING_REVIEW",
  };
}
