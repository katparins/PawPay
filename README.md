# PawPay

Pay your pet sitter safely. Your money is held by a smart contract, not a company.

PawPay is a web app where pet owners book caregivers and pay through an escrow smart contract on the Sepolia testnet. When the owner books, the payment is locked in the contract. It only leaves by the contract's rules:

- the owner confirms the job → the caregiver is paid
- the owner doesn't respond before the review period ends → the caregiver can claim payment
- the owner cancels before the start, or the caregiver cancels the job → the owner is refunded
- the caregiver never marks the job complete → the owner can claim a refund after a grace period
- either side reports a problem → an arbiter wallet splits the money by percentage

The app shows each flow from both sides, names the contract function behind every step, and shows which wallets are credited or debited.

## How it's built

```
contracts/PawPay.sol    escrow contract (Solidity 0.8.24)
test/PawPay.test.js     contract tests (Hardhat)
scripts/deploy.js       deploys and writes frontend/src/contract.json
server/                 small off-chain API (Express, one JSON file)
frontend/               web app (React, Vite, ethers v6)
```

## The contract

```
                 cancelBooking (owner, before start)
                 cancelJob (caregiver)
                 claimRefund (owner, after end + grace)
            ┌──────────────────────────────────────────────► Refunded
            │
createBooking ──► Funded ──markCompleted──► Completed ──confirmAndRelease──► Released (Paid)
                    │                          │        claimPayment (after review)
                    │ raiseDispute             │ raiseDispute (during review)
                    ▼                          ▼
                 Disputed ─────resolveDispute (arbiter)─────► Resolved
```

| Function | Who | When | Money |
| --- | --- | --- | --- |
| `createBooking(sitter, start, end, petName)` | Owner | start in the future, end after start, neither side is the arbiter | Owner → Escrow |
| `cancelBooking(id)` | Owner | before the start | Escrow → Owner |
| `cancelJob(id)` | Caregiver | until marked complete | Escrow → Owner |
| `markCompleted(id)` | Caregiver | from the start until end + grace | none |
| `confirmAndRelease(id)` | Owner | after it's marked complete | Escrow → Caregiver |
| `claimPayment(id)` | Caregiver | after the review period | Escrow → Caregiver |
| `claimRefund(id)` | Owner | after end + grace, never completed | Escrow → Owner |
| `raiseDispute(id)` | Owner or caregiver | during the job or the review period | frozen |
| `resolveDispute(id, sitterShareBps)` | Arbiter | while disputed | split between both |

Security: the status is updated before any ETH is sent (checks-effects-interactions), every payout function has a reentrancy guard, ETH is sent with `call` and reverts on failure, and errors are custom errors. The arbiter and the review and grace periods are fixed when the contract is deployed.

## Design choices

- **Roles are per booking, not per account.** The contract only knows who the owner and the sitter of each booking are, so one wallet can book a sitter and also work as one. In the app, the wallet menu has one option to switch between your owner side and your caregiver side.
- **Only money and rules go on-chain.** Bookings, amounts, times, status and events live in the contract. Profiles, care notes, display names and dispute reasons live in a small API, because storing text on-chain costs gas and is public forever.
- **Privacy on the balance panel.** Each person sees only their own wallet and the escrow for that booking, never the other person's balance. The activity log still shows every money movement.
- **The arbiter is a single wallet, and only an arbiter.** The contract rejects any booking where the arbiter is the owner or the caregiver, so it can never judge its own case. In the app, the arbiter wallet only sees the Disputes pages. It is still a trusted, centralised role (see Limitations).

## Run it locally

Requires Node.js 20+ and MetaMask.

```bash
npm install
npm --prefix frontend install
```

Then, in four terminals:

```bash
npm run node
```

```bash
ARBITER=0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC npm run deploy:local
```

```bash
npm run api
```

```bash
cd frontend && npm run dev
```

Open http://localhost:5173. In MetaMask, add the network **Localhost 8545** (RPC `http://127.0.0.1:8545`, chain ID `31337`) and import Hardhat test accounts with the keys `npm run node` prints: #1 as the owner, #2 as the arbiter, #3 as a caregiver (create its profile with **Become a caregiver**). These keys are public, so only use them locally.

Restarting `npm run node` wipes the chain: deploy again, and in MetaMask use Settings → Advanced → Clear activity tab data.

## Deploy to Sepolia

1. Copy `.env.example` to `.env` and fill in `SEPOLIA_RPC_URL`, `PRIVATE_KEY` (deployer), `ARBITER`, `REVIEW_SECONDS` and `GRACE_SECONDS`. `.env` is git-ignored.
2. Run `npm run deploy:sepolia`, then restart the web app.
3. Give each wallet a little Sepolia ETH from a faucet for gas.

The demo uses three Chrome profiles: the owner, the caregiver (Sam Lee in `server/caregivers.seed.json`) and the arbiter.

## Tests

```bash
npm test
```

31 tests cover every flow (pay, cancel, cancel job, claim payment, claim refund, dispute and a 70/30 split with exact balances), the time limits, access control on every function, that the arbiter can't take part in a booking, and that no booking can be paid out twice.

## Limitations

- The arbiter is one trusted wallet. A real system could use decentralised arbitration instead.
- The off-chain API has no login and is for the demo only.
- Payments are in ETH, so their value changes. A stablecoin would suit real payments better.
- A deployed contract can't be edited. Any change means a new deployment, and old bookings stay with the old contract.
