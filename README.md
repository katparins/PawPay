# PawPay

**Kat Wongsrisoontorn**  
CS-GY 9223 Intro to Blockchain

## Overview

PawPay is a pet-sitting platform where pet owners book caregivers and pay through an escrow smart contract. When a pet owner books a caregiver, the payment is held by the contract on the Sepolia testnet. The contract releases it only in these cases:

- the pet owner confirms the job → the caregiver is paid
- the pet owner doesn't respond before the review period ends → the caregiver can claim payment
- the pet owner cancels before the start, or the caregiver cancels the job → the pet owner is refunded
- the caregiver never marks the job complete → the pet owner can claim a refund after a grace period
- either side reports a problem → an arbiter wallet splits the money by percentage

The app shows each flow from the pet owner's and the caregiver's side, the contract function called at each step, and which wallets are credited or debited.

**On-chain:** bookings, payments, booking status, and a record of every action.  
**Off-chain:** caregiver profiles, care notes, dispute reasons, and display names.

**Contract on Sepolia:** [`0xc9Ab683087642CA404cdfEAc533ae7E85081aA98`](https://sepolia.etherscan.io/address/0xc9Ab683087642CA404cdfEAc533ae7E85081aA98)

## Trust Model

In PawPay, the contract holds each payment and enforces the rules for releasing it:

- **Funds are held by the contract.** Only the pet owner, the caregiver, or the arbiter can trigger a payout, and only when the contract's conditions are met.
- **Timeouts handle an unresponsive party.** The caregiver can claim payment after the review period, and the pet owner can claim a refund if the job is never marked complete.
- **Actions are recorded on-chain.** Every booking, payment, and refund emits an event that can be checked on Etherscan.

## Booking Flow

```mermaid
%%{init: {'themeVariables': {'lineColor': '#3D3530', 'edgeLabelBackground': '#FFFFFF'}}}%%
flowchart LR
    Funded([Funded])
    Completed([Completed])
    Released([Released])
    Refunded([Refunded])
    Disputed([Disputed])
    Resolved([Resolved])
    Start(( )) -- createBooking --> Funded
    Funded -- markCompleted --> Completed
    Completed -- "confirmAndRelease<br/>claimPayment" --> Released
    Funded -- "cancelBooking<br/>cancelJob<br/>claimRefund" --> Refunded
    Funded -- raiseDispute --> Disputed
    Completed -- raiseDispute --> Disputed
    Disputed -- resolveDispute --> Resolved

    classDef funded fill:#DCEBFA,stroke:#1F4E79,color:#1F4E79
    classDef completed fill:#FFE9B8,stroke:#6B4500,color:#6B4500
    classDef released fill:#CDEFDC,stroke:#14532D,color:#14532D
    classDef refunded fill:#EFE9E6,stroke:#5A4038,color:#5A4038
    classDef disputed fill:#FDE0DD,stroke:#9B1C1C,color:#9B1C1C
    classDef resolved fill:#E9E0FB,stroke:#4F2F99,color:#4F2F99
    classDef start fill:#3D3530,stroke:#3D3530,font-size:1px
    class Funded funded
    class Completed completed
    class Released released
    class Refunded refunded
    class Disputed disputed
    class Resolved resolved
    class Start start
    linkStyle default stroke:#3D3530,stroke-width:1.5px
```

## Contract Functions

| Function | Called by | When | Funds |
|---|---|---|---|
| `createBooking` | Pet owner | Start in the future, end after start | Pet owner → Escrow |
| `cancelBooking` | Pet owner | Before the start | Escrow → Pet owner |
| `cancelJob` | Caregiver | Before marking complete | Escrow → Pet owner |
| `markCompleted` | Caregiver | From the start until end + grace | No change |
| `confirmAndRelease` | Pet owner | After completion | Escrow → Caregiver |
| `claimPayment` | Caregiver | After the review period | Escrow → Caregiver |
| `claimRefund` | Pet owner | After end + grace, never completed | Escrow → Pet owner |
| `raiseDispute` | Either | After the start or during the review period | Frozen |
| `resolveDispute` | Arbiter | While disputed | Split between both |

## Security

- **No double payouts.** A booking's status is updated before any money is sent, so the same booking can't be paid twice.
- **Protected payouts.** Every function that sends money is locked while it runs, so another contract can't call back in and drain the escrow.
- **Safe transfers.** If sending ETH fails, the whole transaction is canceled and no money is lost.
- **Fixed rules.** The arbiter, review period, and grace period are set when the contract is deployed and can't be changed later.

## Getting Started

Requires Node.js 20+ and MetaMask.

```bash
git clone https://github.com/katparins/PawPay.git
cd PawPay
npm install
npm --prefix frontend install
```

**On Sepolia:** copy `.env.example` to `.env`, fill in `SEPOLIA_RPC_URL`, `PRIVATE_KEY` (deployer), and `ARBITER`, then run:

```bash
npm run deploy:sepolia
```

**On a local chain:** run `npm run node`, then `npm run deploy:local` in another terminal.

Then start the off-chain API and the web app, each in its own terminal, and open http://localhost:5173:

```bash
npm run api
```

```bash
cd frontend && npm run dev
```

To run the 31 contract tests:

```bash
npm test
```

## Limitations

- **One person settles disputes.** The arbiter is a single wallet, so it has to be trusted. Several arbiters voting would make disputes more decentralized.
- **ETH prices change.** A payment can be worth less by the time it's released. A stablecoin would keep the amount steady.
- **The contract can't be updated.** Any change needs a new deployment, and old bookings stay with the old contract.
- **The profile server has no login.** Profiles and notes can be changed by anyone.
