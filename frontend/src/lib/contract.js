// Contract instance, reads, and event queries.
import { Contract, Interface, JsonRpcProvider } from "ethers";
import info from "../contract.json";

export const CONTRACT = info;
export const iface = new Interface(info.abi);
export const EXPECTED_CHAIN = Number(info.chainId);

export const STATUS = ["Funded", "Completed", "Released", "Refunded", "Disputed", "Resolved"];
export const S = { Funded: 0, Completed: 1, Released: 2, Refunded: 3, Disputed: 4, Resolved: 5 };

export const NETWORKS = {
  1: { name: "Mainnet" },
  11155111: { name: "Sepolia", explorer: "https://sepolia.etherscan.io" },
  31337: { name: "Localhost" },
  17000: { name: "Holesky" },
  137: { name: "Polygon" },
  8453: { name: "Base" },
  10: { name: "OP" },
  42161: { name: "Arbitrum" },
  59144: { name: "Linea" },
};

export const networkName = (id) => NETWORKS[id]?.name || `Chain ${id}`;
export const EXPECTED_NAME = networkName(EXPECTED_CHAIN);

const explorer = NETWORKS[EXPECTED_CHAIN]?.explorer || null;
export const txUrl = (hash) => (explorer && hash ? `${explorer}/tx/${hash}` : null);
export const addrUrl = (addr) => (explorer && addr ? `${explorer}/address/${addr}` : null);
export const hasExplorer = !!explorer;

/**
 * Provider used for reads. A dedicated RPC is used when configured (and always for
 * the local chain); otherwise reads go through MetaMask.
 */
export function makeReadProvider(walletProvider) {
  const url = import.meta.env.VITE_RPC_URL || (EXPECTED_CHAIN === 31337 ? "http://127.0.0.1:8545" : "");
  if (url) {
    const p = new JsonRpcProvider(url, EXPECTED_CHAIN, { staticNetwork: true, cacheTimeout: -1 });
    p.pollingInterval = 3000;
    return p;
  }
  if (walletProvider) walletProvider.pollingInterval = 4000;
  return walletProvider;
}

export const readContract = (provider) => new Contract(CONTRACT.address, CONTRACT.abi, provider);
export const writeContract = (signer) => new Contract(CONTRACT.address, CONTRACT.abi, signer);

function plainBooking(id, b) {
  return {
    id: Number(id),
    owner: b.owner,
    sitter: b.sitter,
    amount: BigInt(b.amount),
    startTime: Number(b.startTime),
    endTime: Number(b.endTime),
    completedAt: Number(b.completedAt),
    status: Number(b.status),
    petName: b.petName,
  };
}

export async function readConfig(contract) {
  const [arbiter, reviewPeriod, gracePeriod] = await Promise.all([
    contract.arbiter(),
    contract.reviewPeriod(),
    contract.gracePeriod(),
  ]);
  return { arbiter, reviewPeriod: Number(reviewPeriod), gracePeriod: Number(gracePeriod) };
}

export async function readBooking(contract, id) {
  return plainBooking(id, await contract.getBooking(id));
}

/** Every booking, ids 1..bookingCount. */
export async function readAllBookings(contract, blockTag = "latest") {
  const count = Number(await contract.bookingCount({ blockTag }));
  const ids = Array.from({ length: count }, (_, i) => i + 1);
  const list = await Promise.all(ids.map((id) => contract.getBooking(id, { blockTag })));
  return list.map((b, i) => plainBooking(ids[i], b));
}

const CHUNK = 5000;

/** All PawPay events between two blocks, parsed. Queries in chunks for RPC limits. */
export async function fetchEvents(provider, fromBlock, toBlock) {
  const out = [];
  for (let start = fromBlock; start <= toBlock; start += CHUNK) {
    const end = Math.min(toBlock, start + CHUNK - 1);
    const logs = await provider.getLogs({ address: CONTRACT.address, fromBlock: start, toBlock: end });
    for (const log of logs) {
      let parsed;
      try {
        parsed = iface.parseLog(log);
      } catch {
        continue;
      }
      if (!parsed) continue;
      const a = parsed.args;
      const args = {};
      parsed.fragment.inputs.forEach((inp, i) => {
        const v = a[i];
        args[inp.name] = typeof v === "bigint" ? v : v;
      });
      out.push({
        name: parsed.name,
        bookingId: Number(args.id),
        args,
        blockNumber: log.blockNumber,
        txHash: log.transactionHash,
        logIndex: log.index ?? log.logIndex ?? 0,
      });
    }
  }
  return out;
}

const txCache = new Map();
const blockCache = new Map();

/** tx.from, the decoded function name, the block timestamp and the fee paid. */
export async function txMeta(provider, ev) {
  let meta = txCache.get(ev.txHash);
  if (!meta) {
    const [tx, receipt] = await Promise.all([
      provider.getTransaction(ev.txHash),
      provider.getTransactionReceipt(ev.txHash),
    ]);
    let fn = null;
    try {
      fn = iface.parseTransaction({ data: tx.data, value: tx.value })?.name || null;
    } catch {
      fn = null;
    }
    const gasPrice = receipt.gasPrice ?? receipt.effectiveGasPrice ?? tx.gasPrice ?? 0n;
    meta = { from: tx.from, fn, fee: BigInt(receipt.gasUsed) * BigInt(gasPrice) };
    txCache.set(ev.txHash, meta);
  }
  let ts = blockCache.get(ev.blockNumber);
  if (ts === undefined) {
    const block = await provider.getBlock(ev.blockNumber);
    ts = Number(block.timestamp);
    blockCache.set(ev.blockNumber, ts);
  }
  return { ...meta, timestamp: ts };
}
