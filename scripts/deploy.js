const fs = require("fs");
const path = require("path");
const hre = require("hardhat");

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  const arbiter = process.env.ARBITER || deployer.address;
  const reviewSeconds = Number(process.env.REVIEW_SECONDS || 120);
  const graceSeconds = Number(process.env.GRACE_SECONDS || 120);

  if (!hre.ethers.isAddress(arbiter)) throw new Error(`ARBITER is not a valid address: ${arbiter}`);

  console.log(`Network:        ${hre.network.name}`);
  console.log(`Deployer:       ${deployer.address}`);
  console.log(`Arbiter:        ${arbiter}`);
  console.log(`Review period:  ${reviewSeconds}s`);
  console.log(`Grace period:   ${graceSeconds}s`);

  const PawPay = await hre.ethers.getContractFactory("PawPay");
  const pawpay = await PawPay.deploy(arbiter, reviewSeconds, graceSeconds);
  const receipt = await pawpay.deploymentTransaction().wait();
  const address = await pawpay.getAddress();
  const { chainId } = await hre.ethers.provider.getNetwork();

  const artifact = await hre.artifacts.readArtifact("PawPay");
  const out = {
    address,
    chainId: Number(chainId),
    deployBlock: receipt.blockNumber,
    abi: artifact.abi,
  };

  const file = path.join(__dirname, "..", "frontend", "src", "contract.json");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(out, null, 2) + "\n");

  console.log(`\nPawPay deployed to ${address} (block ${receipt.blockNumber})`);
  console.log(`Wrote ${path.relative(process.cwd(), file)}`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
