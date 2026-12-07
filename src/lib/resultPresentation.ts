export type MatchResolution = "settled" | "refunded" | "forfeited";
export type PlayerRole = "A" | "B";

export type ResultPresentation = {
  heading: string;
  subtitle: string;
  amountLabel: string;
  amount?: bigint;
  confirmation: string;
  viewerRole: PlayerRole | null;
  winnerRole: PlayerRole | null;
  winnerAddress?: string;
  winnerPayout?: bigint;
  viewerWinnerPayout?: bigint;
};

export function matchViewerRole(viewer?: string, playerA?: string, playerB?: string): PlayerRole | null {
  if (!viewer || !playerA || !playerB) return null;
  const selected = viewer.toLowerCase();
  if (selected === playerA.toLowerCase()) return "A";
  if (selected === playerB.toLowerCase()) return "B";
  return null;
}

/** The contract outcome is absolute (A/B); only this display layer is viewer-relative. */
export function resultPresentation(
  result: { outcome: number; playerA?: string; playerB?: string; payoutA?: bigint; payoutB?: bigint; stake?: bigint; resolution?: MatchResolution },
  viewer?: string,
  localPreview = false,
  fresh = false,
): ResultPresentation {
  const viewerRole = localPreview ? "A" : matchViewerRole(viewer, result.playerA, result.playerB);
  if (result.resolution === "refunded") return { heading: "Refunded", subtitle: "Stakes returned.", amountLabel: viewerRole ? "Your refund" : "Refunded stake", amount: viewerRole === "A" ? result.payoutA : viewerRole === "B" ? result.payoutB : result.payoutA, confirmation: localPreview ? "Local preview only. No wallet payment was made." : "Refund recorded on X Layer.", viewerRole, winnerRole: null };
  if (result.outcome === 0) return {
    heading: "It's a draw!", subtitle: "Luck couldn't pick a side.", amountLabel: viewerRole ? "Your refunded stake" : "Each player's refunded stake",
    amount: viewerRole === "A" ? result.payoutA : viewerRole === "B" ? result.payoutB : result.stake,
    confirmation: localPreview ? "Local preview only. No wallet payment was made." : viewerRole ? fresh ? "Your full stake has been returned to your wallet. No house fee." : "The settlement returned your full stake to your wallet. No house fee." : "Both original stakes were refunded. No house fee.",
    viewerRole, winnerRole: null,
  };
  if (result.outcome !== 1 && result.outcome !== 2) return { heading: "Invalid — refund path", subtitle: "No winner payout.", amountLabel: "Payout", confirmation: "No winning settlement is confirmed.", viewerRole, winnerRole: null };

  const winnerRole = result.outcome === 1 ? "A" : "B";
  const winnerAddress = winnerRole === "A" ? result.playerA : result.playerB;
  const winnerPayout = winnerRole === "A" ? result.payoutA : result.payoutB;
  return {
    heading: viewerRole ? viewerRole === winnerRole ? "You win!" : "You lose." : `Player ${winnerRole} wins`,
    subtitle: viewerRole && viewerRole !== winnerRole ? "Better luck next time." : "Fair and square.",
    amountLabel: viewerRole === winnerRole ? "Your payout" : "Sent to the winner",
    amount: winnerPayout,
    confirmation: localPreview ? "Local preview only. No wallet payment was made." : viewerRole === winnerRole ? fresh ? "Your winnings have been sent directly to your wallet." : "The settlement sent these winnings directly to your wallet." : viewerRole ? "The winner payout was sent directly to the winner's wallet." : "Winner payout recorded on X Layer.",
    viewerRole,
    winnerRole,
    winnerAddress,
    winnerPayout,
    viewerWinnerPayout: viewerRole === winnerRole ? winnerPayout : viewerRole ? 0n : undefined,
  };
}
