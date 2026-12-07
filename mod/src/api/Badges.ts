/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import ErrorBoundary from "@components/ErrorBoundary";
import globalBadges from "@equicordplugins/globalBadges";
import BadgeAPIPlugin from "@plugins/_api/badges";
import { ComponentType, HTMLProps } from "react";

import { isPluginEnabled } from "./PluginManager";

export const enum BadgePosition {
  START,
  END,
  FIRST,
}

export enum BadgeRarity {
  COMMON = 1,
  RARE = 2,
  EPIC = 3,
  MYTHIC = 5,
}

export interface ProfileBadge {
  id: string;
  description?: string;
  component?: ComponentType<ProfileBadge & BadgeUserArgs>;
  iconSrc?: string;
  link?: string;
  onClick?(event: React.MouseEvent, props: ProfileBadge & BadgeUserArgs): void;
  onContextMenu?(event: React.MouseEvent, props: ProfileBadge & BadgeUserArgs): void;
  shouldShow?(userInfo: BadgeUserArgs): boolean;
  props?: HTMLProps<HTMLImageElement>;
  position?: BadgePosition;
  key?: string;
  name?: string;
  detail?: string;
  infoLabel?: string;
  largeIconSrc?: string;
  obtainedAt?: string;
  rarity?: BadgeRarity;

  /**
   * Allows dynamically returning multiple badges.
   * Must not call hooks
   */
  getBadges?(userInfo: BadgeUserArgs): ProfileBadge[];
}

export interface DirectoryBadge {
  badge_id: string;
  name: string;
  description: string;
  info_label: string;
  rarity: BadgeRarity;
  simple_icon_url: string;
  complex_icon_static_url: string;
  obtained_at?: string;
  is_earnable: false;
  owned: true;
  hidden: false;
  tiers: [];
}

const Badges = new Set<ProfileBadge>();
const badgeListeners = new Set<() => void>();
let badgeRevision = 0;

export function subscribeToBadgeUpdates(listener: () => void) {
  badgeListeners.add(listener);
  return () => {
    badgeListeners.delete(listener);
  };
}

export function getBadgeRevision() {
  return badgeRevision;
}

export function notifyBadgeUpdates() {
  badgeRevision++;
  for (const listener of badgeListeners) listener();
}

export type ProfileBadgeTransform = (args: BadgeUserArgs, badges: ProfileBadge[]) => ProfileBadge[];
const profileBadgeTransforms = new Map<
  string,
  { transform: ProfileBadgeTransform; priority: number }
>();
const publicBadgeProfiles = new Set<string>();
export function setPublicBadgeLayout(userId: string, enabled: boolean) {
  enabled ? publicBadgeProfiles.add(userId) : publicBadgeProfiles.delete(userId);
}
export function hasPublicBadgeLayout(userId: string) {
  return publicBadgeProfiles.has(userId);
}

export function addProfileBadgeTransform(
  id: string,
  transform: ProfileBadgeTransform,
  priority = 0,
) {
  profileBadgeTransforms.set(id, { transform, priority });
  notifyBadgeUpdates();
}

export function removeProfileBadgeTransform(id: string) {
  if (profileBadgeTransforms.delete(id)) notifyBadgeUpdates();
}

export function applyProfileBadgeTransforms(args: BadgeUserArgs, badges: ProfileBadge[]) {
  for (const { transform } of [...profileBadgeTransforms.values()].sort(
    (a, b) => a.priority - b.priority,
  ))
    badges = transform(args, badges);
  return badges;
}

export function addProfileBadge(badge: ProfileBadge) {
  badge.component &&= ErrorBoundary.wrap(badge.component, { noop: true });
  Badges.add(badge);
  notifyBadgeUpdates();
}

export function removeProfileBadge(badge: ProfileBadge) {
  const removed = Badges.delete(badge);
  if (removed) notifyBadgeUpdates();
  return removed;
}

export function _getBadges(args: BadgeUserArgs) {
  const badges = [] as ProfileBadge[];
  const firstBadges = [] as ProfileBadge[];
  for (const badge of Badges) {
    if (badge.shouldShow && !badge.shouldShow(args)) {
      continue;
    }

    const b = badge.getBadges
      ? badge.getBadges(args).map(badge => ({
          ...args,
          ...badge,
          component: badge.component && ErrorBoundary.wrap(badge.component, { noop: true }),
        }))
      : [{ ...args, ...badge }];

    if (badge.position === BadgePosition.FIRST) {
      firstBadges.push(...b);
    } else if (badge.position === BadgePosition.START) {
      badges.unshift(...b);
    } else {
      badges.push(...b);
    }
  }

  const donorBadges = BadgeAPIPlugin.getDonorBadges(args.userId);
  const equicordDonorBadges = BadgeAPIPlugin.getEquicordDonorBadges(args.userId);
  const GlobalBadges = isPluginEnabled(globalBadges.name)
    ? globalBadges.getGlobalBadges(args.userId)
    : false;

  if (GlobalBadges) {
    badges.unshift(
      ...GlobalBadges.map(badge => ({
        ...args,
        ...badge,
      })),
    );
  }

  if (donorBadges) {
    badges.unshift(
      ...donorBadges.map(badge => ({
        ...args,
        ...badge,
      })),
    );
  }

  if (equicordDonorBadges) {
    badges.unshift(
      ...equicordDonorBadges.map(badge => ({
        ...args,
        ...badge,
      })),
    );
  }

  return [...firstBadges, ...badges];
}

export interface BadgeUserArgs {
  userId: string;
  guildId: string;
}
