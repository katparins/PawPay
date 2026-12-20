# PawPay

**Kat Wongsrisoontorn**  
CS-GY 9223 Intro to Blockchain

**Demo video:** [Watch on YouTube](https://youtu.be/pVv1bn_xWbg)

## Overview

PawPay is a pet-sitting platform where pet owners book caregivers and pay through an escrow smart contract. When a pet owner books a caregiver, the payment is held by the contract on the Sepolia testnet. The contract releases the funds under the following conditions:

- The pet owner confirms that the job is complete → the caregiver is paid.
- The pet owner does not respond before the review period ends → the caregiver can claim payment.
- The pet owner cancels before the job starts, or the caregiver cancels the job → the pet owner is refunded.
- The caregiver does not mark the job as complete → the pet owner can claim a refund after a grace period.
- Either party raises a dispute → a designated arbiter determines how the funds are divided between the two parties.

The app shows each flow from both the pet owner's and the caregiver's perspectives, including the contract functions called at each step and which wallets send or receive funds.

**On-chain:** Bookings, payments, booking statuses, and a record of contract actions.  
**Off-chain:** Caregiver profiles, care notes, dispute reasons, and display names.

**Contract on Sepolia:** [`0xc9Ab683087642CA404cdfEAc533ae7E85081aA98`](https://sepolia.etherscan.io/address/0xc9Ab683087642CA404cdfEAc533ae7E85081aA98)

## Trust Model

In PawPay, the smart contract holds each payment and enforces the rules for releasing it:

- **Escrow protection:** Payouts and refunds can only be triggered by the pet owner, caregiver, or arbiter when the contract's conditions are met.
- **Timeout handling:** The caregiver can claim payment after the review period ends, and the pet owner can claim a refund if the job is never marked complete and the grace period has passed.
- **On-chain transparency:** All bookings, payments, and refunds are recorded on the blockchain and can be verified on Etherscan.
- **Dispute resolution:** A designated arbiter determines how funds are distributed when a dispute occurs.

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

| Function | Called by | Conditions | Funds |
|---|---|---|---|
| `createBooking` | Pet owner | Start time is in the future and end time is after start time | Pet owner → Escrow |
| `cancelBooking` | Pet owner | Before the start time | Escrow → Pet owner |
| `cancelJob` | Caregiver | Before marking the job as complete | Escrow → Pet owner |
| `markCompleted` | Caregiver | From the start time until the grace period ends | No change |
| `confirmAndRelease` | Pet owner | After the job is marked complete | Escrow → Caregiver |
| `claimPayment` | Caregiver | After the review period ends | Escrow → Caregiver |
| `claimRefund` | Pet owner | After the grace period ends if the job is not marked complete | Escrow → Pet owner |
| `raiseDispute` | Either party | After the start time or during the review period | Frozen |
| `resolveDispute` | Arbiter | While the booking is disputed | Distributed by percentage |

## Security

- **No duplicate payments:** A booking's status is updated before any funds are transferred, preventing the same booking from being paid twice.
- **Protected payouts:** Functions that transfer funds are locked during execution to prevent them from being called again before they finish.
- **Access control:** Only authorized parties can perform specific actions based on their roles as the pet owner, caregiver, or arbiter.
- **Safe transfers:** If an ETH transfer fails, all changes are reversed and the funds remain in escrow.
- **Fixed rules:** The arbiter, review period, and grace period are set when the contract is deployed and cannot be changed afterward.

## Getting Started

Requires Node.js 20+ and MetaMask.

### Installation

```bash
git clone https://github.com/katparins/PawPay.git
cd PawPay
npm install
npm --prefix frontend install
```

### Contract Deployment (Optional)

The app is already connected to an existing Sepolia contract. To deploy your own contract, copy `.env.example` to `.env`, fill in `SEPOLIA_RPC_URL`, `PRIVATE_KEY` (deployer's private key), and `ARBITER` (arbiter's wallet address), then run:

```bash
npm run deploy:sepolia
```

### Running the Application

Start the off-chain API and the web app in separate terminals:

```bash
npm run api
```

```bash
cd frontend
npm run dev
```

Open http://localhost:5173 and connect MetaMask to Sepolia.

### Testing

Run the 31 smart contract tests:

```bash
npm test
```

## Limitations

- **Single arbiter:** Dispute resolution relies on a trusted arbiter. Allowing multiple arbiters to vote on disputes would make the process more decentralized.
- **ETH price volatility:** A payment may increase or decrease in value before it is released. Using a stablecoin could help maintain a more consistent payment value.
- **Non-upgradeable contract:** Any changes require a new deployment, while existing bookings remain in the original contract.
- **Lack of authentication:** The off-chain API does not require authentication, so anyone with access to the API can modify profiles and care notes.

## References

- [Solidity Documentation](https://docs.soliditylang.org/)
- [Solidity Security Considerations](https://docs.soliditylang.org/en/latest/security-considerations.html)
- [Ethereum Developer Documentation](https://ethereum.org/en/developers/docs/)
- [OpenZeppelin ReentrancyGuard](https://docs.openzeppelin.com/contracts/5.x/api/utils#ReentrancyGuard)
- [Hardhat Documentation](https://hardhat.org/docs)
- [Ethers.js v6 Documentation](https://docs.ethers.org/v6/)
- [MetaMask Documentation](https://docs.metamask.io/)
- [Sepolia Etherscan](https://sepolia.etherscan.io/)
- [React Documentation](https://react.dev/)
- [Vite Documentation](https://vite.dev/)
- [Express Documentation](https://expressjs.com/)
