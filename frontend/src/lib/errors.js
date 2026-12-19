// Turns wallet and contract errors into plain sentences.
import { iface } from "./contract";

const BY_ACTION = {
  TooEarly: {
    markCompleted: "Too early: the job hasn’t started yet.",
    raiseDispute: "Too early: the job hasn’t started yet.",
    claimPayment: "Too early: the owner’s review period isn’t over yet.",
    claimRefund: "Too early: the job hasn’t ended yet, or the grace period is still running.",
    default: "Too early: this isn’t allowed yet.",
  },
  TooLate: {
    cancelBooking: "Too late: the job has already started, so it can’t be cancelled.",
    markCompleted: "Too late: the completion window has closed.",
    raiseDispute: "Too late: the review period is over.",
    default: "Too late: the window for this has closed.",
  },
  InvalidInput: {
    createBooking: "The booking details aren’t valid. Check the start and end times, the price and the caregiver.",
    resolveDispute: "The split must be between 0% and 100%.",
    default: "Invalid input.",
  },
};

const GENERIC = {
  NotOwner: "Only the pet owner who made this booking can do this.",
  NotSitter: "Only the caregiver on this booking can do this.",
  NotArbiter: "Only the arbiter wallet can resolve disputes.",
  NotParticipant: "Only the owner or the caregiver on this booking can report a problem.",
  WrongStatus: "This booking has already moved on. Refresh to see its latest state.",
  TransferFailed: "The contract couldn’t send the payment.",
};

function findRevertData(err, depth = 0) {
  if (!err || depth > 6) return null;
  if (typeof err === "string") return /^0x[0-9a-fA-F]{8,}$/.test(err) ? err : null;
  if (typeof err !== "object") return null;
  for (const key of ["data", "error", "info", "cause", "originalError"]) {
    const found = findRevertData(err[key], depth + 1);
    if (found) return found;
  }
  return null;
}

/** Custom error name from an ethers error, if the contract reverted with one. */
export function revertName(err) {
  if (err?.revert?.name) return err.revert.name;
  const data = findRevertData(err);
  if (data) {
    try {
      return iface.parseError(data)?.name || null;
    } catch {
      return null;
    }
  }
  return null;
}

export function isRejected(err) {
  return (
    err?.code === "ACTION_REJECTED" ||
    err?.code === 4001 ||
    err?.info?.error?.code === 4001 ||
    /user (rejected|denied)/i.test(err?.message || "")
  );
}

/** { rejected: boolean, message: string } */
export function friendly(err, fn) {
  if (isRejected(err)) return { rejected: true, message: "Cancelled in wallet. Nothing was sent and no money moved." };
  const name = revertName(err);
  if (name) {
    const per = BY_ACTION[name];
    const msg = per ? per[fn] || per.default : GENERIC[name];
    if (msg) return { rejected: false, message: msg };
  }
  const text = `${err?.shortMessage || ""} ${err?.message || ""}`;
  if (err?.code === "INSUFFICIENT_FUNDS" || /insufficient funds/i.test(text)) {
    return { rejected: false, message: "Not enough ETH in your wallet to cover this and the network fee." };
  }
  if (/nonce/i.test(text)) {
    return {
      rejected: false,
      message: "Your wallet’s transaction count is out of sync. In MetaMask, open Settings › Advanced › Clear activity tab data, then try again.",
    };
  }
  return { rejected: false, message: err?.shortMessage || err?.reason || "Something went wrong. Please try again." };
}
