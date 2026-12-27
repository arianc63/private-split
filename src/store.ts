import type { Split } from "./types";
import { uid } from "./types";

const KEY = "private-split:v1";

function seed(): Split[] {
  const now = Date.now();
  return [
    {
      id: uid(),
      title: "Team dinner — Dubai",
      note: "Split the bill from last night. Pay your share privately, no one sees amounts on-chain.",
      organizer: "You",
      currency: "USDT",
      total: 240,
      payAddress: "",
      payAddressIsReal: false,
      status: "open",
      createdAt: new Date(now - 86400000).toISOString(),
      participants: [
        { id: uid(), name: "Sara", share: 60, status: "paid", paidAt: new Date(now - 3600000).toISOString(), receiptId: "demo-seed-receipt-sara" },
        { id: uid(), name: "Omar", share: 60, status: "paid", paidAt: new Date(now - 7200000).toISOString(), receiptId: "demo-seed-receipt-omar" },
        { id: uid(), name: "Lena", share: 60, status: "pending" },
        { id: uid(), name: "You", share: 60, status: "pending" },
      ],
    },
    {
      id: uid(),
      title: "Office gift pool",
      note: "Everyone chips in the same. The organizer only sees paid / pending.",
      organizer: "You",
      currency: "USDC",
      total: 150,
      payAddress: "",
      payAddressIsReal: false,
      status: "open",
      createdAt: new Date(now - 3 * 86400000).toISOString(),
      participants: [
        { id: uid(), name: "Mina", share: 50, status: "paid", paidAt: new Date(now - 2 * 86400000).toISOString(), receiptId: "demo-seed-receipt-mina" },
        { id: uid(), name: "Alex", share: 50, status: "pending" },
        { id: uid(), name: "You", share: 50, status: "pending" },
      ],
    },
  ];
}

export function loadSplits(): Split[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as Split[];
  } catch {
    /* corrupted storage -> reseed */
  }
  const s = seed();
  saveSplits(s);
  return s;
}

export function saveSplits(splits: Split[]) {
  localStorage.setItem(KEY, JSON.stringify(splits));
}
