# Private Split — split the bill, not your privacy

**Group bill-splitting with shielded AnomaPay payments on BNB Chain.**
Built for the BNB Chain Privacy Hackathon, AnomaPay track ("Onchain Privacy Made Easy").

Create a split, send each person their own payment link or QR code, and let them
pay their share through AnomaPay's shielded pool. The organizer sees who has
paid — the chain sees no sender, no receiver, and no amount.

## The problem

Splitting a bill on-chain today is a privacy disaster. A normal transfer to the
organizer's wallet publicly links every participant to the organizer, reveals
exactly how much each person paid, and exposes everyone's wallet (and therefore
their whole balance and history) to the whole group. Off-chain apps fix the UX
but keep a central record of who owes whom. There is no familiar, Splitwise-style
experience where settlement itself is private.

## The solution

Private Split is the group-payments layer on top of AnomaPay shielded transfers:

1. **Create** — title, total, participants, equal or custom shares (dinner,
   rent, gift pools, team expenses, recurring dues).
2. **Share** — every participant gets a personal, self-contained payment link
   and QR code showing only *their* share. No wallet address is ever exposed.
3. **Pay privately** — the participant pays into the organizer's AnomaPay
   **Pay Address** through the shielded pool. On-chain it is a valid proof with
   sender, receiver and amount hidden.
4. **Track without surveilling** — the organizer dashboard shows paid / pending
   and total collected, and nothing about participants' wallets or balances.
5. **Settle** — when everyone has paid, the organizer withdraws the shielded
   balance. The withdrawal reveals only the total, never who paid what.
6. **Receipts** — each payer keeps a receipt commitment they can selectively
   disclose to prove they paid their share, without doxxing the group.

## How it uses AnomaPay

The integration lives behind one interface (`src/anomapay.ts`,
`AnomaPayAdapter`), so the UI and split logic never depend on settlement details.

**Real today** — verified against the published `@anomaorg/anoma-app-sdk@2.0.1`:

- The SDK is lazy-loaded in the browser and `initSdk()` initialises the
  Rust/WASM crypto layer (`@anomaorg/arm-bindings`).
- Every split generates a genuine organizer keyring with `createUserKeyring()`
  and a shareable Pay Address with `getPayAddressFromKeyring()`.
- Payment links carry that Pay Address; the pay screen validates it with the
  SDK's `isValidPayAddress()` before showing the pay button state.

**Simulated today, honestly** — shielded settlement itself:

- Deposit (mint) → shielded transfer → withdraw (burn) runs against the
  AnomaPay backend, indexer and Envio endpoints, which the official docs gate
  behind Heliax-issued credentials: *"Access to Anoma Pay backend, indexer, and
  Envio endpoints (contact Heliax for credentials)"*
  ([docs.anoma.net/build-simple-app](https://docs.anoma.net/build-simple-app)).
- The published 2.0.1 package also does not export the docs' higher-level
  backend clients (`TransferBackendClient`, `IndexerClient`,
  `allSupportedChains`), and there is no BNB Chain testnet deployment to demo
  against — settlement targets production chains with real funds.
- So the demo adapter simulates the shield → transfer → confirm flow and issues
  a **demo receipt**: a SHA-256 commitment to the payment details. No funds
  move and **no transaction hash is ever fabricated**. The UI labels this
  everywhere ("Demo mode", "demo payment — no funds move").
- `ProductionAnomaPayAdapter` in the same file documents the exact production
  wiring (passkey keyring, indexer key registration, Permit2 deposit, transfer
  building with `TransferBuilder` / `ParametersDraftResolver` / `PayloadBuilder`,
  backend submission, burn withdrawal) and throws until credentials exist,
  rather than faking a send.

The AnomaPay track explicitly welcomes technical, LLM-assisted and non-code
entries; this project ships the complete group-splitting experience and rule
engine now, with the settlement seam isolated to a single adapter class.

## Run it

Requires Node.js ≥ 22 (the Anoma App SDK requirement).

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check + production build
npm run preview    # serve the production build
```

State persists in `localStorage`. Payment links are self-contained (the share
details are encoded in the URL hash), so a participant link opens correctly in
any browser; in demo mode the paid status updates in the organizer's browser
when the link is opened there. Two sample splits are seeded on first run.

## Tech

React + TypeScript + Vite, `qrcode` for payment QR codes,
`@anomaorg/anoma-app-sdk` for keyring / Pay Address cryptography.
`vite.config.ts` excludes `@anomaorg/arm-bindings` from dev pre-bundling, as the
SDK README requires for its WASM asset path.

## Roadmap

- **Production settlement** — swap in `ProductionAnomaPayAdapter` once Heliax
  issues backend/indexer credentials; passkey-derived keyrings so participants
  need no seed phrase.
- **Cross-device status** — organizer reads shielded receipts via the indexer
  instead of local state; optional relayer/webhook notifications.
- **Recurring splits** — rent, subscriptions and club dues with monthly cycles
  and automatic reminders.
- **Selective disclosure** — shareable proof-of-payment for expenses and
  reimbursements without revealing the group.
- **Telegram / mini-app entry** — create and settle splits inside group chats,
  where bills are actually discussed.
