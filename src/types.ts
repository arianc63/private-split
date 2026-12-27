export type Currency = "USDT" | "USDC" | "BNB";

export interface Participant {
  id: string;
  name: string;
  /** Share amount in the split currency. */
  share: number;
  status: "pending" | "paid";
  paidAt?: string;
  /** Demo receipt id (SHA-256 commitment), never a fake tx hash. */
  receiptId?: string;
}

export interface Split {
  id: string;
  title: string;
  note?: string;
  organizer: string;
  currency: Currency;
  total: number;
  /** Organizer's AnomaPay Pay Address (real SDK-generated when available). */
  payAddress: string;
  /** True when payAddress came from the real @anomaorg/anoma-app-sdk keyring. */
  payAddressIsReal: boolean;
  participants: Participant[];
  status: "open" | "settled" | "closed";
  createdAt: string;
  dueDate?: string;
}

/** Self-contained payload embedded in a participant payment link. */
export interface PayLinkPayload {
  v: 1;
  splitId: string;
  participantId: string;
  title: string;
  organizer: string;
  participantName: string;
  share: number;
  currency: Currency;
  payAddress: string;
  note?: string;
}

export const uid = () =>
  Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);

export const fmt = (n: number, currency: Currency) =>
  `${n.toLocaleString("en-US", { maximumFractionDigits: 6 })} ${currency}`;
