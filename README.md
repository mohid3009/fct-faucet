# FCT Faucet

An ERC-20 token (`FaucetToken`, symbol **FCT**) and a faucet contract that hands out a fixed amount per address with a 24-hour cooldown. Includes a React frontend. Deployed on Sepolia testnet.

## Deployed (Sepolia)

| Contract | Address |
|---|---|
| FaucetToken (FCT) | [`0xB7d4131024c4a2208dC00A413E204Ba966bC53c1`](https://sepolia.etherscan.io/address/0xB7d4131024c4a2208dC00A413E204Ba966bC53c1) |
| Faucet | [`0x62A12d3482ee0a26dAFf6d1d5E05B2faaFB4D6B2`](https://sepolia.etherscan.io/address/0x62A12d3482ee0a26dAFf6d1d5E05B2faaFB4D6B2) |

## Contracts

- `src/FaucetToken.sol`: OpenZeppelin `ERC20`. Mints the full supply to the deployer.
- `src/Faucet.sol`: holds FCT and sends `AMOUNT` (100 FCT) to `msg.sender` on `claim()`.
  - **Per-address cooldown:** one claim per address every 24 hours.
  - **Global daily cap:** at most `DAILY_CAP` (300 FCT) leaves the faucet per rolling 24 hours.
  - **Custom errors:** `TooSoon(availableAt)`, `FaucetEmpty()`, `DailyCapReached()`.

The faucet only sends tokens it already owns, so it must be funded with a normal `transfer` after deployment.

### Security notes

- **Sybil attack:** one person can use many addresses to bypass the per-address cooldown. The global daily cap limits the damage but does not prevent it, and an attacker can still use up the daily budget. Real prevention needs an off-chain gate (signed vouchers, proof of humanity). That is out of scope for a testnet token.
- **Reentrancy:** state is updated before the transfer, and the token has no hooks.
- **No withdraw function:** tokens sent to the faucet cannot be recovered.

## Develop

Requires [Foundry](https://book.getfoundry.sh/).

```bash
forge install
forge build
forge test -vv
```

## Deploy

```bash
export RPC=https://ethereum-sepolia-rpc.publicnode.com

forge create src/FaucetToken.sol:FaucetToken --rpc-url $RPC --account <keystore-name> --broadcast \
  --constructor-args 1000000000000000000000000

forge create src/Faucet.sol:Faucet --rpc-url $RPC --account <keystore-name> --broadcast \
  --constructor-args <TOKEN_ADDRESS>

# fund the faucet with 100,000 FCT
cast send <TOKEN_ADDRESS> "transfer(address,uint256)" <FAUCET_ADDRESS> 100000000000000000000000 \
  --rpc-url $RPC --account <keystore-name>
```

Keys live in Foundry keystores (`cast wallet import <name> --interactive`), never in the repo.

## Frontend

React + Vite + ethers v6 in `frontend/`.

```bash
cd frontend
cp .env.example .env     # set VITE_TOKEN and VITE_FAUCET
npm install
npm run dev
```

Connect MetaMask on Sepolia, claim FCT, and use the "Add it to your wallet" link to show FCT in MetaMask.

### Host on Vercel

Import the repo, set **Root Directory** to `frontend`, and add the env vars `VITE_TOKEN` and `VITE_FAUCET` (they are baked in at build time).
