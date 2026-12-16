export function calculateLineAmount(
  quantity: number,
  unitAmount: number,
): number {
  if (
    !Number.isSafeInteger(quantity) ||
    quantity < 0 ||
    !Number.isSafeInteger(unitAmount) ||
    unitAmount < 0
  ) {
    throw new Error("Folio charge quantity and unit amount must be valid.");
  }
  const amount = quantity * unitAmount;
  if (!Number.isSafeInteger(amount)) {
    throw new Error("Folio charge amount is out of range.");
  }
  return amount;
}

export function calculateAdditionalBreakfast(
  input: {
    nights: number;
    rooms: number;
    guestCount: number;
    unitAmount: number;
  },
): number {
  if (
    !Number.isSafeInteger(input.nights) ||
    input.nights < 1 ||
    !Number.isSafeInteger(input.rooms) ||
    input.rooms < 1 ||
    !Number.isSafeInteger(input.guestCount) ||
    input.guestCount < 0
  ) {
    throw new Error("Additional breakfast details are invalid.");
  }
  const guestNights = input.guestCount * input.nights;
  const includedGuestNights = input.rooms * 2 * input.nights;
  const additionalGuestNights = Math.max(
    guestNights - includedGuestNights,
    0,
  );
  return calculateLineAmount(additionalGuestNights, input.unitAmount);
}

export function calculateOutstandingBalance(input: {
  charges: number;
  paidAllocations: number;
  completedRefunds: number;
}): number {
  const values = [
    input.charges,
    input.paidAllocations,
    input.completedRefunds,
  ];
  if (values.some((value) => !Number.isSafeInteger(value) || value < 0)) {
    throw new Error("Folio balance values are invalid.");
  }
  const balance =
    input.charges - input.paidAllocations + input.completedRefunds;
  if (!Number.isSafeInteger(balance) || balance < 0) {
    throw new Error("Folio outstanding balance is invalid.");
  }
  return balance;
}
