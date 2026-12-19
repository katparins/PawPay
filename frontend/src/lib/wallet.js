// MetaMask helpers. The wallet is the login: no email or password.
import { BrowserProvider } from "ethers";

export const hasMetaMask = () => typeof window !== "undefined" && !!window.ethereum;

export function browserProvider() {
  return new BrowserProvider(window.ethereum, "any", { cacheTimeout: -1 });
}

/** Accounts already authorized for this site (no popup). */
export async function getAccounts() {
  if (!hasMetaMask()) return [];
  return window.ethereum.request({ method: "eth_accounts" });
}

/** Opens MetaMask and asks to connect. */
export async function connect() {
  return window.ethereum.request({ method: "eth_requestAccounts" });
}

/** Revokes the site's permission where MetaMask supports it. */
export async function disconnect() {
  try {
    await window.ethereum.request({
      method: "wallet_revokePermissions",
      params: [{ eth_accounts: {} }],
    });
  } catch {
    /* older MetaMask: the app still forgets the account locally */
  }
}

export async function getChainId() {
  const hex = await window.ethereum.request({ method: "eth_chainId" });
  return Number(hex);
}

const CHAIN_PARAMS = {
  11155111: {
    chainId: "0xaa36a7",
    chainName: "Sepolia",
    nativeCurrency: { name: "Sepolia Ether", symbol: "ETH", decimals: 18 },
    rpcUrls: ["https://rpc.sepolia.org"],
    blockExplorerUrls: ["https://sepolia.etherscan.io"],
  },
  31337: {
    chainId: "0x7a69",
    chainName: "Hardhat Local",
    nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
    rpcUrls: ["http://127.0.0.1:8545"],
  },
};

/** wallet_switchEthereumChain, adding the network first if MetaMask doesn't know it. */
export async function switchChain(chainId) {
  const hex = "0x" + Number(chainId).toString(16);
  try {
    await window.ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: hex }] });
  } catch (err) {
    if (err?.code === 4902 && CHAIN_PARAMS[chainId]) {
      await window.ethereum.request({ method: "wallet_addEthereumChain", params: [CHAIN_PARAMS[chainId]] });
    } else {
      throw err;
    }
  }
}

/** Subscribe to accountsChanged / chainChanged. Returns an unsubscribe function. */
export function onWalletEvents({ onAccounts, onChain }) {
  if (!hasMetaMask()) return () => {};
  const a = (accs) => onAccounts?.(accs);
  const c = (hex) => onChain?.(Number(hex));
  window.ethereum.on?.("accountsChanged", a);
  window.ethereum.on?.("chainChanged", c);
  return () => {
    window.ethereum.removeListener?.("accountsChanged", a);
    window.ethereum.removeListener?.("chainChanged", c);
  };
}
