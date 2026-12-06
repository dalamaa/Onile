import { useEffect, useState } from "react";
import { GameCover, MascotArt } from "./ArcadeArt";
import { demoOutcome, type GameKey } from "./lib/referee";

const demoGames: { key: GameKey; title: string; detail: string }[] = [
  { key: "exact", title: "Exact Guess", detail: "Pick the hidden number in a range of ten." },
  { key: "closest", title: "Closest Guess", detail: "Closest to the hidden number wins." },
  { key: "higher-lower", title: "Higher or Lower", detail: "Call which side of 50 the target lands on." },
  { key: "dice", title: "Dice Duel", detail: "Two independent rolls. Highest wins." },
];
type Round = { rangeStart: number; target: number; opponent: number; dieA: number; dieB: number };
type Stage = "select" | "accept" | "choose" | "locked" | "result";
const STAKE = 0.01;
const POT = 0.02;
const FEE = 0.001;
const PAYOUT = POT - FEE;

function secureInt(min: number, max: number) {
  const size = max - min + 1;
  const limit = 0x100000000 - (0x100000000 % size);
  const bytes = new Uint32Array(1);
  do { crypto.getRandomValues(bytes); } while (bytes[0] >= limit);
  return min + (bytes[0] % size);
}

function OpponentProgress({ game, step }: { game: GameKey; step: number }) {
  const choosing = game === "higher-lower" ? "Choosing a prediction" : "Choosing a number";
  const labels = game === "dice"
    ? ["Preparing roll", "Roll sealed", "Waiting for countdown", "Dice revealed"]
    : [choosing, "Choice locked", "Waiting for countdown", "Choice revealed"];
  return <div className="demo-opponent-progress">
    <strong>Simulated opponent <span>· not a real player</span></strong>
    <p role="status" aria-live="polite">{labels[step]}{step === 0 ? "…" : "."}</p>
    <ol aria-label="Simulated opponent progress">
      {labels.map((label, index) => <li key={label} className={index === step ? "current" : index < step ? "complete" : ""} aria-current={index === step ? "step" : undefined}>{label}</li>)}
    </ol>
  </div>;
}

export function InteractiveDemo({ onExit, onLive }: { onExit: () => void; onLive: () => void }) {
  const [stage, setStage] = useState<Stage>("select");
  const [game, setGame] = useState<GameKey>("exact");
  const [round, setRound] = useState<Round>();
  const [choice, setChoice] = useState(1);
  const [seconds, setSeconds] = useState(6);
  const [decision, setDecision] = useState<number>();
  const [balance, setBalance] = useState(1);
  const [opponentReady, setOpponentReady] = useState(false);
  const title = demoGames.find((item) => item.key === game)?.title || "Onile";

  useEffect(() => {
    if (stage !== "choose" || opponentReady) return undefined;
    const timer = window.setTimeout(() => setOpponentReady(true), 900);
    return () => window.clearTimeout(timer);
  }, [stage, opponentReady]);

  useEffect(() => {
    if (stage !== "locked") return undefined;
    const timer = window.setInterval(() => setSeconds((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [stage]);

  useEffect(() => {
    if (stage !== "locked" || seconds !== 0 || !round) return;
    const result = demoOutcome(game, choice, round.opponent, round);
    const received = result === 0 ? STAKE : result === 1 ? PAYOUT : 0;
    setBalance((value) => Math.round((value + received - STAKE) * 1000) / 1000);
    setDecision(result);
    setStage("result");
  }, [stage, seconds, round, game, choice]);

  function accept() {
    const rangeStart = secureInt(1, 91);
    setOpponentReady(false);
    setRound({
      rangeStart,
      target: game === "exact" ? rangeStart + secureInt(0, 9) : secureInt(1, 100),
      opponent: game === "exact" ? rangeStart + secureInt(0, 9) : game === "higher-lower" ? secureInt(1, 2) : game === "closest" ? secureInt(1, 100) : 0,
      dieA: secureInt(1, 6), dieB: secureInt(1, 6),
    });
    setChoice(game === "exact" ? rangeStart : game === "closest" ? 50 : game === "higher-lower" ? 1 : 0);
    setDecision(undefined);
    setSeconds(6);
    setStage("choose");
  }

  return <section className="page demo-page">
    <button className="back-button" onClick={onExit}>← Back to Onile</button>
    <div className="demo-banner" role="note">Interactive demo — no wallet or blockchain transaction required.</div>
    <div className="demo-heading"><MascotArt small /><div><span className="eyebrow">Just for fun</span><h1>Try your luck first.</h1><p>A simulated opponent plays the other side. This is a local, fictional-credit preview—not an X Layer match or TapeOut settlement.</p></div></div>
    <div className="demo-balance">Fictional demo balance <strong>{balance.toFixed(3)} credits</strong></div>
    {stage === "select" && <><h2 className="demo-section-title">Pick a game</h2><div className="game-grid">{demoGames.map((item) => <button className="game-card" key={item.key} onClick={() => { setGame(item.key); setStage("accept"); }}><GameCover game={item.key} /><span className="game-title">{item.title}</span><span className="game-detail">{item.detail}</span></button>)}</div></>}
    {stage === "accept" && <div className="demo-panel"><GameCover game={game} /><h2>{title}</h2><p>The simulated challenger offers a 0.01-credit stake. You match it with fictional credits.</p><div className="fee-line"><span>Each stake</span><b>0.01 fictional credits</b></div><div className="fee-line"><span>Total prize</span><b>0.02 fictional credits</b></div><div className="fee-line"><span>Win fee</span><b>0.001 fictional credits (5%)</b></div><div className="fee-line"><span>Winner receives</span><b>0.019 fictional credits</b></div><p className="muted-note">Draw: both stakes returned. The opponent and target are generated locally when you accept; neither is an on-chain value.</p><button className="primary-button full-button" onClick={accept}>Accept simulated challenge ↗</button><button className="text-button" onClick={() => setStage("select")}>Choose another game</button></div>}
    {(stage === "choose" || stage === "locked") && round && <div className="demo-panel"><div className="game-topline"><h2>{title}</h2><span className="demo-pill">Local simulation</span></div><OpponentProgress game={game} step={stage === "locked" ? 2 : opponentReady ? 1 : 0} /><p>The simulated opponent's {game === "dice" ? "roll" : "choice"} stays hidden until the short demo clock finishes.</p>{game === "exact" && <><p className="demo-instruction">Choose one number from {round.rangeStart}–{round.rangeStart + 9}.</p><div className="number-range">{Array.from({ length: 10 }, (_, index) => round.rangeStart + index).map((value) => <button key={value} className={choice === value ? "selected-choice" : ""} aria-pressed={choice === value} disabled={stage === "locked"} onClick={() => setChoice(value)}>{value}</button>)}</div></>}{game === "closest" && <><label className="demo-instruction" htmlFor="demo-number">Choose a number from 1–100.</label><div className="number-select"><input id="demo-number" type="number" min="1" max="100" value={choice} disabled={stage === "locked"} onChange={(event) => setChoice(Number(event.target.value))} /></div><input className="number-slider" type="range" aria-label="Choose a number from 1 to 100" min="1" max="100" value={Math.min(100, Math.max(1, choice || 1))} disabled={stage === "locked"} onChange={(event) => setChoice(Number(event.target.value))}/></>}{game === "higher-lower" && <><div className="reference-number">50</div><div className="choice-pair"><button disabled={stage === "locked"} className={choice === 1 ? "selected-choice" : ""} aria-pressed={choice === 1} onClick={() => setChoice(1)}>↑ Higher</button><button disabled={stage === "locked"} className={choice === 2 ? "selected-choice" : ""} aria-pressed={choice === 2} onClick={() => setChoice(2)}>↓ Lower</button></div></>}{game === "dice" && <p className="demo-instruction">Neither player chooses a die. Both rolls are independently generated and hidden.</p>}{stage === "choose" ? <button className="primary-button full-button" disabled={!opponentReady || (game === "closest" && (!Number.isInteger(choice) || choice < 1 || choice > 100))} onClick={() => setStage("locked")}>{!opponentReady ? "Opponent is getting ready…" : game === "dice" ? "Lock in my roll ↗" : "Lock in my choice ↗"}</button> : <><div className="committed-state" role="status"><span className="check-badge">✓</span><span>{game === "dice" ? "Both rolls sealed." : "Both choices locked."} No changing your mind.</span></div><div className="countdown-panel demo-countdown"><div><span className="countdown-label">Short demo countdown</span><strong>{seconds.toString().padStart(2, "0")}<small>s</small></strong></div><div className="countdown-track"><span style={{ width: `${(6 - seconds) / 6 * 100}%` }} /></div><span className="countdown-note">Simulated {game === "dice" ? "dice" : "choices"} reveal only when this clock ends.</span></div></>}</div>}
    {stage === "result" && round && decision !== undefined && <div className="demo-panel demo-result"><MascotArt small /><span className="eyebrow">Local simulated result</span><OpponentProgress game={game} step={3} /><h2>{decision === 0 ? "Draw!" : decision === 1 ? "You win!" : "Opponent wins!"}</h2><p>{game === "dice" ? `Your die: ${round.dieA} · Opponent die: ${round.dieB}` : `Your choice: ${game === "higher-lower" ? choice === 1 ? "Higher" : "Lower" : choice} · Opponent: ${game === "higher-lower" ? round.opponent === 1 ? "Higher" : "Lower" : round.opponent} · Target: ${round.target}`}</p><div className="fee-line"><span>Prize</span><b>{POT.toFixed(3)} fictional credits</b></div><div className="fee-line"><span>Onile fee</span><b>{decision === 0 ? "0" : FEE.toFixed(3)} fictional credits</b></div><div className="fee-line"><span>You receive</span><b>{(decision === 0 ? STAKE : decision === 1 ? PAYOUT : 0).toFixed(3)} fictional credits</b></div><p className="muted-note">Simulated referee logic only. No TapeOut call, wallet payout, blockchain record, TXID or explorer verification exists for this demo.</p><div className="demo-actions"><button className="primary-button" onClick={accept}>Play again ↗</button><button className="outline-button" onClick={() => setStage("select")}>Return to games</button></div></div>}
    <div className="demo-live-cta"><p>Want the real two-player match, on-chain referee and verifiable payout?</p><button className="outline-button" onClick={onLive}>Play on X Layer with OKX Wallet ↗</button></div>
  </section>;
}
