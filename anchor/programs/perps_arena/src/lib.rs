use anchor_lang::prelude::*;
use anchor_lang::system_program::{self, Transfer};

declare_id!("9jWzcHiJP3Bx85V35zAxFedNtPgegb4pg5MqfxoSGLuC");

#[program]
pub mod perps_arena {
    use super::*;

    /// Initialize an on-chain player identity with starting ELO (1000) and XP (0).
    pub fn init_profile(ctx: Context<InitProfile>, username: String) -> Result<()> {
        require!(
            !username.is_empty() && username.len() <= 24,
            ArenaError::InvalidUsername
        );

        let profile = &mut ctx.accounts.profile;
        profile.authority = ctx.accounts.authority.key();
        profile.username = username;
        profile.elo = 1000;
        profile.xp = 0;
        profile.wins = 0;
        profile.losses = 0;
        profile.streak = 0;
        profile.bump = ctx.bumps.profile;

        emit!(ProfileCreated {
            authority: profile.authority,
            username: profile.username.clone(),
        });
        Ok(())
    }

    /// Player A creates a new head-to-head Arena match and deposits the stake into escrow.
    pub fn create_match(
        ctx: Context<CreateMatch>,
        match_id: u64,
        asset_symbol: String,
        stake_lamports: u64,
    ) -> Result<()> {
        require!(
            !asset_symbol.is_empty() && asset_symbol.len() <= 16,
            ArenaError::InvalidAssetSymbol
        );
        require!(stake_lamports > 0, ArenaError::InvalidStake);

        // Transfer Player A's stake into the match escrow PDA
        system_program::transfer(
            CpiContext::new(
                ctx.accounts.system_program.to_account_info(),
                Transfer {
                    from: ctx.accounts.player_a.to_account_info(),
                    to: ctx.accounts.match_escrow.to_account_info(),
                },
            ),
            stake_lamports,
        )?;

        let clock = Clock::get()?;
        let match_escrow = &mut ctx.accounts.match_escrow;
        match_escrow.match_id = match_id;
        match_escrow.authority = ctx.accounts.authority.key();
        match_escrow.asset_symbol = asset_symbol.clone();
        match_escrow.player_a = ctx.accounts.player_a.key();
        match_escrow.player_b = Pubkey::default();
        match_escrow.stake_lamports = stake_lamports;
        match_escrow.status = MatchStatus::Open;
        match_escrow.winner = None;
        match_escrow.score_a = 0;
        match_escrow.score_b = 0;
        match_escrow.created_at = clock.unix_timestamp;
        match_escrow.settled_at = 0;
        match_escrow.bump = ctx.bumps.match_escrow;

        let spectator_pool = &mut ctx.accounts.spectator_pool;
        spectator_pool.match_id = match_id;
        spectator_pool.total_a = 0;
        spectator_pool.total_b = 0;
        spectator_pool.bump = ctx.bumps.spectator_pool;

        emit!(MatchCreated {
            match_id,
            asset_symbol,
            player_a: match_escrow.player_a,
            stake_lamports,
        });
        Ok(())
    }

    /// Player B joins an open match by matching the lamport stake.
    pub fn join_match(ctx: Context<JoinMatch>, _match_id: u64) -> Result<()> {
        let match_escrow = &mut ctx.accounts.match_escrow;
        require!(
            match_escrow.status == MatchStatus::Open,
            ArenaError::MatchNotOpen
        );
        require!(
            ctx.accounts.player_b.key() != match_escrow.player_a,
            ArenaError::CannotJoinOwnMatch
        );

        let stake = match_escrow.stake_lamports;

        system_program::transfer(
            CpiContext::new(
                ctx.accounts.system_program.to_account_info(),
                Transfer {
                    from: ctx.accounts.player_b.to_account_info(),
                    to: match_escrow.to_account_info(),
                },
            ),
            stake,
        )?;

        match_escrow.player_b = ctx.accounts.player_b.key();
        match_escrow.status = MatchStatus::Active;

        emit!(MatchJoined {
            match_id: match_escrow.match_id,
            player_b: match_escrow.player_b,
        });
        Ok(())
    }

    /// Spectators predict which player will win an Open or Active match.
    pub fn place_spectator_bet(
        ctx: Context<PlaceSpectatorBet>,
        match_id: u64,
        pick_player_a: bool,
        amount: u64,
    ) -> Result<()> {
        let match_escrow = &ctx.accounts.match_escrow;
        require!(
            match_escrow.status == MatchStatus::Open || match_escrow.status == MatchStatus::Active,
            ArenaError::BettingClosed
        );
        require!(amount > 0, ArenaError::InvalidStake);

        system_program::transfer(
            CpiContext::new(
                ctx.accounts.system_program.to_account_info(),
                Transfer {
                    from: ctx.accounts.spectator.to_account_info(),
                    to: ctx.accounts.spectator_pool.to_account_info(),
                },
            ),
            amount,
        )?;

        let pool = &mut ctx.accounts.spectator_pool;
        if pick_player_a {
            pool.total_a = pool.total_a.checked_add(amount).ok_or(ArenaError::MathOverflow)?;
        } else {
            pool.total_b = pool.total_b.checked_add(amount).ok_or(ArenaError::MathOverflow)?;
        }

        let ticket = &mut ctx.accounts.spectator_ticket;
        ticket.match_id = match_id;
        ticket.spectator = ctx.accounts.spectator.key();
        ticket.pick_player_a = pick_player_a;
        ticket.amount = amount;
        ticket.claimed = false;
        ticket.bump = ctx.bumps.spectator_ticket;

        emit!(SpectatorBetPlaced {
            match_id,
            spectator: ticket.spectator,
            pick_player_a,
            amount,
        });
        Ok(())
    }

    /// Match authority settles the finished match, pays out the escrow pot, and updates player profiles.
    pub fn settle_match(
        ctx: Context<SettleMatch>,
        _match_id: u64,
        winner: Pubkey,
        score_a: i64,
        score_b: i64,
    ) -> Result<()> {
        let match_escrow = &mut ctx.accounts.match_escrow;
        require!(
            match_escrow.status == MatchStatus::Active,
            ArenaError::MatchNotActive
        );
        require!(
            winner == match_escrow.player_a || winner == match_escrow.player_b,
            ArenaError::InvalidWinner
        );
        require!(
            ctx.accounts.winner_account.key() == winner,
            ArenaError::InvalidWinner
        );

        let total_pot = match_escrow
            .stake_lamports
            .checked_mul(2)
            .ok_or(ArenaError::MathOverflow)?;

        // Transfer combined stake pot from escrow PDA to winner
        **match_escrow.to_account_info().try_borrow_mut_lamports()? = match_escrow
            .to_account_info()
            .lamports()
            .checked_sub(total_pot)
            .ok_or(ArenaError::MathOverflow)?;
        **ctx.accounts.winner_account.to_account_info().try_borrow_mut_lamports()? = ctx
            .accounts
            .winner_account
            .to_account_info()
            .lamports()
            .checked_add(total_pot)
            .ok_or(ArenaError::MathOverflow)?;

        let clock = Clock::get()?;
        match_escrow.status = MatchStatus::Settled;
        match_escrow.winner = Some(winner);
        match_escrow.score_a = score_a;
        match_escrow.score_b = score_b;
        match_escrow.settled_at = clock.unix_timestamp;

        // Update optional on-chain player profiles
        if let Some(profile_a) = &mut ctx.accounts.profile_a {
            if winner == match_escrow.player_a {
                profile_a.wins = profile_a.wins.saturating_add(1);
                profile_a.streak = profile_a.streak.saturating_add(1);
                profile_a.elo = profile_a.elo.saturating_add(24);
                profile_a.xp = profile_a.xp.saturating_add(150);
            } else {
                profile_a.losses = profile_a.losses.saturating_add(1);
                profile_a.streak = 0;
                profile_a.elo = profile_a.elo.saturating_sub(16).max(100);
                profile_a.xp = profile_a.xp.saturating_add(40);
            }
        }

        if let Some(profile_b) = &mut ctx.accounts.profile_b {
            if winner == match_escrow.player_b {
                profile_b.wins = profile_b.wins.saturating_add(1);
                profile_b.streak = profile_b.streak.saturating_add(1);
                profile_b.elo = profile_b.elo.saturating_add(24);
                profile_b.xp = profile_b.xp.saturating_add(150);
            } else {
                profile_b.losses = profile_b.losses.saturating_add(1);
                profile_b.streak = 0;
                profile_b.elo = profile_b.elo.saturating_sub(16).max(100);
                profile_b.xp = profile_b.xp.saturating_add(40);
            }
        }

        emit!(MatchSettled {
            match_id: match_escrow.match_id,
            winner,
            score_a,
            score_b,
            total_pot,
        });
        Ok(())
    }

    /// Winning spectators claim their proportional payout from the spectator pool.
    pub fn claim_spectator_winnings(ctx: Context<ClaimSpectatorWinnings>, _match_id: u64) -> Result<()> {
        let match_escrow = &ctx.accounts.match_escrow;
        require!(
            match_escrow.status == MatchStatus::Settled,
            ArenaError::MatchNotSettled
        );

        let ticket = &mut ctx.accounts.spectator_ticket;
        require!(!ticket.claimed, ArenaError::AlreadyClaimed);

        let winner = match_escrow.winner.ok_or(ArenaError::MatchNotSettled)?;
        let player_a_won = winner == match_escrow.player_a;
        require!(
            ticket.pick_player_a == player_a_won,
            ArenaError::TicketDidNotWin
        );

        let pool = &mut ctx.accounts.spectator_pool;
        let total_pool = pool
            .total_a
            .checked_add(pool.total_b)
            .ok_or(ArenaError::MathOverflow)?;
        let winning_side_total = if player_a_won {
            pool.total_a
        } else {
            pool.total_b
        };
        require!(winning_side_total > 0, ArenaError::MathOverflow);

        let payout_u128 = (ticket.amount as u128)
            .checked_mul(total_pool as u128)
            .ok_or(ArenaError::MathOverflow)?
            .checked_div(winning_side_total as u128)
            .ok_or(ArenaError::MathOverflow)?;
        let payout = u64::try_from(payout_u128).map_err(|_| ArenaError::MathOverflow)?;

        **pool.to_account_info().try_borrow_mut_lamports()? = pool
            .to_account_info()
            .lamports()
            .checked_sub(payout)
            .ok_or(ArenaError::MathOverflow)?;
        **ctx.accounts.spectator.to_account_info().try_borrow_mut_lamports()? = ctx
            .accounts
            .spectator
            .to_account_info()
            .lamports()
            .checked_add(payout)
            .ok_or(ArenaError::MathOverflow)?;

        ticket.claimed = true;

        emit!(SpectatorClaimed {
            match_id: match_escrow.match_id,
            spectator: ticket.spectator,
            payout,
        });
        Ok(())
    }

    /// Player A can cancel an Open (unjoined) match with zero spectator bets and reclaim their stake.
    pub fn cancel_match(ctx: Context<CancelMatch>, _match_id: u64) -> Result<()> {
        let match_escrow = &mut ctx.accounts.match_escrow;
        require!(
            match_escrow.status == MatchStatus::Open,
            ArenaError::MatchNotOpen
        );
        let pool = &ctx.accounts.spectator_pool;
        require!(
            pool.total_a == 0 && pool.total_b == 0,
            ArenaError::CannotCancelWithSpectatorBets
        );

        let refund = match_escrow.stake_lamports;
        **match_escrow.to_account_info().try_borrow_mut_lamports()? = match_escrow
            .to_account_info()
            .lamports()
            .checked_sub(refund)
            .ok_or(ArenaError::MathOverflow)?;
        **ctx.accounts.player_a.to_account_info().try_borrow_mut_lamports()? = ctx
            .accounts
            .player_a
            .to_account_info()
            .lamports()
            .checked_add(refund)
            .ok_or(ArenaError::MathOverflow)?;

        match_escrow.status = MatchStatus::Cancelled;

        emit!(MatchCancelled {
            match_id: match_escrow.match_id,
            player_a: match_escrow.player_a,
            refund,
        });
        Ok(())
    }
}

// ============================================================================
// Accounts
// ============================================================================

#[derive(Accounts)]
pub struct InitProfile<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(
        init,
        payer = authority,
        space = 8 + PlayerProfile::INIT_SPACE,
        seeds = [b"profile", authority.key().as_ref()],
        bump
    )]
    pub profile: Account<'info, PlayerProfile>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(match_id: u64)]
pub struct CreateMatch<'info> {
    #[account(mut)]
    pub player_a: Signer<'info>,
    /// Authority permitted to settle the match (can be backend signer or match host)
    /// CHECK: Stored as settlement authority pubkey.
    pub authority: UncheckedAccount<'info>,
    #[account(
        init,
        payer = player_a,
        space = 8 + MatchEscrow::INIT_SPACE,
        seeds = [b"match", match_id.to_le_bytes().as_ref()],
        bump
    )]
    pub match_escrow: Account<'info, MatchEscrow>,
    #[account(
        init,
        payer = player_a,
        space = 8 + SpectatorPool::INIT_SPACE,
        seeds = [b"spectator", match_id.to_le_bytes().as_ref()],
        bump
    )]
    pub spectator_pool: Account<'info, SpectatorPool>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(match_id: u64)]
pub struct JoinMatch<'info> {
    #[account(mut)]
    pub player_b: Signer<'info>,
    #[account(
        mut,
        seeds = [b"match", match_id.to_le_bytes().as_ref()],
        bump = match_escrow.bump
    )]
    pub match_escrow: Account<'info, MatchEscrow>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(match_id: u64)]
pub struct PlaceSpectatorBet<'info> {
    #[account(mut)]
    pub spectator: Signer<'info>,
    #[account(
        seeds = [b"match", match_id.to_le_bytes().as_ref()],
        bump = match_escrow.bump
    )]
    pub match_escrow: Account<'info, MatchEscrow>,
    #[account(
        mut,
        seeds = [b"spectator", match_id.to_le_bytes().as_ref()],
        bump = spectator_pool.bump
    )]
    pub spectator_pool: Account<'info, SpectatorPool>,
    #[account(
        init,
        payer = spectator,
        space = 8 + SpectatorTicket::INIT_SPACE,
        seeds = [b"ticket", match_id.to_le_bytes().as_ref(), spectator.key().as_ref()],
        bump
    )]
    pub spectator_ticket: Account<'info, SpectatorTicket>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(match_id: u64)]
pub struct SettleMatch<'info> {
    pub authority: Signer<'info>,
    #[account(
        mut,
        has_one = authority @ ArenaError::Unauthorized,
        seeds = [b"match", match_id.to_le_bytes().as_ref()],
        bump = match_escrow.bump
    )]
    pub match_escrow: Account<'info, MatchEscrow>,
    /// CHECK: Verified against `winner` parameter and match participants in handler.
    #[account(mut)]
    pub winner_account: UncheckedAccount<'info>,
    #[account(
        mut,
        seeds = [b"profile", match_escrow.player_a.as_ref()],
        bump = profile_a.bump
    )]
    pub profile_a: Option<Account<'info, PlayerProfile>>,
    #[account(
        mut,
        seeds = [b"profile", match_escrow.player_b.as_ref()],
        bump = profile_b.bump
    )]
    pub profile_b: Option<Account<'info, PlayerProfile>>,
}

#[derive(Accounts)]
#[instruction(match_id: u64)]
pub struct ClaimSpectatorWinnings<'info> {
    #[account(mut)]
    pub spectator: Signer<'info>,
    #[account(
        seeds = [b"match", match_id.to_le_bytes().as_ref()],
        bump = match_escrow.bump
    )]
    pub match_escrow: Account<'info, MatchEscrow>,
    #[account(
        mut,
        seeds = [b"spectator", match_id.to_le_bytes().as_ref()],
        bump = spectator_pool.bump
    )]
    pub spectator_pool: Account<'info, SpectatorPool>,
    #[account(
        mut,
        has_one = spectator @ ArenaError::Unauthorized,
        seeds = [b"ticket", match_id.to_le_bytes().as_ref(), spectator.key().as_ref()],
        bump = spectator_ticket.bump
    )]
    pub spectator_ticket: Account<'info, SpectatorTicket>,
}

#[derive(Accounts)]
#[instruction(match_id: u64)]
pub struct CancelMatch<'info> {
    #[account(mut)]
    pub player_a: Signer<'info>,
    #[account(
        mut,
        has_one = player_a @ ArenaError::Unauthorized,
        seeds = [b"match", match_id.to_le_bytes().as_ref()],
        bump = match_escrow.bump
    )]
    pub match_escrow: Account<'info, MatchEscrow>,
    #[account(
        seeds = [b"spectator", match_id.to_le_bytes().as_ref()],
        bump = spectator_pool.bump
    )]
    pub spectator_pool: Account<'info, SpectatorPool>,
}

// ============================================================================
// State
// ============================================================================

#[account]
#[derive(InitSpace)]
pub struct PlayerProfile {
    pub authority: Pubkey,
    #[max_len(24)]
    pub username: String,
    pub elo: u32,
    pub xp: u64,
    pub wins: u32,
    pub losses: u32,
    pub streak: u16,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct MatchEscrow {
    pub match_id: u64,
    pub authority: Pubkey,
    #[max_len(16)]
    pub asset_symbol: String,
    pub player_a: Pubkey,
    pub player_b: Pubkey,
    pub stake_lamports: u64,
    pub status: MatchStatus,
    pub winner: Option<Pubkey>,
    pub score_a: i64,
    pub score_b: i64,
    pub created_at: i64,
    pub settled_at: i64,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct SpectatorPool {
    pub match_id: u64,
    pub total_a: u64,
    pub total_b: u64,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct SpectatorTicket {
    pub match_id: u64,
    pub spectator: Pubkey,
    pub pick_player_a: bool,
    pub amount: u64,
    pub claimed: bool,
    pub bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace)]
pub enum MatchStatus {
    Open,
    Active,
    Settled,
    Cancelled,
}

// ============================================================================
// Events & Errors
// ============================================================================

#[event]
pub struct ProfileCreated {
    pub authority: Pubkey,
    pub username: String,
}

#[event]
pub struct MatchCreated {
    pub match_id: u64,
    pub asset_symbol: String,
    pub player_a: Pubkey,
    pub stake_lamports: u64,
}

#[event]
pub struct MatchJoined {
    pub match_id: u64,
    pub player_b: Pubkey,
}

#[event]
pub struct SpectatorBetPlaced {
    pub match_id: u64,
    pub spectator: Pubkey,
    pub pick_player_a: bool,
    pub amount: u64,
}

#[event]
pub struct MatchSettled {
    pub match_id: u64,
    pub winner: Pubkey,
    pub score_a: i64,
    pub score_b: i64,
    pub total_pot: u64,
}

#[event]
pub struct SpectatorClaimed {
    pub match_id: u64,
    pub spectator: Pubkey,
    pub payout: u64,
}

#[event]
pub struct MatchCancelled {
    pub match_id: u64,
    pub player_a: Pubkey,
    pub refund: u64,
}

#[error_code]
pub enum ArenaError {
    #[msg("Username must be 1 to 24 characters.")]
    InvalidUsername,
    #[msg("Asset symbol must be 1 to 16 characters.")]
    InvalidAssetSymbol,
    #[msg("Stake amount must be greater than zero.")]
    InvalidStake,
    #[msg("Match is not open for joining.")]
    MatchNotOpen,
    #[msg("Cannot cancel a match that already has spectator bets.")]
    CannotCancelWithSpectatorBets,
    #[msg("Cannot join your own match.")]
    CannotJoinOwnMatch,
    #[msg("Match is not active.")]
    MatchNotActive,
    #[msg("Match has not settled yet.")]
    MatchNotSettled,
    #[msg("Betting is closed for this match.")]
    BettingClosed,
    #[msg("Invalid winner pubkey.")]
    InvalidWinner,
    #[msg("Ticket did not pick the winning player.")]
    TicketDidNotWin,
    #[msg("Winnings have already been claimed.")]
    AlreadyClaimed,
    #[msg("Unauthorized signer.")]
    Unauthorized,
    #[msg("Arithmetic overflow.")]
    MathOverflow,
}
