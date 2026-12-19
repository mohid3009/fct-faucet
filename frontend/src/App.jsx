import { useCallback, useEffect, useState } from "react";
import { BrowserProvider, Contract, formatUnits } from "ethers";

const TOKEN = import.meta.env.VITE_TOKEN;
const FAUCET = import.meta.env.VITE_FAUCET;
const SEPOLIA = "0xaa36a7";

const tokenAbi = ["function balanceOf(address) view returns (uint256)"];
const faucetAbi = [
  "function claim()",
  "function lastClaim(address) view returns (uint256)",
  "function COOLDOWN() view returns (uint256)",
  "function AMOUNT() view returns (uint256)",
  "error TooSoon(uint256 availableAt)",
  "error FaucetEmpty()",
  "error DailyCapReached()",
];

const fmt = (v) => Number(formatUnits(v, 18)).toLocaleString();

function explain(err, faucet) {
  const r = err.revert ?? faucet.interface.parseError(err.data ?? "0x");
  if (r?.name === "TooSoon") {
    return `Cooldown active. Try again at ${new Date(Number(r.args[0]) * 1000).toLocaleString()}.`;
  }
  if (r?.name === "FaucetEmpty") return "The faucet is out of tokens.";
  if (r?.name === "DailyCapReached") return "The faucet's daily limit is reached. Try again later.";
  if (err.code === "ACTION_REJECTED") return "Transaction rejected in wallet.";
  return err.shortMessage ?? err.message;
}

export default function App() {
  const [account, setAccount] = useState(null);
  const [info, setInfo] = useState(null);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  const getFaucet = async () => {
    const signer = await new BrowserProvider(window.ethereum).getSigner();
    return new Contract(FAUCET, faucetAbi, signer);
  };

  const refresh = useCallback(async (addr) => {
    const provider = new BrowserProvider(window.ethereum);
    const token = new Contract(TOKEN, tokenAbi, provider);
    const faucet = new Contract(FAUCET, faucetAbi, provider);
    const [mine, pool, last, cooldown, amount] = await Promise.all([
      token.balanceOf(addr),
      token.balanceOf(FAUCET),
      faucet.lastClaim(addr),
      faucet.COOLDOWN(),
      faucet.AMOUNT(),
    ]);
    setInfo({ mine, pool, amount, nextClaim: last === 0n ? 0 : Number(last + cooldown) });
  }, []);

  async function connect() {
    if (!window.ethereum) return setStatus("Install MetaMask first.");
    try {
      await window.ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: SEPOLIA }] });
      const [addr] = await window.ethereum.request({ method: "eth_requestAccounts" });
      setAccount(addr);
      setStatus("");
    } catch (e) {
      setStatus(e.message);
    }
  }

  useEffect(() => {
    if (!account) return;
    refresh(account).catch((e) => setStatus(e.message));
    const onAccounts = ([a]) => (a ? setAccount(a) : setAccount(null));
    window.ethereum.on("accountsChanged", onAccounts);
    return () => window.ethereum.removeListener("accountsChanged", onAccounts);
  }, [account, refresh]);

  async function claim() {
    setBusy(true);
    setStatus("Confirm in your wallet...");
    let faucet;
    try {
      faucet = await getFaucet();
      const tx = await faucet.claim();
      setStatus("Waiting for confirmation...");
      await tx.wait();
      setStatus("Claimed!");
      await refresh(account);
    } catch (e) {
      setStatus(faucet ? explain(e, faucet) : e.message);
    } finally {
      setBusy(false);
    }
  }

  async function addToken() {
    try {
      await window.ethereum.request({
        method: "wallet_watchAsset",
        params: { type: "ERC20", options: { address: TOKEN, symbol: "FCT", decimals: 18 } },
      });
    } catch (e) {
      setStatus(e.message);
    }
  }

  if (!TOKEN || !FAUCET) return <p className="status">Set VITE_TOKEN and VITE_FAUCET in frontend/.env</p>;

  const cooling = info && info.nextClaim * 1000 > Date.now();
  const isError = status && !["Claimed!", "Confirm in your wallet...", "Waiting for confirmation..."].includes(status);

  return (
    <div className="page">
      <header className="nav">
        <div className="brand">
          <span className="logo">F</span>
          FCT<i>faucet</i>
        </div>
        <div className="nav-right">
          <span className="chip">Sepolia</span>
          {account ? (
            <span className="chip">{account.slice(0, 6)}…{account.slice(-4)}</span>
          ) : (
            <button className="btn" onClick={connect}>Connect wallet</button>
          )}
        </div>
      </header>

      <main className="hero">
        <span className="pill"><b>TESTNET</b> Tokens have no real value</span>
        <h1>Claim <em>free</em> FCT<br />in one click</h1>
        <p className="lede">
          Connect your wallet and the faucet sends you test tokens. One claim per address, then a cooldown.
        </p>

        <section className="card">
          {!account ? (
            <div className="empty">
              <p>Connect a wallet on Sepolia to see your balance and claim.</p>
              <button className="btn" onClick={connect}>Connect wallet</button>
            </div>
          ) : (
            <>
              {info && (
                <div className="stats">
                  <div className="stat">
                    <div className="label">Your balance</div>
                    <div className="num">{fmt(info.mine)}<small>FCT</small></div>
                  </div>
                  <div className="stat">
                    <div className="label">Faucet holds</div>
                    <div className="num">{fmt(info.pool)}<small>FCT</small></div>
                  </div>
                </div>
              )}
              {info && (
                <div className="cooldown">
                  <span>
                    <span className={`dot${cooling ? " wait" : ""}`} />
                    {cooling ? "Cooldown active" : "Ready to claim"}
                  </span>
                  {cooling && <span className="label">Next {new Date(info.nextClaim * 1000).toLocaleString()}</span>}
                </div>
              )}
              <button className="btn block" onClick={claim} disabled={busy || cooling}>
                {info ? `Claim ${fmt(info.amount)} FCT` : "Claim"}
              </button>
              <button className="link" onClick={addToken}>
                Don't see FCT in MetaMask? Add it to your wallet
              </button>
            </>
          )}
          {status && <p className={`status${isError ? " error" : ""}`}>{status}</p>}
        </section>
      </main>
    </div>
  );
}
